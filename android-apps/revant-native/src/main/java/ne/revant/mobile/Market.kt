package ne.revant.mobile

import android.app.Application
import android.content.Context
import android.net.Uri
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat
import java.util.Locale
import java.util.UUID

internal const val HOST = "https://revant-v2-ui-premium.onrender.com"

internal fun price(amount: Long, unit: String): String =
    NumberFormat.getIntegerInstance(Locale.FRANCE).format(amount) + " " + if (unit == "XOF") "FCFA" else unit

private fun JSONArray.objects() = List(length()) { getJSONObject(it) }

internal class Product(val json: JSONObject) {
    val id = json.getString("id")
    val name = json.getString("name")
    val shop = json.getString("shop_id")
    val category = json.optString("categoryName", "").takeUnless { it == "null" }.orEmpty()
    val currency = json.getString("currency")
    val amount = json.getLong("base_price")
    val stock = json.getInt("stock_quantity")
    val description = json.optString("description", "").takeUnless { it == "null" }.orEmpty()
    val images = (json.optJSONArray("images") ?: JSONArray()).let { a ->
        List(a.length()) { a.optString(it) }.filter { it.startsWith("https://") }
    }
    private val sizes = if (json.optString("product_type") == "clothing") json.optJSONObject("size_stock") else null
    val variants = sizes?.keys()?.asSequence()?.toList().orEmpty()
    fun available(size: String) = when {
        variants.isEmpty() && size.isEmpty() -> stock
        else -> minOf(stock, sizes?.optInt(size, 0) ?: 0)
    }
}

internal data class Line(val product: Product, val size: String, val qty: Int) {
    val key = product.id + "/" + size
    fun item() = JSONObject().put("product_id", product.id).put("quantity", qty)
        .put("variant_label", size.ifEmpty { null })
    fun cached() = item().put("product", product.json)
}

internal fun canAdd(items: List<Line>, p: Product, size: String): Boolean {
    val group = items.filter { it.product.id == p.id }
    val found = group.find { it.size == size }
    return items.all { it.product.shop == p.shop && it.product.currency == p.currency } &&
        (found != null || items.size < 20) &&
        group.sumOf { it.qty } < p.stock && (found?.qty ?: 0) < minOf(99, p.available(size))
}

internal data class Place(val region: String, val city: String) {
    override fun toString() = if (city == region) city else "$city · $region"
}

private class Declined(val status: Int) : IOException()

internal fun request(path: String, data: JSONObject? = null): JSONObject {
    val conn = URL(HOST + path).openConnection() as HttpURLConnection
    try {
        conn.connectTimeout = 10000
        conn.readTimeout = if (data == null) 65000 else 30000
        conn.instanceFollowRedirects = false
        conn.setRequestProperty("Accept", "application/json")
        if (data != null) {
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("X-Revant-Action", "guest-order")
            conn.doOutput = true
            conn.outputStream.use { it.write(data.toString().toByteArray()) }
        }
        if (conn.responseCode != 200) throw Declined(conn.responseCode)
        return conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
    } finally { conn.disconnect() }
}

internal enum class Page(val title: String) {
    Home("Découvrir"), Saved("Favoris"), Cart("Panier"), Messages("Messages"), Chat("Discussion"), Settings("Mon espace"),
    Product("Article"), Checkout("Livraison"), Receipt("Commande"), Theme("Thème et couleurs"), Orders("Mes commandes")
}

internal class Market(app: Application) : AndroidViewModel(app) {
    var mail = Mailbox(viewModelScope,MailStore(app))
        private set
    internal constructor(app: Application, store: PrivateStore, transport: Transport) : this(app) {
        mail = Mailbox(viewModelScope,store,MailApi(store,transport))
    }
    val downloads = Downloads(app,viewModelScope)
    private val prefs = app.getSharedPreferences("buyer", Context.MODE_PRIVATE)
    private fun <T> restore(key: String, convert: (JSONObject) -> T) = runCatching {
        JSONArray(prefs.getString(key, "[]")).objects().map(convert)
    }.getOrDefault(emptyList())

    var page by mutableStateOf(Page.Home)
        private set
    private val trail = mutableListOf<Page>()
    val handlesBack get() = page != Page.Home || category.isNotEmpty() || query.isNotEmpty()
    var selected by mutableStateOf<Product?>(null)
    var home by mutableStateOf(restore("catalog", ::Product))
    var saved by mutableStateOf(restore("saved", ::Product))
    var lines by mutableStateOf(restore("cart") { Line(Product(it.getJSONObject("product")), it.optString("variant_label"), it.getInt("quantity")) })
    var receipts by mutableStateOf(restore("receipts") { it })
    var order by mutableStateOf<JSONObject?>(null)
    var query by mutableStateOf("")
    var category by mutableStateOf("")
    var loading by mutableStateOf(false)
    var local by mutableStateOf(false)
    var offline by mutableStateOf(false)
    var more by mutableStateOf(true)
    var results by mutableStateOf<List<Product>?>(null)
    var mode by mutableStateOf(prefs.getString("mode","Auto")!!)
    var palette by mutableIntStateOf(prefs.getInt("palette",0))
    var busy by mutableStateOf(false)
    var notice by mutableStateOf("")
    var error by mutableStateOf("")
    val places by lazy {
        app.assets.open("locations.json").bufferedReader().use { r ->
            JSONArray(r.readText()).objects().map { Place(it.getString("region"),it.getString("city")) }
        }
    }
    val total get() = lines.sumOf { it.product.amount * it.qty }
    private var key = prefs.getString("attempt",null) ?: UUID.randomUUID().toString()
    private var fetching: Job? = null
    private var nextOffset = 0

    fun theme(newMode: String = mode, index: Int = palette) {
        mode = newMode
        palette = index
        prefs.edit().putString("mode",mode).putInt("palette",palette).apply()
    }

    fun visit(target: Page) {
        if (target == page || busy || mail.sending) return
        if (page == Page.Chat) mail.leaveChat()
        if (page == Page.Messages) mail.stopReading()
        if (target == Page.Home) {
            trail.clear()
        } else {
            // Adding an item finishes the detail view. Never reopen checkout from a receipt.
            if (page == Page.Product && target == Page.Chat) trail.add(Page.Product)
            else if (page != Page.Product && page != Page.Checkout && page != Page.Receipt && page != Page.Chat) trail.add(page)
            trail.remove(target)
        }
        error = ""
        page = target
    }

    fun writeTo(person: Contact, article: String? = null) {
        if (busy || mail.sending) return
        visit(Page.Chat)
        mail.open(person,article)
    }

    fun open(p: Product) {
        selected = p
        visit(Page.Product)
    }

    fun back() {
        if (mail.sending) {
            notice = "Envoi en cours…"
            return
        }
        if (page == Page.Chat) mail.leaveChat()
        if (page == Page.Messages) mail.stopReading()
        if (busy) {
            notice = "Confirmation de la commande en cours…"
            return
        }
        error = ""
        when {
            page == Page.Receipt -> page = Page.Orders
            page != Page.Home -> page = trail.removeLastOrNull() ?: Page.Home
            category.isNotEmpty() -> category = ""
            query.isNotEmpty() -> {
                query = ""
                fetch()
            }
        }
    }

    fun showLocal() {
        fetching?.cancel()
        loading = false
        local = true
        category = ""
        query = ""
        results = null
        visit(Page.Home)
    }

    fun online() {
        local = false
        offline = false
        fetch()
    }

    fun fetch(term: String = query, append: Boolean = false) {
        if (local) { category = ""; return }
        val search = term.trim()
        fetching?.cancel()
        if (!append) {
            nextOffset = 0
            results = null
            category = ""
        }
        val offset = nextOffset
        loading = true
        fetching = viewModelScope.launch {
            try {
                if (search.isNotEmpty() && !append) delay(230)
                val (rows, hasMore) = withContext(Dispatchers.IO) {
                    val response = request("/api/products/feed?offset=$offset&q=" + Uri.encode(search))
                    response.getJSONArray("products").objects().map(::Product) to response.getBoolean("hasMore")
                }
                val old = if (!append) emptyList() else if (search.isEmpty()) home else results.orEmpty()
                val list = (old + rows).distinctBy { it.id }
                if (search.isEmpty()) {
                    home = list
                    val byId = list.associateBy { it.id }
                    saved = saved.map { byId[it.id] ?: it }
                    val first = list.take(48)
                    withContext(Dispatchers.IO) {
                        prefs.edit().putString("catalog",JSONArray(first.map { it.json }).toString()).apply()
                    }
                } else results = list
                nextOffset = offset + rows.size
                more = hasMore && rows.isNotEmpty()
                offline = false
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                offline = true
            } finally { if (isActive) loading = false }
        }
    }

    fun favorite(p: Product) {
        saved = if (saved.any { it.id == p.id }) saved.filter { it.id != p.id } else listOf(p) + saved
        prefs.edit().putString("saved", JSONArray(saved.map { it.json }).toString()).apply()
    }

    fun change(p: Product, size: String, delta: Int) {
        if (busy) return
        if (delta > 0 && !canAdd(lines, p, size)) {
            notice = "Vérifie le stock et choisis une seule boutique et une seule devise."
            return
        }
        val current = lines.firstOrNull { it.product.id == p.id && it.size == size }
        val line = Line(p, size, (current?.qty ?: 0) + delta)
        lines = when {
            current == null && delta > 0 -> lines + line
            line.qty <= 0 -> lines.filter { it != current }
            else -> lines.map { if (it == current) line else it }
        }
        key = UUID.randomUUID().toString()
        prefs.edit().putString("attempt", key).putString("cart", JSONArray(lines.map { it.cached() }).toString()).apply()
    }

    fun submit(name: String, phone: String, place: Place, address: String) {
        if (busy || lines.isEmpty()) return
        busy = true
        error = ""
        val body = JSONObject().put("items",JSONArray(lines.map { it.item() }))
            .put("idempotencyKey",key).put("name",name.trim()).put("phone",phone.trim())
            .put("region",place.region).put("city",place.city).put("address",address.trim())
            .put("subtotal",total).put("currency",lines.first().product.currency)
        viewModelScope.launch {
            try {
                val number = withContext(Dispatchers.IO) {
                    request("/api/native/guest",body).getString("number")
                }
                val receipt = JSONObject().put("number",number).put("total",price(total, lines.first().product.currency))
                    .put("items",JSONArray(lines.map { it.cached() })).put("at",System.currentTimeMillis())
                receipts = (listOf(receipt) + receipts).distinctBy { it.getString("number") }.take(30)
                lines = emptyList()
                key = UUID.randomUUID().toString()
                prefs.edit().putString("receipts", JSONArray(receipts).toString()).remove("cart").remove("attempt").apply()
                order = receipt
                trail.clear()
                trail.addAll(listOf(Page.Home, Page.Settings))
                page = Page.Receipt
            } catch (e: Declined) {
                error = when (e.status) {
                    409 -> "Le prix ou le stock a changé. Vérifie les articles dans le catalogue."
                    429 -> "Trop de demandes. Réessaie plus tard."
                    400 -> "Vérifie tes coordonnées et le contenu du panier."
                    else -> "Confirmation indisponible. Réessaie sans modifier le panier."
                }
            } catch (_: IOException) {
                error = "Connexion interrompue. Réessaie sans modifier ton panier."
            } catch (_: org.json.JSONException) {
                error = "Confirmation indisponible. Réessaie sans modifier ton panier."
            } finally { busy = false }
        }
    }
}
