package com.hmz.play.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.BluetoothDisabled
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hmz.play.ble.IphoneLink
import com.hmz.play.ble.LinkStatus
import com.hmz.play.data.Apps
import com.hmz.play.data.Shell
import com.hmz.play.data.Split
import androidx.compose.foundation.Image
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.graphics.drawable.toBitmap
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun Sidebar(screen: Screen, onNavigate: (Screen) -> Unit) {
    val ctx = LocalContext.current
    val status by IphoneLink.status.collectAsStateWithLifecycle()
    val battery by IphoneLink.battery.collectAsStateWithLifecycle()
    val notifs by IphoneLink.notifications.collectAsStateWithLifecycle()
    val track by IphoneLink.track.collectAsStateWithLifecycle()

    // Fit every head-unit height (1024x600, 1280x720…): smaller tiles and fewer recents when short.
    val h = androidx.compose.ui.platform.LocalConfiguration.current.screenHeightDp
    val tile = when { h < 520 -> 52.dp; h < 620 -> 60.dp; else -> 70.dp }
    val gap = if (h < 620) 10.dp else 18.dp
    val maxRecents = when { h >= 720 -> 2; h >= 600 -> 1; else -> 0 }
    Column(
        Modifier.fillMaxHeight().width(104.dp).background(C.Bg).padding(vertical = if (h < 620) 10.dp else 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Clock()
        WeatherLabel(13)
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            val carPhone by com.hmz.play.ble.CarBluetooth.connected.collectAsStateWithLifecycle()
            val connected = status == LinkStatus.CONNECTED || carPhone != null
            Icon(
                if (connected) Icons.Filled.Bluetooth else Icons.Filled.BluetoothDisabled,
                null,
                tint = if (connected) C.Blue else C.Sub,
                modifier = Modifier.size(15.dp),
            )
            if (connected && battery != null) {
                Spacer(Modifier.width(3.dp))
                Text("${battery}%", color = C.Text, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        }

        Spacer(Modifier.weight(1f))

        Column(verticalArrangement = Arrangement.spacedBy(gap), horizontalAlignment = Alignment.CenterHorizontally) {
            DockButton(Icons.Filled.Navigation, C.Blue, size = tile) { Split.openNavigation(ctx) }
            DockButton(Icons.Filled.MusicNote, C.Pink, active = track.playing, size = tile) { onNavigate(Screen.MUSIC) }
            DockButton(Icons.AutoMirrored.Filled.Chat, C.Green, badge = notifs.size, size = tile) { onNavigate(Screen.NOTIFS) }
            // Réservations (comme la maquette) : ouvre la réservation à accepter
            val rem by com.hmz.play.pro.Sync.remote.collectAsStateWithLifecycle()
            if (rem != null) DockButton(Icons.Filled.Event, androidx.compose.ui.graphics.Color(0xFF2EE6A8), badge = rem?.pending?.size ?: 0, size = tile) {
                rem?.pending?.firstOrNull()?.let { com.hmz.play.pro.Popup.show(com.hmz.play.pro.Popup.Notice.NewBooking(it.id)) } ?: onNavigate(Screen.HOME)
            }
            // Recent apps, like the CarPlay side bar
            val recents = remember(screen, maxRecents) {
                Shell.recents(ctx).filterNot { Split.isNavigation(it) }.take(maxRecents).mapNotNull { pkg ->
                    runCatching { pkg to ctx.packageManager.getApplicationIcon(pkg).toBitmap(160, 160).asImageBitmap() }.getOrNull()
                }
            }
            recents.forEach { (pkg, icon) ->
                Image(
                    icon, null,
                    modifier = Modifier.size(tile).clip(RoundedCornerShape(16.dp)).tap { Shell.open(ctx, pkg) },
                )
            }
        }

        Spacer(Modifier.height(gap))
        RideButton(compact = true)
        Spacer(Modifier.weight(1f))

        // The "home" button: dashboard <-> app grid, like the CarPlay one.
        val onHome = screen == Screen.HOME
        Box(
            Modifier
                .size(if (h < 620) 50.dp else 58.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(C.Panel)
                .tap { onNavigate(if (onHome) Screen.APPS else Screen.HOME) },
            contentAlignment = Alignment.Center,
        ) {
            Crossfade(onHome, label = "home") { home ->
                Icon(
                    if (home) Icons.Filled.Apps else Icons.Filled.Dashboard,
                    null,
                    tint = C.Text,
                    modifier = Modifier.size(30.dp),
                )
            }
        }
    }
}

@Composable
private fun DockButton(
    icon: ImageVector,
    color: Color,
    badge: Int = 0,
    active: Boolean = false,
    size: androidx.compose.ui.unit.Dp = 70.dp,
    onClick: () -> Unit,
) {
    Box(Modifier.tap(onClick = onClick)) {
        GlyphTile(icon, color, size)
        AnimatedVisibility(
            visible = badge > 0,
            enter = scaleIn(),
            exit = scaleOut(),
            modifier = Modifier.align(Alignment.TopEnd).offset(x = 6.dp, y = (-6).dp),
        ) {
            Box(
                Modifier.size(24.dp).clip(CircleShape).background(C.Red),
                contentAlignment = Alignment.Center,
            ) {
                Text(if (badge > 9) "9+" else "$badge", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
        if (active) {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .offset(y = 9.dp)
                    .size(5.dp)
                    .clip(CircleShape)
                    .background(C.Text),
            )
        }
    }
}

@Composable
fun Clock() {
    val fmt = SimpleDateFormat("HH:mm", Locale.FRANCE)
    val time by produceState(fmt.format(Date())) {
        while (true) {
            value = fmt.format(Date())
            delay(1000 - System.currentTimeMillis() % 1000)
        }
    }
    Text(time, color = C.Text, fontSize = 24.sp, fontWeight = FontWeight.SemiBold)
}
