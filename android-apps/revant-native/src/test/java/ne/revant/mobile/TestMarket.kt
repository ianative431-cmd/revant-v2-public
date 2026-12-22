package ne.revant.mobile

import android.app.Application
import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import android.graphics.Canvas
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.core.app.ApplicationProvider
import java.io.File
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

    @Test fun stockBounds() {
        assertFalse(canAdd(emptyList(),item,""))
        val cart=listOf(Line(item,"S",1))
        assertFalse(canAdd(cart,item,"S"))
        assertTrue(canAdd(cart,item,"M"))
        assertFalse(canAdd(cart+Line(item,"M",2),item,"M"))
        assertFalse(canAdd(cart,Product(JSONObject(item.json.toString()).put("shop_id","other")),"S"))
    }
}
