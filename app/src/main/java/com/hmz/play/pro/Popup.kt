package com.hmz.play.pro

import android.content.Context
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.compose.ui.platform.ComposeView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.hmz.play.data.LiveAlerts
import com.hmz.play.data.Shell
import com.hmz.play.data.SplitService
import com.hmz.play.ui.HmzTheme
import com.hmz.play.ui.LiveAlertOverlay
import com.hmz.play.ui.ProPopup
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * Ce qui doit apparaître même quand Waze (ou une autre appli) est en plein écran : nouvelle
 * réservation, offre d'hôtel, message client, alerte de demande, rappel de course. Quand HMZ Play
 * est devant, les mêmes cartes s'affichent dans HMZ Play ; sinon une fenêtre passe par-dessus l'appli.
 */
object Popup : LifecycleOwner, SavedStateRegistryOwner, ViewModelStoreOwner {
    sealed interface Notice {
        val id: String
        data class NewBooking(override val id: String) : Notice
        data class Message(override val id: String) : Notice
    }

    val notice = MutableStateFlow<Notice?>(null)
    /** « Client à bord » activé à la main (il s'active aussi tout seul entre « Je suis arrivé » et « Course terminée »). */
    val aboardManual = MutableStateFlow(false)

    fun show(n: Notice) { notice.value = n; poke() }
    fun dismiss() { notice.value = null; poke() }

    private val main = Handler(Looper.getMainLooper())
    private var app: Context? = null
    private var started = false

    fun start(ctx: Context) {
        app = ctx.applicationContext
        if (started) return
        started = true
        CoroutineScope(SupervisorJob() + Dispatchers.Main).launch {
            combine(notice, LiveAlerts.current) { n, a -> n != null || a != null }.collect { poke() }
        }
    }

    fun poke() { main.post { update() } }

    // ---------- la fenêtre par-dessus les autres applis ----------
    private val reg = LifecycleRegistry(this)
    private val ssrc = SavedStateRegistryController.create(this)
    override val lifecycle: Lifecycle get() = reg
    override val savedStateRegistry: SavedStateRegistry get() = ssrc.savedStateRegistry
    override val viewModelStore = ViewModelStore()
    private var root: FrameLayout? = null
    private var wm: WindowManager? = null
    private var shown = false

    init {
        ssrc.performAttach()
        ssrc.performRestore(null)
        reg.currentState = Lifecycle.State.CREATED
    }

    private fun update() {
        val svc = SplitService.instance
        val hmzFront = svc?.hmzOnTop() ?: Shell.hmzVisible
        val need = (notice.value != null || LiveAlerts.current.value != null) && !hmzFront
        if (need) open() else close()
    }

    private fun open() {
        if (shown) return
        val svc = SplitService.instance
        val ctx: Context = svc ?: app ?: return
        val type = when {
            svc != null -> WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
            Settings.canDrawOverlays(ctx) -> if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else return
            else -> return
        }
        val w = ctx.getSystemService(WindowManager::class.java)
        val owner = this
        val frame = FrameLayout(ctx).apply {
            setViewTreeLifecycleOwner(owner)
            setViewTreeSavedStateRegistryOwner(owner)
            setViewTreeViewModelStoreOwner(owner)
            addView(ComposeView(ctx).apply { setContent { HmzTheme { ProPopup(); LiveAlertOverlay() } } }, FrameLayout.LayoutParams(-1, -1))
        }
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
            PixelFormat.TRANSLUCENT,
        )
        runCatching { w.addView(frame, lp) }.onSuccess {
            root = frame; wm = w; shown = true
            reg.currentState = Lifecycle.State.RESUMED
        }
    }

    private fun close() {
        if (!shown) return
        shown = false
        reg.currentState = Lifecycle.State.CREATED
        runCatching { wm?.removeViewImmediate(root) }
        root = null
    }
}
