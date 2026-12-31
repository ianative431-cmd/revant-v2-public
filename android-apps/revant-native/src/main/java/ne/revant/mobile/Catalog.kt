package ne.revant.mobile

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.*
import kotlinx.coroutines.tasks.await

@Composable
private fun Favorite(m: Market, p: Product, modifier: Modifier = Modifier) {
    val liked = m.saved.any { it.id == p.id }
    IconButton(onClick={ m.favorite(p) },modifier=modifier,colors=IconButtonDefaults.iconButtonColors(containerColor=scheme.surface)) {
        Icon(if(liked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
            if(liked) "Retirer des favoris" else "Ajouter aux favoris", tint=scheme.primary)
    }
}

@Composable
internal fun Picture(url: String?, desc: String, modifier: Modifier) {
    Box(modifier.clip(round).background(scheme.surfaceVariant), contentAlignment=Alignment.Center) {
        Icon(Icons.Default.ShoppingCart,null,tint=scheme.outline)
        if (!url.isNullOrEmpty()) {
            val ctx = LocalContext.current
            val model by produceState<Any?>(null,url) {
                value = withContext(Dispatchers.IO) { photoFile(ctx,url).takeIf { it.length() > 0L } ?: url }
            }
            AsyncImage(model=model,contentDescription=desc,contentScale=ContentScale.Crop,modifier=Modifier.fillMaxSize())
        }
    }
}

@Composable
private fun PhotoSearch(m: Market) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var reading by remember { mutableStateOf(false) }
    var labels by remember { mutableStateOf(emptyList<String>()) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) scope.launch {
            reading=true
            try {
                labels = withContext(Dispatchers.IO) {
                    val image = InputImage.fromFilePath(context,uri)
                    val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                    try {
                        reader.process(image).await().textBlocks.flatMap { b -> b.lines.map { it.text.trim() } }
                            .filter { it.length in 2..70 }.distinct().take(10)
                    } finally { reader.close() }
                }
                if (labels.isEmpty()) m.notice="Aucune référence lisible. Essaie une photo plus nette."
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { m.notice="Lecture impossible. Essaie une autre photo." }
            finally { reading=false }
        }
    }
    TextButton(onClick={ picker.launch("image/*") }, enabled=!reading) {
        if (reading) CircularProgressIndicator(Modifier.size(20.dp))
        else Text("Lire une référence sur une photo")
    }
    if (labels.isNotEmpty()) AlertDialog(onDismissRequest={ labels=emptyList() },title={ Text("Rechercher une référence") },
        text={ Column(Modifier.verticalScroll(rememberScrollState())) {
            Caption("Seul le texte que tu choisis sera envoyé à Revant pour la recherche.")
            labels.forEach { label -> TextButton(onClick={ m.query=label; m.fetch(); labels=emptyList() }) { Text(label) } }
        } },confirmButton={ TextButton(onClick={ labels=emptyList() }) { Text("Fermer") } })
}

@Composable
internal fun Catalog(m: Market, state: LazyGridState, favorites: Boolean) {
    val local = m.local || (m.offline && m.downloads.asOf.isNotEmpty())
    val source = when {
        favorites -> m.saved
        local -> m.downloads.items.filter { matches(it,m.query) }
        else -> m.results ?: m.home.filter { matches(it,m.query) }
    }
    val list = if (favorites || m.category.isEmpty()) source else source.filter { it.category == m.category }
    if (!favorites) {
        OutlinedTextField(value=m.query, onValueChange={ m.query=it.take(80); m.fetch() }, singleLine=true,
            placeholder={ Text("Que cherches-tu ?") },shape=CircleShape,
            modifier=Modifier.fillMaxWidth().padding(horizontal=16.dp),
            leadingIcon={ Icon(Icons.Default.Search,null) },
            trailingIcon={ if (m.query.isNotEmpty()) IconButton(onClick={m.query="";m.fetch()}) { Icon(Icons.Default.Close,"Effacer") } })
        Row(Modifier.fillMaxWidth().padding(horizontal=16.dp), verticalAlignment=Alignment.CenterVertically) {
            PhotoSearch(m)
        }
        if (m.loading) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
            if (source.isEmpty()) Box(Modifier.padding(horizontal=18.dp,vertical=8.dp)) {
                Caption(if(m.query.isBlank()) "Actualisation en cours. Les favoris et le panier restent disponibles." else "Recherche en cours…")
            }
        }
    }
    LazyVerticalGrid(GridCells.Adaptive(143.dp),state=state,contentPadding=PaddingValues(16.dp,6.dp),
        horizontalArrangement=Arrangement.spacedBy(12.dp),verticalArrangement=Arrangement.spacedBy(16.dp)) {
        if (!favorites) {
            if (local || m.offline) item(span={ GridItemSpan(maxLineSpan) }) {
                Surface(shape=round,color=scheme.secondaryContainer) {
                    Column(Modifier.padding(16.dp)) {
                        Heading(if (local) "Catalogue hors ligne" else "Catalogue en mémoire")
                        Text(if(local) "Copie du " + m.downloads.asOf + ". Prix et stocks à vérifier." else "Connexion indisponible. Prix et stocks à vérifier.")
                        TextButton(onClick={ m.online() }) { Text(if (m.local) "Revenir en ligne" else "Réessayer",color=scheme.onSecondaryContainer) }
                    }
                }
            }
            if (source.any { it.category.isNotEmpty() }) item(span={ GridItemSpan(maxLineSpan) }) {
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    (listOf("") + source.map { it.category }).distinct().forEach { c ->
                        FilterChip(selected=m.category==c,onClick={ m.category=c },label={ Text(c.ifEmpty { "Tout" }) })
                    }
                }
            }
            item(span={ GridItemSpan(maxLineSpan) }) { Heading(if (m.query.isBlank()) "Nouveautés" else "Résultats") }
        }
        if (list.isEmpty() && (!m.loading || favorites)) item(span={ GridItemSpan(maxLineSpan) }) {
            Column(Modifier.padding(vertical=40.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                Heading(if (favorites) "Ta sélection commence ici" else if (m.offline) "Aucun article en mémoire" else "Aucun article trouvé")
                if (favorites) Caption("Touche le cœur d’un article pour le retrouver ici.")
                Primary(if(favorites) "Découvrir les articles" else "Revoir le catalogue") {
                    m.visit(Page.Home); m.query="";m.fetch()
                }
            }
        }
        items(list,key={ it.id },span={ GridItemSpan(if(list.size==1) maxLineSpan else 1) }) { p ->
            Column(Modifier.clip(round).clickable { m.open(p) }.padding(bottom=6.dp)) {
                Box {
                    Picture(p.images.firstOrNull(), p.name, Modifier.fillMaxWidth().heightIn(max=360.dp).aspectRatio(if(list.size==1) 1.2f else .85f))
                    Favorite(m,p,Modifier.align(Alignment.TopEnd).padding(4.dp))
                }
                Column(Modifier.padding(start=6.dp,top=9.dp),verticalArrangement=Arrangement.spacedBy(3.dp)) {
                    Text(p.name,fontWeight=FontWeight.SemiBold,maxLines=2,overflow=TextOverflow.Ellipsis)
                    Text(price(p.amount,p.currency),fontWeight=FontWeight.Black,color=scheme.primary)
                    if(p.stock<1) Caption("Épuisé")
                    if(list.size==1 && p.description.isNotBlank())
                        Text(p.description,color=scheme.onSurfaceVariant,maxLines=2,overflow=TextOverflow.Ellipsis,fontSize=14.sp)
                }
            }
        }
        if(!local && !favorites && m.more && !m.loading && !m.offline) item(span={ GridItemSpan(maxLineSpan) }) {
            OutlinedButton(onClick={ m.fetch(append=true) }) { Text("Afficher la suite") }
        }
    }
}

@Composable
internal fun Detail(m: Market, p: Product) {
    var size by remember(p.id) { mutableStateOf("") }
    val context=LocalContext.current
    val images=p.images.ifEmpty { listOf("") }
    val pager=rememberPagerState(pageCount={ images.size })
    Column(Modifier.fillMaxSize().padding(horizontal=16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(14.dp)) {
            Box {
                HorizontalPager(pager) { i ->
                    Picture(images[i],p.name,Modifier.fillMaxWidth().heightIn(max=430.dp).aspectRatio(1f))
                }
                Favorite(m,p,Modifier.align(Alignment.TopEnd).padding(8.dp))
                if (images.size>1) Surface(Modifier.align(Alignment.BottomEnd).padding(10.dp),shape=CircleShape) {
                    Text("${pager.currentPage+1} / ${images.size}",Modifier.padding(10.dp,5.dp))
                }
            }
            Row(verticalAlignment=Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Heading(p.name)
                    Text(price(p.amount,p.currency),fontSize=24.sp,fontWeight=FontWeight.Black,color=scheme.primary)
                }
                IconButton(onClick={
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type="text/plain"
                        putExtra(Intent.EXTRA_TEXT,p.name+"\n"+HOST+"/produit/"+p.id)
                    }
                    context.startActivity(Intent.createChooser(send,"Partager"))
                }) { Icon(Icons.Default.Share,"Partager") }
            }
            if (p.variants.isNotEmpty()) {
                Heading("Taille")
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    p.variants.forEach { v ->
                        FilterChip(selected=size==v,enabled=p.available(v)>0,onClick={ size=v },label={ Text(v) })
                    }
                }
            }
            if(p.description.isNotBlank()) Caption(p.description)
            if (m.lines.isNotEmpty() && p.shop != m.lines.first().product.shop) Caption("Termine la commande de l’autre boutique avant d’ajouter cet article.")
        }
        OutlinedButton(onClick={ m.writeTo(Contact(p.shop,"Vendeur"),p.name) },
            modifier=Modifier.fillMaxWidth().heightIn(min=49.dp)) {
            Icon(Icons.Default.Email,null,modifier=Modifier.size(20.dp))
            Spacer(Modifier.width(9.dp))
            Text("Écrire au vendeur",fontWeight=FontWeight.Bold,fontSize=16.sp)
        }
        Primary(when {
            p.stock==0 -> "Épuisé"
            p.variants.isNotEmpty() && size.isEmpty() -> "Choisis une taille"
            else -> "Ajouter au panier"
        },canAdd(m.lines,p,size)) {
            m.change(p,size,1)
            m.visit(Page.Cart)
        }
        Spacer(Modifier.height(2.dp))
    }
}
