package ne.revant.mobile

import android.net.Uri
import android.util.Base64
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal const val BACKEND = "https://xugcmpnrigqfszyfufoc.supabase.co"
internal const val RETURN_SCHEME = "ne.revant.marketplace.mobile.local"
private const val GATE = "$HOST/api/native/messages"
internal class ServiceError(val status: Int, val data: JSONObject = JSONObject()) : IOException()

internal data class Account(val id: String, val email: String)
internal typealias Transport = (url: String, verb: String, token: String?, apiKey: String?, body: JSONObject?) -> JSONObject

private fun callServer(url: String, verb: String, token: String?, apiKey: String?, body: JSONObject?): JSONObject {
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
        connection.connectTimeout = 12000
        connection.readTimeout = 45000
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        connection.requestMethod = verb
        connection.setRequestProperty("Accept","application/json")
        if (apiKey != null) connection.setRequestProperty("apikey",apiKey)
        if (token != null) connection.setRequestProperty("Authorization","Bearer $token")
        if (body != null) {
            val bytes = body.toString().toByteArray()
            connection.setRequestProperty("Content-Type","application/json")
            if (url == GATE) connection.setRequestProperty("X-Revant-Action","message")
            connection.doOutput = true
            connection.setFixedLengthStreamingMode(bytes.size)
            connection.outputStream.use { it.write(bytes) }
        }
        val code = connection.responseCode
        if (code !in 200..299) {
            val details = runCatching { connection.errorStream?.bufferedReader()?.use { JSONObject(it.readText()) } }.getOrNull()
            throw ServiceError(code,details ?: JSONObject())
        }
        if (code == 204) return JSONObject()
        return connection.inputStream.bufferedReader().use { JSONObject(it.readText().ifBlank { "{}" }) }
    } finally {
        connection.disconnect()
    }
}

internal class MailApi(private val store: PrivateStore, private val transport: Transport = ::callServer) {
    private val lock = Mutex()
    private var session = store.load("session")
    private var publicKey: String? = null
    val account: Account? get() = session?.let { Account(it.getString("id"),it.getString("email")) }

    private fun key(): String {
        publicKey?.let { return it }
        val config = transport("$GATE?view=config","GET",null,null,null)
        if (config.getString("url").trimEnd('/') != BACKEND) throw IOException()
        return config.getString("key").also { publicKey = it }
    }

    private fun token(grant: String, data: JSONObject): Account {
        val json = transport("$BACKEND/auth/v1/token?grant_type=$grant","POST",null,key(),data)
        val user = json.getJSONObject("user")
        val id = user.getString("id")
        if (grant == "refresh_token" && id != account?.id) throw ServiceError(401)
        val next = JSONObject().put("id",id).put("email",user.optString("email","Compte Revant"))
            .put("access",json.getString("access_token")).put("refresh",json.getString("refresh_token"))
            .put("expires",json.optLong("expires_at",Instant.now().epochSecond + json.optLong("expires_in",3600)))
        if (account?.id != null && account?.id != id) store.clear()
        store.save("session",next)
        session = next
        return requireNotNull(account)
    }

    private fun access(force: Boolean = false): String {
        val current = session ?: throw ServiceError(401)
        if (force || current.getLong("expires") <= Instant.now().epochSecond + 90) {
            try {
                token("refresh_token",JSONObject().put("refresh_token",current.getString("refresh")))
            } catch (e: ServiceError) {
                if (e.status in listOf(400,401,403)) throw ServiceError(401)
                throw e
            }
        }
        return session!!.getString("access")
    }

    private suspend fun <T> serialized(action: () -> T): T =
        withContext(Dispatchers.IO) { lock.withLock { action() } }

    suspend fun password(email: String, password: String) = serialized {
        token("password",JSONObject().put("email",email.trim()).put("password",password))
    }

    private fun base64(data: ByteArray) =
        Base64.encodeToString(data,Base64.NO_WRAP or Base64.NO_PADDING or Base64.URL_SAFE)

    suspend fun google(shop: String?, article: String?): Uri = serialized {
        key()
        val verifier = base64(ByteArray(48).also { SecureRandom().nextBytes(it) })
        val challenge = base64(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        store.save("pkce",JSONObject().put("v",verifier).put("at",System.currentTimeMillis())
            .put("shop",shop).put("article",article))
        Uri.parse("$BACKEND/auth/v1/authorize").buildUpon()
            .appendQueryParameter("provider","google")
            .appendQueryParameter("redirect_to","$HOST/auth/callback?next=%2Fmobile-chat")
            .appendQueryParameter("code_challenge",challenge)
            .appendQueryParameter("code_challenge_method","s256")
            .build()
    }

    suspend fun exchange(code: String): Pair<Account,JSONObject> = serialized {
        val pending = store.load("pkce") ?: throw ServiceError(400)
        store.save("pkce",null)
        if (System.currentTimeMillis() - pending.getLong("at") !in 0L..600000L ||
            !Regex("[A-Za-z0-9_-]{20,256}").matches(code)) throw ServiceError(400)
        token("pkce",JSONObject().put("auth_code",code).put("code_verifier",pending.getString("v"))) to pending
    }

    suspend fun consent(versions: JSONObject) = serialized {
        val record = JSONObject().put("versions",versions).put("consentType","reconsentement")
            .put("consentedAt",Instant.now().toString())
        transport("$BACKEND/auth/v1/user","PUT",access(),key(),
            JSONObject().put("data",JSONObject().put("legal_consent",record)))
        Unit
    }

    suspend fun request(query: String = "", body: JSONObject? = null): JSONObject = serialized {
        fun execute(jwt: String) = transport(GATE + query,if (body == null) "GET" else "POST",jwt,null,body)
        try { execute(access()) } catch (e: ServiceError) {
            if (e.status != 401) throw e
            execute(access(true))
        }
    }

    // Sign out locally immediately, even without a network connection.
    suspend fun disconnect() {
        val old = serialized {
            val token = session?.optString("access")
            session = null
            store.clear()
            token
        }
        if (old != null) withContext(Dispatchers.IO) {
            runCatching { transport("$BACKEND/auth/v1/logout?scope=local","POST",old,key(),JSONObject()) }
        }
    }
}
