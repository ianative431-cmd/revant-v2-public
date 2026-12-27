package ne.revant.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

internal interface PrivateStore {
    fun load(id: String): JSONObject?
    fun save(id: String, value: JSONObject?)
    fun clear()
}

// A separate Android Keystore key per installation. Bind every ciphertext to
// its account + record name so an inbox, thread or draft cannot be swapped.
internal class MailStore(context: Context) : PrivateStore {
    private val prefs = context.getSharedPreferences("revant-messages", Context.MODE_PRIVATE)
    private val key by lazy {
        val alias = "revant-chat-v1"
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias,null) as? SecretKey) ?: KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore"
        ).apply {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build())
        }.generateKey()
    }

    override fun load(id: String): JSONObject? {
        val encoded = prefs.getString(id,null) ?: return null
        return runCatching {
            val bytes = Base64.decode(encoded,Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,key,GCMParameterSpec(128,bytes.copyOfRange(0,12)))
            cipher.updateAAD(id.toByteArray())
            JSONObject(String(cipher.doFinal(bytes,12,bytes.size-12),Charsets.UTF_8))
        }.getOrNull()
    }

    override fun save(id: String, value: JSONObject?) {
        if (value == null) { prefs.edit().remove(id).apply(); return }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key)
        cipher.updateAAD(id.toByteArray())
        val sealed = cipher.iv + cipher.doFinal(value.toString().toByteArray())
        prefs.edit().putString(id,Base64.encodeToString(sealed,Base64.NO_WRAP)).apply()
    }
    override fun clear() { prefs.edit().clear().apply() }
}
