package ne.revant.mobile

import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import coil.compose.AsyncImage
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.delay
import org.json.JSONObject

private fun clock(iso: String): String = runCatching {
    val local = Instant.parse(iso).atZone(ZoneId.systemDefault())
    val pattern = when {
        local.toLocalDate() == LocalDate.now() -> "HH:mm"
        local.year == LocalDate.now().year -> "d MMM · HH:mm"
        else -> "dd/MM/yy · HH:mm"
    }
    local.format(DateTimeFormatter.ofPattern(pattern,Locale.FRANCE))
}.getOrDefault("")

@Composable
internal fun MailActions(m: Market) {
    val mail = m.mail
    if (mail.account == null) return
    var menu by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf("") }
    val chat = m.page == Page.Chat
    if (mail.consent == null && !mail.unavailable) {
        IconButton(onClick={ mail.refresh() },enabled=!mail.loading && !mail.sending) {
            Icon(Icons.Default.Refresh,"Actualiser les messages")
        }
    }
    if (!chat || mail.consent != null || (!mail.contact?.conversation.isNullOrBlank() && !mail.unavailable)) {
        Box {
            IconButton(onClick={ menu=true },enabled=!mail.busy && !mail.sending) {
                Icon(Icons.Default.MoreVert,"Options de messagerie")
            }
            DropdownMenu(expanded=menu,onDismissRequest={menu=false}) {
                if (chat && mail.consent == null) DropdownMenuItem(
                    text={ Text("Bloquer ce contact") },onClick={menu=false;confirm="block"})
                else DropdownMenuItem(text={ Text("Se déconnecter") },onClick={menu=false;confirm="logout"})
            }
        }
    }
    if (confirm.isNotBlank()) {
        val block = confirm == "block"
        AlertDialog(onDismissRequest={confirm=""},title={Text(if (block) "Bloquer ce contact ?" else "Se déconnecter ?")},
            text={Text(if (block) "Vous ne pourrez plus échanger de messages sur Revant."
                else "Les messages enregistrés et les brouillons seront effacés de ce téléphone. Les conversations resteront sur ton compte.")},
            confirmButton={ TextButton(onClick={
                confirm=""
                if (block) mail.block() else { mail.signOut(); if (chat) m.back() }
            }) { Text(if (block) "Bloquer" else "Se déconnecter") } },
            dismissButton={ TextButton(onClick={confirm=""}) { Text("Annuler") } })
    }
}

@Composable
internal fun MailScreen(m: Market) {
    val mail = m.mail
    val owner = LocalLifecycleOwner.current
    val chat = m.page == Page.Chat
    LaunchedEffect(owner,mail.account?.id,mail.consent,chat) {
        if (mail.account != null && mail.consent == null) {
            owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                try {
                    mail.startReading()
                    while (true) {
                        delay(if (chat) 12000L else 30000L)
                        mail.refresh(quiet=true)
                    }
                } finally { mail.stopReading() }
            }
        }
    }
    if (mail.busy || mail.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
    if (mail.account == null || mail.consent != null) {
        SignIn(mail)
        return
    }
    if (mail.failure.isNotEmpty() || mail.status.isNotEmpty()) {
        Surface(Modifier.fillMaxWidth().padding(horizontal=16.dp,vertical=5.dp),shape=round,color=scheme.surface) {
            Row(Modifier.padding(start=14.dp,end=6.dp,top=6.dp,bottom=6.dp),verticalAlignment=Alignment.CenterVertically) {
                Text(mail.failure.ifEmpty { mail.status },Modifier.weight(1f),fontSize=13.sp,
                    color=if (mail.failure.isNotEmpty()) scheme.error else scheme.onSurfaceVariant)
                if (!mail.unavailable) TextButton(onClick={mail.refresh()}) { Text("Actualiser") }
            }
        }
    }
    if (chat) Discussion(mail) else Contacts(m)
}

@Composable
private fun SignIn(mail: Mailbox) {
    val context = LocalContext.current
    val links = LocalUriHandler.current
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val consent = mail.consent != null
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal=20.dp,vertical=12.dp),
        verticalArrangement=Arrangement.spacedBy(14.dp)) {
        Surface(shape=round,color=scheme.secondaryContainer,modifier=Modifier.fillMaxWidth()) {
            Column(Modifier.padding(21.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Email,null,Modifier.size(30.dp))
                Text(if (consent) "Ton compte Revant" else "Écrire à un vendeur",
                    fontSize=23.sp,fontWeight=FontWeight.Black,letterSpacing=(-.6).sp)
                Text(when {
                    consent -> "Consulte et accepte ces documents pour utiliser la messagerie."
                    mail.contact != null -> "Connecte-toi pour poser ta question sur cet article."
                    else -> "Retrouve tes conversations et contacte directement les boutiques actives."
                },fontSize=15.sp,lineHeight=21.sp)
            }
        }
        if (mail.failure.isNotEmpty()) Text(mail.failure,color=scheme.error)
        if (consent) {
            TextButton(onClick={links.openUri("$HOST/legal/cgu")}) { Text("Conditions générales d’utilisation") }
            TextButton(onClick={links.openUri("$HOST/legal/confidentialite")}) { Text("Politique de confidentialité") }
            Primary("J’accepte les deux documents",!mail.busy) { mail.accept() }
            return@Column
        }
        OutlinedButton(onClick={ mail.google { uri -> CustomTabsIntent.Builder().build().launchUrl(context,uri) } },
            enabled=!mail.busy,modifier=Modifier.fillMaxWidth().heightIn(min=53.dp)) {
            Text("Continuer avec Google",fontWeight=FontWeight.Bold,fontSize=16.sp)
        }
        Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
            HorizontalDivider(Modifier.weight(1f))
            Caption("ou par e-mail")
            HorizontalDivider(Modifier.weight(1f))
        }
        OutlinedTextField(value=email,onValueChange={ email=it.take(254) },label={Text("Adresse e-mail")},
            modifier=Modifier.fillMaxWidth(),shape=round,singleLine=true,
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email,imeAction=ImeAction.Next))
        OutlinedTextField(value=password,onValueChange={password=it},label={ Text("Mot de passe") },
            modifier=Modifier.fillMaxWidth(),shape=round,singleLine=true,visualTransformation=PasswordVisualTransformation(),
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password,imeAction=ImeAction.Done))
        Primary("Se connecter",!mail.busy && email.contains("@") && password.isNotEmpty()) {
            mail.login(email,password)
            password=""
        }
        TextButton(onClick={links.openUri("$HOST/connexion")},modifier=Modifier.align(Alignment.CenterHorizontally)) {
            Text("Aide à la connexion sur Revant")
        }
    }
}

@Composable
private fun Badge(person: Contact) {
    Box(Modifier.size(50.dp).clip(CircleShape).background(scheme.secondaryContainer),contentAlignment=Alignment.Center) {
        Text(person.name.take(1).uppercase(),fontSize=21.sp,fontWeight=FontWeight.Bold,color=scheme.onSecondaryContainer)
        if (person.logo.startsWith("https://")) AsyncImage(model=person.logo,contentDescription=null,
            contentScale=ContentScale.Crop,modifier=Modifier.fillMaxSize())
    }
}

@Composable
private fun Contacts(m: Market) {
    val mail=m.mail
    val sellers=mail.sellers
    var search by remember(sellers) { mutableStateOf("") }
    val list = (if (sellers) mail.directory else mail.inbox).filter {
        val person = Contact(it)
        listOf(person.name,person.city,it.optJSONObject("last")?.str("text").orEmpty())
            .any { part -> part.contains(search.trim(),ignoreCase=true) }
    }
    Column(Modifier.fillMaxSize().padding(horizontal=16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        Text(mail.account?.email.orEmpty(),Modifier.padding(start=3.dp),color=scheme.onSurfaceVariant,fontSize=13.sp,
            maxLines=1,overflow=TextOverflow.Ellipsis)
        Row(Modifier.fillMaxWidth().clip(CircleShape).background(scheme.surfaceVariant).padding(4.dp)) {
            listOf("Discussions","Vendeurs").forEachIndexed { index, label ->
                val chosen = sellers == (index == 1)
                Surface(onClick={ mail.chooseSellers(index==1) },shape=CircleShape,modifier=Modifier.weight(1f),
                    color=if (chosen) scheme.surface else androidx.compose.ui.graphics.Color.Transparent) {
                    Box(Modifier.heightIn(min=46.dp),contentAlignment=Alignment.Center) {
                        Text(label,fontWeight=FontWeight.Bold,color=if(chosen) scheme.primary else scheme.onSurfaceVariant)
                    }
                }
            }
        }
        OutlinedTextField(value=search,onValueChange={search=it.take(80)},modifier=Modifier.fillMaxWidth(),
            singleLine=true,shape=CircleShape,leadingIcon={ Icon(Icons.Default.Search,null) },
            placeholder={ Text(if(sellers) "Boutique ou ville" else "Rechercher une discussion") },
            trailingIcon={ if (search.isNotEmpty()) IconButton(onClick={search=""}) { Icon(Icons.Default.Close,"Effacer") } })
        LazyColumn(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(8.dp),contentPadding=PaddingValues(bottom=16.dp)) {
            if (list.isEmpty() && !mail.loading) item {
                Column(Modifier.fillMaxWidth().padding(vertical=24.dp,horizontal=6.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
                    Heading(when {
                        search.isNotBlank() -> "Aucun résultat"
                        sellers -> "Aucun vendeur disponible"
                        else -> "Aucune discussion"
                    })
                    if (search.isNotBlank()) Caption("Essaie un autre mot.")
                    else if (!sellers) {
                        Caption("Choisis une boutique active pour lui écrire, même sans commande.")
                        Primary("Voir les vendeurs") { mail.chooseSellers(true) }
                    }
                }
            }
            items(list,key={Contact(it).key}) { json ->
                val person = Contact(json)
                val last = json.optJSONObject("last")
                val sub = if (sellers) person.city.ifEmpty { "Boutique active" } else if (last == null) "Écrire un message"
                    else (if (last.optBoolean("mine")) "Moi · " else "") + last.str("text")
                Surface(onClick={ m.writeTo(person) },shape=round,modifier=Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(14.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                        Badge(person)
                        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                            Text(person.name,fontWeight=FontWeight.Bold,maxLines=1,overflow=TextOverflow.Ellipsis)
                            Text(sub,color=scheme.onSurfaceVariant,fontSize=14.sp,maxLines=1,overflow=TextOverflow.Ellipsis)
                        }
                        if (sellers) Icon(Icons.Default.Email,"Écrire à " + person.name,tint=scheme.primary)
                        else Text(clock(json.str("at")),fontSize=11.sp,color=scheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
private fun Bubble(row: JSONObject) {
    val mine = row.getBoolean("mine")
    val fg = if (mine) scheme.onPrimary else scheme.onSurface
    Box(Modifier.fillMaxWidth(),contentAlignment=if(mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Surface(Modifier.fillMaxWidth(.84f).wrapContentWidth(if(mine) Alignment.End else Alignment.Start),
            shape=RoundedCornerShape(21.dp,21.dp,if (mine) 5.dp else 21.dp,if (mine) 21.dp else 5.dp),
            color=if(mine) scheme.primary else scheme.surface) {
            Column(Modifier.padding(horizontal=15.dp,vertical=11.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                Text(row.str("text"),color=fg,fontSize=16.sp,lineHeight=22.sp)
                Text(clock(row.str("at")),color=fg.copy(alpha=.78f),fontSize=11.sp,modifier=Modifier.align(Alignment.End))
            }
        }
    }
}

@Composable
private fun Discussion(mail: Mailbox) {
    val target = mail.contact ?: return
    val state = rememberLazyListState()
    val newest = mail.rows.firstOrNull()
    LaunchedEffect(newest?.str("id")) {
        if (newest != null && (state.firstVisibleItemIndex < 2 || newest.optBoolean("mine"))) state.scrollToItem(0)
    }
    Column(Modifier.fillMaxSize().padding(horizontal=15.dp),verticalArrangement=Arrangement.spacedBy(9.dp)) {
        if (target.city.isNotBlank()) Text(target.city,color=scheme.onSurfaceVariant,fontSize=14.sp,modifier=Modifier.padding(start=6.dp))
        if (mail.rows.isEmpty()) Box(Modifier.weight(1f).fillMaxWidth(),contentAlignment=Alignment.Center) {
            if (!mail.loading && !mail.unavailable) Column(horizontalAlignment=Alignment.CenterHorizontally,
                verticalArrangement=Arrangement.spacedBy(10.dp)) {
                Badge(target)
                Heading("Commencer la discussion")
                Caption("Seul ton interlocuteur recevra ton message.")
            }
        } else LazyColumn(Modifier.weight(1f),state=state,reverseLayout=true,verticalArrangement=Arrangement.spacedBy(9.dp)) {
            items(mail.rows,key={it.getString("id")}) { Bubble(it) }
            if (mail.more) item {
                TextButton(onClick={mail.refresh(previous=true)},enabled=!mail.loading,modifier=Modifier.fillMaxWidth()) {
                    Text("Messages précédents")
                }
            }
        }
        if (!mail.unavailable) {
            if (mail.draft.isEmpty()) mail.suggestion?.let { text ->
                Surface(onClick={mail.useSuggestion()},shape=round,color=scheme.surfaceVariant) {
                    Text(text,Modifier.padding(14.dp,10.dp),fontSize=14.sp,color=scheme.primary,maxLines=3,overflow=TextOverflow.Ellipsis)
                }
            }
            Row(Modifier.fillMaxWidth().padding(bottom=8.dp),verticalAlignment=Alignment.Bottom,
                horizontalArrangement=Arrangement.spacedBy(9.dp)) {
                OutlinedTextField(value=mail.draft,onValueChange=mail::edit,modifier=Modifier.weight(1f),shape=round,
                    maxLines=5,readOnly=mail.sending,placeholder={Text("Ton message")},
                    keyboardOptions=KeyboardOptions(capitalization=KeyboardCapitalization.Sentences))
                FilledIconButton(onClick=mail::send,modifier=Modifier.size(54.dp),enabled=mail.draft.isNotBlank() && !mail.sending) {
                    if (mail.sending) CircularProgressIndicator(Modifier.size(23.dp),strokeWidth=2.dp)
                    else Icon(Icons.AutoMirrored.Filled.Send,"Envoyer")
                }
            }
            if (mail.draft.length > 1800) Caption(mail.draft.length.toString() + " / 2 000")
        }
    }
}
