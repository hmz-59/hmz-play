package com.hmz.pro

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import com.hmz.pro.data.Ui
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import android.view.View
import android.view.WindowManager
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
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
import com.hmz.pro.data.Day
import com.hmz.pro.data.LiveInfo
import com.hmz.pro.data.Panel
import com.hmz.pro.ui.DriverPanel

/**
 * Keeps the HMZ panel on top of the driver's GPS (Waze, Google Maps…). The window only covers the
 * panel itself, so the rest of the screen stays fully usable in the GPS.
 */
class PanelService : Service(), LifecycleOwner, SavedStateRegistryOwner, ViewModelStoreOwner {
    private val reg = LifecycleRegistry(this)
    private val ssrc = SavedStateRegistryController.create(this)
    override val lifecycle: Lifecycle get() = reg
    override val savedStateRegistry: SavedStateRegistry get() = ssrc.savedStateRegistry
    override val viewModelStore = ViewModelStore()
    private var view: View? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ssrc.performAttach()
        ssrc.performRestore(null)
        reg.currentState = Lifecycle.State.CREATED
        Day.load(this)
        com.hmz.pro.data.Ui.load(this)
        LiveInfo.start(this)
        com.hmz.pro.data.Sync.start(this)
        goForeground()
        show()
        reg.currentState = Lifecycle.State.RESUMED
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (view == null) show()
        return START_STICKY
    }

    private fun goForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("panel", "Panneau HMZ", NotificationManager.IMPORTANCE_MIN))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "panel")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("HMZ Pro est actif")
            .setContentText("Le panneau reste par-dessus ton GPS")
            .setContentIntent(open)
            .setOngoing(true)
            .build()
        val gps = com.hmz.pro.data.Odometer.allowed(this)
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, if (gps) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else if (Build.VERSION.SDK_INT >= 29 && gps) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        else startForeground(1, n)
        com.hmz.pro.data.Odometer.start(this)
    }

    private fun show() {
        if (!Settings.canDrawOverlays(this)) return
        val wm = getSystemService(WindowManager::class.java)
        val compose = ComposeView(this).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
            setContent {
                val hidden by Panel.hidden.collectAsState()
                if (!hidden) DriverPanel()
            }
        }
        compose.setViewTreeLifecycleOwner(this)
        compose.setViewTreeSavedStateRegistryOwner(this)
        compose.setViewTreeViewModelStoreOwner(this)
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply { gravity = side(Ui.state.value.left) }
        runCatching { wm.addView(compose, lp); view = compose }
        // the driver can move the panel left/right from the settings, live
        main.launch {
            Ui.state.collect { st ->
                if (lp.gravity != side(st.left)) { lp.gravity = side(st.left); runCatching { wm.updateViewLayout(compose, lp) } }
            }
        }
    }

    private val main = kotlinx.coroutines.MainScope()
    private fun side(left: Boolean) = (if (left) Gravity.START else Gravity.END) or Gravity.CENTER_VERTICAL

    override fun onDestroy() {
        com.hmz.pro.data.Odometer.stop()
        main.cancel()
        reg.currentState = Lifecycle.State.DESTROYED
        view?.let { v -> runCatching { getSystemService(WindowManager::class.java).removeView(v) } }
        view = null
        viewModelStore.clear()
        super.onDestroy()
    }

    companion object {
        fun start(ctx: Context) {
            val i = Intent(ctx, PanelService::class.java)
            ctx.startForegroundService(i)
        }
        fun stop(ctx: Context) = ctx.stopService(Intent(ctx, PanelService::class.java))
    }
}
