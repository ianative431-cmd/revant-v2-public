package ne.revant.mobile

import android.os.Bundle
import android.content.Intent
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import androidx.core.view.WindowCompat

class MainActivity : ComponentActivity() {
    private val market by viewModels<Market>()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null || market.home.isEmpty()) market.fetch()
        processLogin(intent)
        setContent { Revant(market) }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        processLogin(intent)
    }
    private fun processLogin(intent: Intent?) {
        if (intent?.action != Intent.ACTION_VIEW) return
        val uri = intent.data ?: return
        intent.data = null
        market.mail.finishGoogle(uri) { chat ->
            market.visit(if (chat) Page.Chat else Page.Messages)
        }
    }
}

internal data class Swatch(val label: String, val ink: Color, val light: Color)
internal val colors = listOf(
    Swatch("Vert citron", Color(0xff215933),Color(0xffb8fa85)),
    Swatch("Tangerine",Color(0xffa93e0d),Color(0xffffb27d)),
    Swatch("Améthyste",Color(0xff673ac0),Color(0xffd0baff)),
    Swatch("Marron",Color(0xff74432d),Color(0xffd99f77)),
    Swatch("Gris",Color(0xff495562),Color(0xffc2cbd4)),
    Swatch("Jaune sable",Color(0xff865b08),Color(0xfff5d275)),
    Swatch("Vert clair",Color(0xff176544),Color(0xff9be8bc)),
    Swatch("Beige",Color(0xff705e49),Color(0xffe7d7bd))
)
internal val round = RoundedCornerShape(22.dp)
internal val scheme: ColorScheme @Composable get() = MaterialTheme.colorScheme

@Composable
internal fun Revant(m: Market) {
    val swatch = colors[m.palette]
    val dark = m.mode == "Sombre" || (m.mode == "Auto" && isSystemInDarkTheme())
    val view = LocalView.current
    SideEffect {
        (view.context as? ComponentActivity)?.let {
            WindowCompat.getInsetsController(it.window,view).apply {
                isAppearanceLightStatusBars = !dark
                isAppearanceLightNavigationBars = !dark
            }
        }
    }
    val base = if (dark) Color(0xff101212) else Color(0xfff7f8f5)
    val ink = if (dark) Color(0xfff7f8f5) else Color(0xff171916)
    val palette = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = if (dark) swatch.light else swatch.ink, onPrimary = base,
        surface = if (dark) Color(0xff1c1e1e) else Color.White,
        onSurface = ink, background = base, onBackground = ink,
        secondaryContainer = swatch.light, onSecondaryContainer = Color(0xff101612),
        surfaceVariant = ink.copy(alpha=.075f), onSurfaceVariant = ink.copy(alpha=.72f),
        outline = ink.copy(alpha=.35f), outlineVariant = ink.copy(alpha=.13f),
        surfaceTint = Color.Transparent
    )
    val tabs = mapOf(Page.Home to Icons.Default.Home, Page.Saved to Icons.Default.Favorite,
        Page.Messages to Icons.Default.Email, Page.Cart to Icons.Default.ShoppingCart, Page.Settings to Icons.Default.Person)
    val homeScroll = rememberLazyGridState()
    val savedScroll = rememberLazyGridState()
    val cartScroll = androidx.compose.foundation.lazy.rememberLazyListState()
    // Keep the viewport on return from a product. Only filter changes reset it.
    LaunchedEffect(m.query, m.category) {
        if (m.page == Page.Home) homeScroll.scrollToItem(0)
    }
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(m.notice) {
        if (m.notice.isNotEmpty()) {
            val msg = m.notice
            snackbar.currentSnackbarData?.dismiss()
            snackbar.showSnackbar(msg)
            if (m.notice == msg) m.notice = ""
        }
    }
    BackHandler(enabled = m.handlesBack) { m.back() }
    MaterialTheme(colorScheme = palette) {
        Scaffold(contentWindowInsets = WindowInsets.safeDrawing,
            snackbarHost = { SnackbarHost(snackbar) },
            bottomBar = {
                if (m.page in tabs) {
                    Row(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(14.dp,8.dp)
                        .clip(CircleShape).background(ink).padding(6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        tabs.forEach { (p, icon) ->
                            val active = m.page == p
                            val fg = if (active) Color(0xff171916) else base
                            Row(Modifier.clip(CircleShape).background(if (active) swatch.light else Color.Transparent)
                                .semantics { selected = active }.clickable { m.visit(p) }
                                .heightIn(min=48.dp).widthIn(min=48.dp).padding(horizontal=12.dp),
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                                Icon(icon,p.title, tint = fg)
                                if (active && androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 380 && androidx.compose.ui.platform.LocalDensity.current.fontScale < 1.13f) Text(when(p) {
                                    Page.Home -> "Accueil"
                                    Page.Settings -> "Moi"
                                    else -> p.title
                                },Modifier.padding(start=6.dp),color=fg,fontSize=13.sp,fontWeight=FontWeight.Bold)
                                if (p == Page.Cart && m.lines.isNotEmpty() && androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 355)
                                    Text(m.lines.sumOf { it.qty }.let { if (it>99) "99+" else it.toString() },Modifier.padding(start=3.dp),fontSize=12.sp,color=fg)
                            }
                        }
                    }
                }
            }
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding).imePadding()) {
                Row(Modifier.fillMaxWidth().padding(horizontal=14.dp, vertical=6.dp),
                    verticalAlignment=Alignment.CenterVertically) {
                    if (m.page !in tabs) IconButton(onClick={ m.back() }, enabled=!m.busy) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack,"Retour")
                    }
                    val thread = m.page == Page.Chat && m.mail.account != null
                    Text(when {
                            m.page == Page.Home -> "Revant"
                            thread -> m.mail.contact?.name ?: m.page.title
                            else -> m.page.title
                        },Modifier.weight(1f).padding(start=4.dp),fontSize=if (thread) 20.sp else 25.sp,
                        maxLines=1,overflow=androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                        letterSpacing=(-.6).sp,fontWeight=FontWeight.Black)
                    if (m.page == Page.Messages || m.page == Page.Chat) MailActions(m)
                    if (m.page == Page.Home) IconButton(onClick={ m.online() }, enabled=!m.loading) {
                        Icon(Icons.Default.Refresh,"Actualiser")
                    }
                }
                key(m.page) {
                    when (m.page) {
                        Page.Home -> Catalog(m,homeScroll,false)
                        Page.Saved -> Catalog(m,savedScroll,true)
                        Page.Product -> m.selected?.let { Detail(m,it) }
                        Page.Messages, Page.Chat -> MailScreen(m)
                        Page.Cart -> Basket(m,cartScroll)
                        Page.Checkout -> Form(m)
                        Page.Receipt, Page.Orders -> Orders(m)
                        Page.Settings, Page.Theme -> Settings(m,swatch)
                    }
                }
            }
        }
    }
}

@Composable
internal fun Heading(label: String) = Text(label,fontWeight=FontWeight.Bold,fontSize=18.sp,letterSpacing=(-.4).sp)

@Composable
internal fun Caption(label: String) = Text(label,color=scheme.onSurfaceVariant,fontSize=14.sp,lineHeight=20.sp)

@Composable
internal fun Primary(label: String, enabled: Boolean = true, onClick: () -> Unit) {
    Button(onClick=onClick, enabled=enabled, modifier=Modifier.fillMaxWidth().heightIn(min=53.dp)) {
        Text(label, fontWeight=FontWeight.Bold, fontSize=16.sp)
    }
}

@Composable
private fun Settings(m: Market, swatch: Swatch) {
    Column(Modifier.verticalScroll(rememberScrollState()).padding(18.dp),verticalArrangement=Arrangement.spacedBy(16.dp)) {
        Box(Modifier.fillMaxWidth().clip(round).background(Brush.linearGradient(listOf(swatch.ink,Color(0xff121514))))) {
            Canvas(Modifier.matchParentSize()) {
                for (i in 1..11) drawCircle(swatch.light.copy(alpha=.65f),minOf(size.width*.42f, size.height) * (i+2)/12f,
                    center=androidx.compose.ui.geometry.Offset(size.width*1.04f, size.height*.04f),
                    style=androidx.compose.ui.graphics.drawscope.Stroke(1.6.dp.toPx()))
            }
            Column(Modifier.padding(22.dp)) {
                Text("REVANT   /   LOCAL",letterSpacing=2.sp,fontWeight=FontWeight.Bold,color=swatch.light,fontSize=11.sp)
                Spacer(Modifier.height(40.dp))
                Text(swatch.label,color=Color.White,fontWeight=FontWeight.Black,fontSize=25.sp)
                Text(m.mode,color=Color.White)
            }
        }
        if (m.page == Page.Settings) {
            listOf(Page.Theme,Page.Orders).forEach { target ->
                Surface(onClick={ m.visit(target) },shape=round,modifier=Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(20.dp),verticalAlignment=Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Heading(target.title)
                            Caption(if (target == Page.Theme) "8 palettes et 3 modes" else "Commandes invité sur cet appareil")
                        }
                        Icon(Icons.Default.KeyboardArrowRight,null)
                    }
                }
            }
            OfflineSettings(m)
            Caption("Les favoris, le panier et les commandes restent sur ce téléphone. Pour passer commande, connecte-toi à Internet.")
            Caption("Communes du Niger · IGNN / OCHA Niger, COD-AB v01 · CC BY 3.0 IGO")
            return@Column
        }
        Heading("Mode d’affichage")
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
            listOf("Clair","Sombre","Auto").forEach { mode ->
                FilterChip(selected=m.mode==mode,onClick={ m.theme(newMode=mode) },label={ Text(mode) },
                    modifier=Modifier.weight(1f).heightIn(min=48.dp))
            }
        }
        Heading("Couleur d’accent")
        colors.chunked(2).forEach { pair ->
            Row(horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                pair.forEach { c ->
                    val active=c==swatch
                    Surface(onClick={ m.theme(index=colors.indexOf(c)) },modifier=Modifier.weight(1f).semantics { selected=active },
                        shape=RoundedCornerShape(18.dp),border=BorderStroke(1.dp,if(active)scheme.primary else scheme.outlineVariant)) {
                        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                            Row(Modifier.fillMaxWidth().height(32.dp).clip(CircleShape)) {
                                Box(Modifier.fillMaxHeight().weight(2f).background(c.ink))
                                Box(Modifier.fillMaxHeight().weight(1f).background(c.light),contentAlignment=Alignment.Center) {
                                    if (active) Icon(Icons.Default.Check,"Sélectionné",tint=Color.Black)
                                }
                            }
                            Text(c.label,fontWeight=FontWeight.Bold,fontSize=14.sp)
                        }
                    }
                }
            }
        }
    }
}
