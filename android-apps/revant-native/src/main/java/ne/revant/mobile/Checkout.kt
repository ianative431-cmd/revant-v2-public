package ne.revant.mobile

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.*
import java.text.DateFormat
import java.util.Date
import java.util.Locale

private const val shipping = "Livraison à confirmer par la boutique avant paiement. Aucun débit à cette étape."

@Composable
internal fun Basket(m: Market, state: androidx.compose.foundation.lazy.LazyListState) {
    if (m.lines.isEmpty()) {
        Column(Modifier.padding(20.dp),verticalArrangement=Arrangement.spacedBy(16.dp)) {
            Heading("Ton panier est vide")
            Caption("Les articles que tu ajoutes restent sur ce téléphone, même hors connexion.")
            Primary("Explorer le catalogue") { m.visit(Page.Home) }
        }
        return
    }
    Column(Modifier.fillMaxSize().padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        LazyColumn(Modifier.weight(1f),state=state,verticalArrangement=Arrangement.spacedBy(10.dp)) {
            items(m.lines,key={ it.key }) { line ->
                val p=line.product
                Surface(shape=round) {
                    Row(Modifier.fillMaxWidth().padding(12.dp),verticalAlignment=Alignment.CenterVertically) {
                        Picture(p.images.firstOrNull(),p.name,Modifier.size(80.dp).clickable { m.open(p) })
                        Column(Modifier.weight(1f).padding(start=12.dp)) {
                            Text(p.name+" "+line.size,fontWeight=FontWeight.Bold)
                            Text(price(p.amount*line.qty,p.currency),color=scheme.primary)
                            Row(verticalAlignment=Alignment.CenterVertically) {
                                IconButton(onClick={m.change(p,line.size,-1)}) {
                                    if (line.qty==1) Icon(Icons.Default.Delete,"Supprimer") else Text("−",fontSize=24.sp)
                                }
                                Text(line.qty.toString())
                                IconButton(onClick={m.change(p,line.size,1)},enabled=canAdd(m.lines,p,line.size)) {
                                    Icon(Icons.Default.Add,"Ajouter une unité")
                                }
                            }
                        }
                    }
                }
            }
        }
        Heading("Sous-total · "+price(m.total,m.lines.first().product.currency))
        Caption(shipping)
        Primary("Continuer en invité") { m.visit(Page.Checkout) }
    }
}

@Composable
internal fun Form(m: Market) {
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var location by remember { mutableStateOf<Place?>(null) }
    var show by remember { mutableStateOf(false) }
    var term by remember { mutableStateOf("") }
    if (show) AlertDialog(onDismissRequest={show=false},title={Text("Ville ou commune")},text={
        Column {
            OutlinedTextField(term,{term=it},label={Text("Rechercher")},singleLine=true)
            LazyColumn(Modifier.heightIn(max=320.dp)) {
                items(m.places.filter { it.toString().contains(term.trim(),true) }) { place ->
                    Text(place.toString(),Modifier.fillMaxWidth().clickable {
                        location=place;show=false;term=""
                    }.padding(vertical=14.dp))
                }
            }
        }
    },confirmButton={TextButton(onClick={show=false}){Text("Fermer")}})
    Column(Modifier.verticalScroll(rememberScrollState()).padding(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        Heading("Commander sans compte")
        OutlinedTextField(name,{name=it.take(100)},Modifier.fillMaxWidth(),enabled=!m.busy,label={Text("Nom et prénom")},singleLine=true)
        OutlinedTextField(phone,{phone=it.take(24)},Modifier.fillMaxWidth(),enabled=!m.busy,label={Text("Téléphone")},
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Phone),singleLine=true)
        OutlinedButton(onClick={show=true},enabled=!m.busy,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
            Text(location?.toString() ?: "Choisir une commune du Niger")
        }
        OutlinedTextField(address,{address=it.take(300)},Modifier.fillMaxWidth(),enabled=!m.busy,label={Text("Adresse et repère")},minLines=2)
        val currency=m.lines.firstOrNull()?.product?.currency ?: return@Column
        Heading("Sous-total · "+price(m.total,currency))
        Caption(shipping)
        Caption("Revant transmet tes coordonnées à la boutique pour organiser la livraison.")
        if (m.error.isNotEmpty()) Text(m.error,color=scheme.error)
        Primary(if (m.busy) "Envoi en cours…" else "Confirmer la commande",
            !m.busy && location!=null && name.trim().length>=2 && phone.count { it.isDigit() } in 8..15 &&
                phone.all { it in "0123456789+ ()-" } && address.trim().length>=5) {
            location?.let { m.submit(name,phone,it,address) }
        }
    }
}

@Composable
internal fun Orders(m: Market) {
    LazyColumn(contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        if(m.receipts.isEmpty()) item { Caption("Tes commandes passées depuis ce téléphone apparaîtront ici.") }
        items(if(m.page==Page.Receipt) listOfNotNull(m.order) else m.receipts) { receipt ->
            Surface(shape=round,modifier=Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
                    Text("Commande envoyée",color=scheme.primary,fontWeight=FontWeight.Bold)
                    Heading(receipt.getString("number"))
                    Caption(DateFormat.getDateTimeInstance(DateFormat.MEDIUM,DateFormat.SHORT,Locale.FRANCE)
                        .format(Date(receipt.getLong("at"))))
                    HorizontalDivider()
                    val items=receipt.getJSONArray("items")
                    repeat(items.length()) { i ->
                        val row=items.getJSONObject(i)
                        Text(row.getInt("quantity").toString()+" × "+row.getJSONObject("product").getString("name")+" "+row.optString("variant_label"))
                    }
                    Heading("Sous-total · "+receipt.getString("total"))
                    Caption(shipping)
                }
            }
        }
        item { Primary("Retour au catalogue") { m.visit(Page.Home); m.fetch() } }
    }
}
