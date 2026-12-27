package ne.revant.mobile

import android.app.Application
import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import android.graphics.Canvas
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.io.IOException
import java.time.Instant
import androidx.lifecycle.viewModelScope
import org.json.JSONArray
import org.json.JSONObject
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.*

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[35],qualifiers="w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TestMarket {
    @get:Rule val rule=createAndroidComposeRule<ComponentActivity>()
    private val item=Product(JSONObject("""{"id":"a","name":"Boubou","base_price":12500,"currency":"XOF","shop_id":"s","stock_quantity":3,"product_type":"clothing","size_stock":{"S":1,"M":3}}"""))
    private fun screen(file:String) {
        rule.waitForIdle()
        val bmp=rule.runOnIdle {
            val view=rule.activity.window.decorView
            Bitmap.createBitmap(view.width,view.height,Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }
        }
        val dir=File("build/screens").apply { mkdirs() }
        File(dir,"$file.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG,100,it) }
    }

    @Test fun localExperience() {
        val app=ApplicationProvider.getApplicationContext<Application>()
        val m=Market(app)
        m.home=listOf(item)
        m.more=false
        assertTrue(m.places.map { it.region }.distinct().size==8)
        rule.setContent { Revant(m) }
        rule.onNodeWithText("Boubou").performClick()
        rule.onNodeWithText("Choisis une taille").assertIsNotEnabled()
        rule.onNodeWithText("S").performClick()
        rule.onNodeWithText("Ajouter au panier").performClick()
        rule.onNodeWithText("Continuer en invité").assertExists()
        rule.runOnIdle { assertEquals(12500L,m.total) }
        screen("panier")
        rule.onNodeWithText("Continuer en invité").performClick()
        rule.onNodeWithText("Confirmer la commande").assertIsNotEnabled()
        rule.onNodeWithContentDescription("Retour").performClick()
        rule.onNodeWithContentDescription("Mon espace").performClick()
        rule.onNodeWithText("Thème et couleurs").performClick()
        screen("theme")
        rule.onNodeWithText("Sombre").performClick()
        rule.onNodeWithText("Améthyste").performClick()
        screen("nuit")
        val restored=Market(app)
        assertEquals(2,restored.palette)
        assertEquals("Sombre",restored.mode)
        assertEquals(12500L,restored.total)
    }

    @Test fun backFollowsVisits() {
        val m = Market(ApplicationProvider.getApplicationContext<Application>())
        m.home = listOf(item)
        m.more = false
        rule.setContent { Revant(m) }
        fun systemBack(expected: Page) {
            rule.runOnIdle { rule.activity.onBackPressedDispatcher.onBackPressed() }
            rule.runOnIdle { assertEquals(expected, m.page) }
        }
        rule.onNodeWithContentDescription("Favoris").performClick()
        rule.onNodeWithContentDescription("Panier").performClick()
        rule.onNodeWithContentDescription("Mon espace").performClick()
        rule.onNodeWithText("Thème et couleurs").performClick()
        systemBack(Page.Settings)
        systemBack(Page.Cart)
        systemBack(Page.Saved)
        systemBack(Page.Home)
        rule.onNodeWithText("Boubou").performClick()
        systemBack(Page.Home)
        rule.runOnIdle {
            m.visit(Page.Cart)
            m.open(item)
            m.visit(Page.Cart)
        }
        systemBack(Page.Home)
        rule.runOnIdle { m.category = "Mode" }
        systemBack(Page.Home)
        assertFalse(m.handlesBack)
    }

    // waitUntil advances the Compose clock. Robolectric's paused Android
    // looper also needs to process Main continuations from Dispatchers.IO.
    private fun awaitWork(done: () -> Boolean) {
        rule.waitUntil(10000) {
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
            done()
        }
        rule.waitForIdle()
    }

    private class Memory : PrivateStore {
        val data=java.util.concurrent.ConcurrentHashMap<String,JSONObject>()
        override fun load(id: String) = data[id]
        override fun save(id: String,value: JSONObject?) {
            if (value == null) data.remove(id) else data[id]=value
        }
        override fun clear() { data.clear() }
    }

    @Test fun nativeChat() {
        val app=ApplicationProvider.getApplicationContext<Application>()
        val store=Memory()
        val contact=JSONObject().put("name","Atelier test").put("city","Niamey").put("shopId","s").put("asBuyer",true)
        val ids=java.util.concurrent.CopyOnWriteArrayList<String>()
        val messages=JSONArray()
        val service: Transport = { url,_,token,_,body ->
            when {
                url.endsWith("view=config") -> JSONObject().put("url",BACKEND).put("key","test")
                url.contains("grant_type=password") -> JSONObject().put("access_token","jwt").put("refresh_token","refresh")
                    .put("user",JSONObject().put("id","account").put("email","acheteur@example.com"))
                url.contains("logout") -> JSONObject()
                token != "jwt" -> throw ServiceError(401)
                url.contains("view=sellers") -> JSONObject().put("sellers",JSONArray().put(contact)).put("more",false).put("next",1)
                url.contains("view=inbox") -> JSONObject().put("threads",JSONArray()).put("more",false).put("next",0)
                url.contains("view=thread") -> JSONObject(contact.toString()).put("messages",messages).put("more",false)
                    .put("conversation",if(messages.length()==0) JSONObject.NULL else "thread")
                body?.optString("action") == "send" -> {
                    ids.add(body.getString("clientId"))
                    if (ids.size == 1) throw IOException()
                    val msg=JSONObject().put("id",ids.last()).put("text",body.getString("body"))
                        .put("mine",true).put("at",Instant.now().toString())
                    messages.put(msg)
                    JSONObject().put("conversation","thread").put("message",msg)
                }
                else -> throw IOException()
            }
        }
        val m=Market(app,store,service)
        m.home=listOf(item)
        m.more=false
        rule.setContent { Revant(m) }
        rule.onNodeWithText("Boubou").performClick()
        rule.onNodeWithText("Écrire au vendeur").performClick()
        rule.onNodeWithText("Continuer avec Google").assertExists()
        screen("connexion")
        rule.onNodeWithContentDescription("Retour").performClick()
        rule.runOnIdle { assertEquals(Page.Product,m.page) }
        rule.onNodeWithContentDescription("Retour").performClick()
        rule.onNodeWithContentDescription("Messages").performClick()
        rule.runOnIdle { m.mail.login("acheteur@example.com","fictif") }
        awaitWork { !m.mail.busy && !m.mail.loading }
        assertNotNull(m.mail.failure,m.mail.account)
        rule.onNodeWithText("Vendeurs").performClick()
        awaitWork { !m.mail.loading }
        assertEquals(m.mail.failure + m.mail.status,1,m.mail.directory.size)
        screen("vendeurs")
        rule.onNodeWithText("Atelier test").performClick()
        awaitWork { !m.mail.loading }
        rule.onNode(hasSetTextAction()).performTextInput("Bonjour !")
        rule.runOnIdle {
            assertTrue(ids.isEmpty())
            val reopened=Market(app,store,service)
            reopened.mail.open(Contact("s","Test"))
            assertEquals("Bonjour !",reopened.mail.draft)
        }
        rule.onNodeWithContentDescription("Envoyer").performClick()
        awaitWork { !m.mail.sending && m.mail.failure.isNotEmpty() }
        rule.runOnIdle { assertEquals("Bonjour !",m.mail.draft) }
        rule.onNodeWithContentDescription("Envoyer").performClick()
        awaitWork { !m.mail.sending && !m.mail.loading }
        assertTrue(m.mail.failure,m.mail.rows.isNotEmpty())
        assertEquals(2,ids.size)
        assertEquals(ids.first(),ids.last())
        rule.runOnIdle { assertEquals("",m.mail.draft) }
        screen("discussion")
        rule.onNodeWithContentDescription("Retour").performClick()
        rule.runOnIdle { m.mail.signOut() }
        awaitWork { store.data.isEmpty() }
    }

    @Test fun fullOfflineCatalogue() {
        val app=ApplicationProvider.getApplicationContext<Application>()
        val m=Market(app)
        val seen=java.util.concurrent.CopyOnWriteArrayList<Int>()
        val downloads = Downloads(app,m.viewModelScope,page={ offset ->
            seen.add(offset)
            val array=JSONArray()
            for (i in offset until minOf(offset+24,53)) {
                array.put(JSONObject(item.json.toString()).put("id",i.toString()).put("name","Boubou $i"))
            }
            JSONObject().put("products",array).put("hasMore",offset+24 < 53)
        })
        rule.runOnIdle { downloads.sync() }
        awaitWork { !downloads.running }
        assertEquals(listOf(0,24,48),seen.toList())
        assertEquals(downloads.progress,53,downloads.items.size)
        val copy=Market(app)
        awaitWork { copy.downloads.items.size==53 }
        rule.runOnIdle {
            copy.showLocal()
            copy.query="boubou 52"
            copy.fetch()
            assertFalse(copy.loading)
            assertEquals(1,copy.downloads.items.count { matches(it,copy.query) })
        }
    }

    @Test fun googleReturnAndConsent() {
        val app=ApplicationProvider.getApplicationContext<Application>()
        val store=Memory()
        var challenge=""
        var allowed=false
        val m=Market(app,store) { url,method,token,_,body ->
            when {
                url.endsWith("view=config") -> JSONObject().put("url",BACKEND).put("key","test")
                url.contains("grant_type=pkce") -> {
                    assertEquals("temporary-test-code-12345678",body!!.getString("auth_code"))
                    val digested=java.security.MessageDigest.getInstance("SHA-256")
                        .digest(body.getString("code_verifier").toByteArray())
                    assertEquals(challenge,android.util.Base64.encodeToString(digested,11))
                    JSONObject().put("access_token","jwt").put("refresh_token","refresh")
                        .put("user",JSONObject().put("id","account").put("email","acheteur@example.com"))
                }
                token != "jwt" -> throw ServiceError(401)
                method == "PUT" -> {
                    assertEquals("1",body!!.getJSONObject("data").getJSONObject("legal_consent")
                        .getJSONObject("versions").getString("cgu"))
                    allowed=true
                    JSONObject()
                }
                !allowed -> throw ServiceError(403,JSONObject().put("error","consent")
                    .put("documents",JSONObject().put("cgu","1").put("confidentialite","1")))
                url.contains("view=thread") -> JSONObject().put("name","Test").put("shopId","s").put("messages",JSONArray()).put("more",false)
                else -> throw IOException()
            }
        }
        rule.runOnIdle {
            m.writeTo(Contact("s","Vendeur"),"Boubou")
            m.mail.google {
                assertEquals("google",it.getQueryParameter("provider"))
                assertEquals("$HOST/auth/callback?next=%2Fmobile-chat",it.getQueryParameter("redirect_to"))
                challenge=it.getQueryParameter("code_challenge")!!
            }
        }
        awaitWork { !m.mail.busy }
        assertTrue(challenge.isNotEmpty())
        val uri=android.net.Uri.parse("$RETURN_SCHEME://auth/callback?code=temporary-test-code-12345678")
        rule.runOnIdle {
            m.mail.finishGoogle(uri.buildUpon().authority("wrong").build()) { fail("wrong host") }
            assertNull(m.mail.account)
            m.mail.finishGoogle(uri) { assertTrue(it) }
        }
        awaitWork { !m.mail.busy && !m.mail.loading }
        assertNotNull(m.mail.consent)
        assertFalse(allowed)
        assertNull(store.load("pkce"))
        rule.runOnIdle { m.mail.accept() }
        awaitWork { !m.mail.busy && !m.mail.loading }
        assertTrue(allowed)
        assertEquals("Test",m.mail.contact?.name)
        assertTrue(m.mail.suggestion!!.contains("Boubou"))
    }

    @Test fun stockBounds() {
        assertFalse(canAdd(emptyList(),item,""))
        val cart=listOf(Line(item,"S",1))
        assertFalse(canAdd(cart,item,"S"))
        assertTrue(canAdd(cart,item,"M"))
        assertFalse(canAdd(cart+Line(item,"M",2),item,"M"))
        assertFalse(canAdd(cart,Product(JSONObject(item.json.toString()).put("shop_id","other")),"S"))
    }
}
