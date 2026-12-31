package ne.revant.mobile

import android.content.Context
import android.util.AtomicFile
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject

private const val RESERVE = 128L * 1024 * 1024
private val imagePrefix = "$BACKEND/storage/v1/object/public/product-images/"
private fun folder(ctx: Context) = File(ctx.noBackupFilesDir,"catalogue")
internal fun photoFile(ctx: Context, url: String): File {
    val hash = MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
    return File(folder(ctx),android.util.Base64.encodeToString(hash,11) + ".img")
}

private suspend fun fetchPhoto(ctx: Context, url: String): Boolean {
    if (!url.startsWith(imagePrefix)) return false
    val file = photoFile(ctx,url)
    if (file.length() > 0) return true
    val tmp = File(file.path + ".part")
    val connection = URL(url).openConnection() as HttpURLConnection
    try {
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 10000
        connection.readTimeout = 22000
        if (connection.responseCode != 200 || connection.contentType?.startsWith("image/") != true) return false
        val limit = 20L * 1024 * 1024
        if (connection.contentLengthLong > limit) return false
        var total = 0L
        connection.inputStream.use { stream ->
            tmp.outputStream().use { output ->
                val buf = ByteArray(32768)
                while (true) {
                    currentCoroutineContext().ensureActive()
                    val n = stream.read(buf)
                    if (n < 0) break
                    total += n
                    if (total > limit) return false
                    output.write(buf,0,n)
                }
            }
        }
        if (total < 1 || (connection.contentLengthLong >= 0 && connection.contentLengthLong != total)) return false
        return tmp.renameTo(file)
    } finally {
        connection.disconnect()
        tmp.delete()
    }
}

internal fun matches(product: Product, term: String): Boolean {
    val words = term.trim().split(' ').filter(String::isNotEmpty)
    return words.all { word -> listOf(product.name,product.category,product.description).any { it.contains(word,true) } }
}

internal class Downloads(private val ctx: Context, private val scope: CoroutineScope,
    private val page: (Int) -> JSONObject = { request("/api/products/feed?offset=$it") },
    private val photo: suspend (Context,String) -> Boolean = ::fetchPhoto) {
    private val root = folder(ctx)
    private val snapshot = AtomicFile(File(root,"catalogue.json"))
    var items by mutableStateOf(emptyList<Product>())
        private set
    var asOf by mutableStateOf("")
        private set
    var summary by mutableStateOf("")
        private set
    var running by mutableStateOf(false)
        private set
    var progress by mutableStateOf("")
        private set
    private var job: Job? = null

    init {
        if (root.exists()) scope.launch {
            val data = withContext(Dispatchers.IO) {
                runCatching { JSONObject(String(snapshot.readFully(),Charsets.UTF_8)) }.getOrNull()
            }
            if (data != null && !running && asOf.isEmpty()) runCatching { display(data) }
        }
    }
    private fun display(data: JSONObject) {
        items = data.getJSONArray("items").rows().map(::Product)
        asOf = DateTimeFormatter.ofPattern("dd/MM/yyyy à HH:mm").withZone(ZoneId.systemDefault())
            .format(Instant.ofEpochMilli(data.getLong("date")))
        summary = items.size.toString() + " articles · " + data.getInt("photos") + " / " + data.getInt("total") + " photos"
    }

    fun stop() { job?.cancel() }
    fun sync() {
        if (running) return
        running = true
        progress = "Lecture du catalogue…"
        job = scope.launch {
            try {
                val snapshotData = withContext(Dispatchers.IO) {
                    root.mkdirs()
                    val all = linkedMapOf<String,Product>()
                    var offset = 0
                    do {
                        ensureActive()
                        val result = page(offset)
                        val batch = result.getJSONArray("products").rows().map(::Product)
                        val size = all.size
                        batch.forEach { all[it.id] = it }
                        offset += batch.size
                        if (!result.getBoolean("hasMore")) break
                        if (size == all.size) throw IOException()
                        withContext(Dispatchers.Main) { progress = "Catalogue · $offset articles" }
                    } while (true)
                    val images = all.values.flatMap { it.images }.distinct()
                    var count = 0
                    images.forEachIndexed { i,url ->
                        ensureActive()
                        if (root.usableSpace < RESERVE) throw IOException()
                        withContext(Dispatchers.Main) { progress = "Photos · " + (i+1) + " / " + images.size }
                        try { if (photo(ctx,url)) count++ } catch (_: IOException) { /* retry missing photos next time */ }
                    }
                    ensureActive()
                    val data = JSONObject().put("date",System.currentTimeMillis())
                        .put("items",JSONArray(all.values.map { it.json })).put("photos",count).put("total",images.size)
                    val file = snapshot.startWrite()
                    try {
                        file.write(data.toString().toByteArray())
                        snapshot.finishWrite(file)
                    } catch (e: Exception) {
                        snapshot.failWrite(file)
                        throw e
                    }
                    val keep = images.map { photoFile(ctx,it).name }.toSet()
                    root.listFiles()?.filter { it.extension == "img" && it.name !in keep }?.forEach { it.delete() }
                    data
                }
                display(snapshotData)
                progress = if (snapshotData.getInt("photos") < snapshotData.getInt("total"))
                    "Certaines photos manquent. Relance le téléchargement pour réessayer."
                    else "Copie disponible sans Internet."
            } catch (e: CancellationException) {
                progress = "Téléchargement interrompu."
                throw e
            } catch (_: Exception) {
                progress = "Téléchargement interrompu. Vérifie la connexion et l’espace disponible."
            } finally { running = false }
        }
    }
}

@Composable
internal fun OfflineSettings(m: Market) {
    val d = m.downloads
    Surface(shape=round,modifier=Modifier.fillMaxWidth()) {
        Column(Modifier.padding(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
            Heading("Catalogue hors ligne")
            if (d.asOf.isNotEmpty()) {
                Caption(d.summary + "\nMis à jour le " + d.asOf)
                OutlinedButton(onClick={m.showLocal()},modifier=Modifier.fillMaxWidth()) { Text("Ouvrir la copie locale") }
            } else Caption("Garde les articles et leurs photos sur ce téléphone. Le téléchargement peut utiliser tes données mobiles.")
            if (d.running) LinearProgressIndicator(Modifier.fillMaxWidth())
            if (d.progress.isNotBlank()) Caption(d.progress)
            Primary(when {
                d.running -> "Interrompre"
                d.asOf.isEmpty() -> "Télécharger le catalogue"
                else -> "Mettre à jour la copie"
            }) { if (d.running) d.stop() else d.sync() }
        }
    }
}
