package ne.revant.mobile

import android.net.Uri
import androidx.compose.runtime.*
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject

internal fun JSONObject.str(key: String) = if (isNull(key)) "" else optString(key)
internal fun JSONArray.rows() = List(length()) { getJSONObject(it) }
internal data class Contact(val shop: String, val name: String, val city: String = "",
    val conversation: String = "", val buyer: Boolean = true, val logo: String = "") {
    constructor(data: JSONObject): this(data.getString("shopId"),data.getString("name"),data.str("city"),
        data.str("conversation"),data.optBoolean("asBuyer",true),data.str("logo"))
    // The seller may have many conversations for a single shop.
    val key get() = if (buyer) "shop-$shop" else "conversation-$conversation"
    fun target() = if (conversation.isEmpty()) "shop" to shop else "conversation" to conversation
}

internal class Mailbox(private val scope: CoroutineScope, private val store: PrivateStore,
    private val api: MailApi = MailApi(store)) {
    var account by mutableStateOf(api.account)
        private set
    var consent by mutableStateOf<JSONObject?>(null)
        private set
    var busy by mutableStateOf(false)
        private set
    var sending by mutableStateOf(false)
        private set
    var loading by mutableStateOf(false)
        private set
    var failure by mutableStateOf("")
        private set
    var status by mutableStateOf("")
        private set
    var sellers by mutableStateOf(false)
        private set
    var directory by mutableStateOf(emptyList<JSONObject>())
        private set
    var inbox by mutableStateOf(emptyList<JSONObject>())
        private set
    var contact by mutableStateOf<Contact?>(null)
        private set
    var rows by mutableStateOf(emptyList<JSONObject>())
        private set
    var more by mutableStateOf(false)
        private set
    var unavailable by mutableStateOf(false)
        private set
    var draft by mutableStateOf("")
        private set
    private var article: String? = null
    private var draftId = UUID.randomUUID().toString()
    private var refreshJob: Job? = null
    private fun owner() = requireNotNull(account).id
    private fun cache(name: String) = owner() + "/" + name
    private fun cached(name: String) = store.load(cache(name))
    private fun persist(name: String, json: JSONObject?) {
        try { store.save(cache(name),json) }
        catch (_: Exception) { failure = "Sauvegarde locale impossible. Vérifie le stockage du téléphone." }
    }

    private fun restoreLists() {
        inbox = cached("inbox")?.optJSONArray("list")?.rows().orEmpty()
        directory = cached("sellers")?.optJSONArray("list")?.rows().orEmpty()
    }

    private fun restoreChat() {
        val target = contact ?: return
        val cached = cached(target.key)
        if (cached != null) {
            contact = Contact(cached)
            rows = cached.getJSONArray("messages").rows()
            more = cached.optBoolean("more")
        }
        val saved = cached("draft-" + target.key)
        draft = saved?.str("text") ?: ""
        draftId = saved?.str("id")?.ifEmpty { null } ?: UUID.randomUUID().toString()
    }

    fun open(person: Contact, product: String? = null) {
        stopReading()
        failure = ""
        status = ""
        unavailable = false
        contact = person
        article = product
        rows = emptyList()
        more = false
        draft = ""
        draftId = UUID.randomUUID().toString()
        if (account != null) restoreChat()
    }
    val suggestion get() = article?.let { "Bonjour, l’article « $it » est-il toujours disponible ?" }
    fun useSuggestion() {
        suggestion?.let { edit(it) }
        article = null
    }
    fun leaveChat() {
        stopReading()
        contact = null
        rows = emptyList()
        draft = ""
        article = null
        unavailable = false
        failure = ""
        status = ""
    }
    fun stopReading() {
        refreshJob?.cancel()
        loading = false
    }
    fun chooseSellers(value: Boolean) {
        if (value == sellers) return
        stopReading()
        sellers = value
        failure = ""
        status = ""
        refresh()
    }

    fun edit(text: String) {
        val target = contact ?: return
        if (account == null || unavailable || sending || text == draft) return
        draft = text.take(2000)
        draftId = UUID.randomUUID().toString()
        persist("draft-" + target.key,if (draft.isEmpty()) null else JSONObject().put("text",draft).put("id",draftId))
    }

    private fun dropContact(target: Contact) {
        unavailable = true
        rows = emptyList()
        more = false
        draft = ""
        inbox = inbox.filterNot { Contact(it).key == target.key }
        directory = directory.filterNot { Contact(it).key == target.key }
        persist(target.key,null)
        persist("draft-" + target.key,null)
        persist("inbox",null)
        persist("sellers",null)
    }

    private fun handle(error: Exception, login: Boolean = false, writing: Boolean = false) {
        if (error is CancellationException) throw error
        when {
            error is ServiceError && error.status == 429 -> failure = "Trop de demandes. Réessaie dans un instant."
            error is ServiceError && login && error.status in 400..499 ->
                failure = "Connexion refusée. Vérifie tes identifiants ou relance Google."
            error is ServiceError && error.status == 403 && error.data.str("error") == "consent" ->
                consent = error.data.optJSONObject("documents")
            error is ServiceError && error.status in listOf(401,403) -> {
                signOut()
                failure = if (error.status == 401) "Ta session a expiré. Reconnecte-toi." else "Messagerie indisponible pour ce compte."
            }
            error is ServiceError && error.status == 404 && contact != null -> {
                dropContact(requireNotNull(contact))
                failure = "Ce contact n’est pas disponible."
            }
            error is ServiceError && error.status == 409 -> failure = "Vérifie la conversation avant un nouvel envoi."
            writing -> failure = "Envoi non confirmé. Vérifie la discussion puis réessaie si nécessaire."
            login -> failure = "Connexion impossible. Vérifie ton réseau puis réessaie."
            else -> status = "Actualisation impossible. Dernières données sur ce téléphone."
        }
    }

    private fun auth(task: suspend () -> Unit) {
        if (busy || sending) return
        busy = true
        failure = ""
        scope.launch {
            try { task() } catch (e: Exception) { handle(e,login = account == null) }
            finally { busy = false }
        }
    }

    private fun signedIn(user: Account) {
        account = user
        restoreLists()
        restoreChat()
        refresh()
    }
    fun login(email: String, password: String) = auth { signedIn(api.password(email,password)) }
    fun google(launch: (Uri) -> Unit) = auth { launch(api.google(contact?.shop,article)) }
    fun finishGoogle(uri: Uri, navigate: (Boolean) -> Unit) {
        if (account != null || !uri.isHierarchical || uri.scheme != RETURN_SCHEME ||
            uri.authority != "auth" || uri.path != "/callback") return
        auth {
            val (user,pending) = api.exchange(uri.getQueryParameter("code").orEmpty())
            val shop = pending.str("shop")
            if (shop.isNotEmpty()) open(Contact(shop,"Vendeur"),pending.str("article").ifBlank { null })
            else leaveChat()
            navigate(shop.isNotEmpty())
            signedIn(user)
        }
    }
    fun accept() = auth {
        val versions = consent ?: return@auth
        api.consent(versions)
        consent = null
        refresh()
    }
    fun signOut() {
        if (sending) return
        leaveChat()
        busy = true
        account = null
        consent = null
        sellers = false
        inbox = emptyList()
        directory = emptyList()
        scope.launch { try { api.disconnect() } finally { busy = false } }
    }

    private suspend fun readList(listName: String) {
        val all = mutableListOf<JSONObject>()
        var offset = 0
        do {
            val result = api.request("?view=$listName&offset=$offset")
            all.addAll(result.getJSONArray(if (listName == "sellers") "sellers" else "threads").rows())
            val next = result.getInt("next")
            if (!result.getBoolean("more") || next <= offset) break
            offset = next
        } while (true)
        val unique = all.distinctBy { Contact(it).key }
        if (listName == "sellers") directory = unique
        else inbox = unique.sortedByDescending { it.str("at") }
        persist(listName,JSONObject().put("list",JSONArray(if (listName == "sellers") directory else inbox)))
    }

    private suspend fun readThread(person: Contact, previous: Boolean) {
        val (key,value) = person.target()
        val offset = if (previous) rows.size else 0
        val data = api.request("?view=thread&$key=" + Uri.encode(value) + "&offset=$offset")
        val target = Contact(data)
        if (target.key != person.key || contact?.key != person.key) throw IOException()
        contact = target
        val fresh = data.getJSONArray("messages").rows()
        if (previous) {
            rows = (rows + fresh).distinctBy { it.str("id") }
            more = data.getBoolean("more")
        } else {
            val latest = fresh.firstOrNull()?.str("id")
            val unchanged = latest == rows.firstOrNull()?.str("id")
            val extended = rows.size > fresh.size && fresh.isNotEmpty() && rows.any { it.str("id") == fresh.last().str("id") }
            if (extended && data.getBoolean("more")) {
                rows = (fresh + rows.dropWhile { it.str("id") != fresh.last().str("id") }.drop(1))
            } else {
                rows = fresh
                more = data.getBoolean("more")
            }
            if (!unchanged || cached(target.key) == null) persist(target.key,data)
        }
        if (draft.isNotEmpty() && rows.any { it.str("id") == draftId && it.optBoolean("mine") }) {
            draft = ""
            failure = ""
            persist("draft-" + target.key,null)
        }
    }

    fun startReading() {
        if (account == null || consent != null) return
        if (contact == null && inbox.isEmpty() && directory.isEmpty()) restoreLists()
        refresh()
    }

    fun refresh(quiet: Boolean = false, previous: Boolean = false) {
        if (account == null || consent != null || unavailable || sending || refreshJob?.isActive == true) return
        val person = contact
        val list = if (sellers) "sellers" else "inbox"
        if (!quiet) loading = true
        refreshJob = scope.launch {
            try {
                if (person == null) readList(list) else readThread(person,previous)
                status = ""
            } catch (e: Exception) { handle(e) }
            finally { if (isActive) loading = false }
        }
    }

    fun send() {
        val person = contact ?: return
        val body = draft.trim()
        if (sending || account == null || unavailable || body.isEmpty() || consent != null) return
        val (key,value) = person.target()
        val id = draftId
        val payload = JSONObject().put("action","send").put(key,value).put("clientId",id).put("body",body)
        stopReading()
        sending = true
        failure = ""
        scope.launch {
            try {
                val response = api.request(body=payload)
                val msg = response.getJSONObject("message")
                if (msg.str("id") != id || !msg.getBoolean("mine")) throw IOException()
                persist("draft-" + person.key,null)
                if (person.key == contact?.key) {
                    val updated = person.copy(conversation=response.getString("conversation"))
                    contact = updated
                    rows = (listOf(msg) + rows).distinctBy { it.str("id") }
                    val thread = JSONObject().put("shopId",updated.shop).put("name",updated.name)
                        .put("city",updated.city).put("asBuyer",updated.buyer).put("logo",updated.logo)
                        .put("conversation",updated.conversation).put("more",more || rows.size > 60)
                        .put("messages",JSONArray(rows.take(60)))
                    persist(person.key,thread)
                    draft = ""
                    article = null
                    draftId = UUID.randomUUID().toString()
                    status = ""
                }
            } catch (e: Exception) {
                sending = false
                handle(e, writing=true)
            } finally { sending = false }
            if (failure.isEmpty()) refresh(quiet=true)
        }
    }

    fun block() {
        val person = contact ?: return
        if (person.conversation.isEmpty() || sending || account == null || unavailable) return
        stopReading()
        sending = true
        scope.launch {
            try {
                val response = api.request(body=JSONObject().put("action","block").put("conversation",person.conversation))
                if (response.optBoolean("blocked")) {
                    dropContact(person)
                    failure = "Contact bloqué."
                }
            } catch (e: Exception) { sending = false; handle(e) }
            finally { sending = false }
        }
    }
}
