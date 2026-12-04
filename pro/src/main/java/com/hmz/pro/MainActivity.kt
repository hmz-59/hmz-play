package com.hmz.pro

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.hmz.pro.data.Day
import com.hmz.pro.data.Gps
import com.hmz.pro.data.LiveAlerts
import com.hmz.pro.data.LiveInfo
import com.hmz.pro.data.ProPrefs
import com.hmz.pro.data.Nav
import com.hmz.pro.data.Panel
import com.hmz.pro.ui.SetupScreen

class MainActivity : ComponentActivity() {
    private var canOverlay by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Day.load(this)
        com.hmz.pro.data.Ui.load(this)
        LiveInfo.start(this)
        com.hmz.pro.data.Sync.start(this)
        com.hmz.pro.data.Updater.check()
        requestPermissions(listOfNotNull(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, if (Build.VERSION.SDK_INT >= 33) Manifest.permission.POST_NOTIFICATIONS else null).toTypedArray(), 1)
        setContent {
            SetupScreen(
                canOverlay = canOverlay,
                askOverlay = {
                    startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
                },
                start = {
                    if (!Settings.canDrawOverlays(this)) {
                        Nav.toast(this, "Autorise d'abord l'affichage par-dessus les autres applis")
                    } else {
                        Day.goOnline()
                        Panel.expanded.value = true
                        PanelService.start(this)
                        Nav.openGps(this)
                    }
                },
                stop = { Day.pause(); PanelService.stop(this) },
                client = { startActivity(Intent(this, ClientActivity::class.java)) },
            )
        }
        demo(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        demo(intent)
    }

    /** Screens for the automatic preview on the build server (adb extras only). */
    private fun demo(i: Intent) {
        when (i.getStringExtra("hmz_demo")) {
            "fill" -> {
                ProPrefs.save(this, "Hamza", "Toyota Prius", Gps.WAZE.id, 250, "https://exemple.com/reserver-hamza", "HMZ-Invité", "bienvenue")
                setIntent(Intent(i).apply { removeExtra("hmz_demo") })
                recreate()
            }
            "panel" -> {
                if (Day.state.value.rides.isEmpty()) listOf(18, 25, 12, 30).forEach { Day.addRide(it) }
                Day.goOnline()
                Panel.expanded.value = true
                PanelService.start(this)
                LiveAlerts.demo()
            }
            "fold" -> Panel.expanded.value = false
            "unfold" -> Panel.expanded.value = true
            "client" -> startActivity(Intent(this, ClientActivity::class.java))
        }
    }

    override fun onResume() {
        super.onResume()
        canOverlay = Settings.canDrawOverlays(this)
    }
}
