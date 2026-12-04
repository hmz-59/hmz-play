package com.hmz.play.ui

import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.location.LocationManager
import android.os.SystemClock
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.BluetoothDisabled
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PhoneIphone
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Straight
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.RoundaboutRight
import androidx.compose.material.icons.filled.UTurnLeft
import androidx.compose.material.icons.filled.TurnSlightRight
import androidx.compose.material.icons.filled.TurnSlightLeft
import androidx.compose.material.icons.filled.TurnRight
import androidx.compose.material.icons.filled.TurnLeft
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hmz.play.ble.Cmd
import com.hmz.play.ble.IphoneLink
import com.hmz.play.ble.LinkStatus
import com.hmz.play.ble.Track
import com.hmz.play.data.Apps
import com.hmz.play.data.Split
import kotlinx.coroutines.delay
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.mylocation.GpsMyLocationProvider
import org.osmdroid.views.overlay.mylocation.MyLocationNewOverlay

@Composable
fun Dashboard(locationGranted: Boolean, onNavigate: (Screen) -> Unit) {
    Row(
        Modifier.fillMaxSize().padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        key(locationGranted, C.dark) {
            MapCard(locationGranted, Modifier.weight(1.55f).fillMaxHeight())
        }
        Column(
            Modifier.weight(1f).fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Comme la maquette : ma journée, la réservation, l'alerte de demande, client à bord
            DayCard(Modifier.fillMaxWidth())
            ProCard(Modifier.fillMaxWidth()) { onNavigate(Screen.SETTINGS) }
            LiveHeadline(Modifier.fillMaxWidth()) { onNavigate(Screen.LIVE) }
            Spacer(Modifier.weight(1f))
            AboardButton(Modifier.fillMaxWidth())
        }
    }
}

// ------------------------------------------------------------------ map

private fun darkMapFilter(): ColorMatrixColorFilter {
    val invert = ColorMatrix(
        floatArrayOf(
            -1f, 0f, 0f, 0f, 255f,
            0f, -1f, 0f, 0f, 255f,
            0f, 0f, -1f, 0f, 255f,
            0f, 0f, 0f, 1f, 0f,
        ),
    )
    val m = ColorMatrix().apply { setSaturation(0.3f) }
    m.preConcat(invert)
    val tint = ColorMatrix(
        floatArrayOf(
            0.78f, 0f, 0f, 0f, 0f,
            0f, 0.84f, 0f, 0f, 0f,
            0f, 0f, 0.98f, 0f, 6f,
            0f, 0f, 0f, 1f, 0f,
        ),
    )
    m.postConcat(tint)
    return ColorMatrixColorFilter(m)
}

@Composable
private fun MapCard(locationGranted: Boolean, modifier: Modifier) {
    val ctx = LocalContext.current
    val guide by com.hmz.play.data.Guide.state.collectAsStateWithLifecycle()
    val busy by com.hmz.play.data.Guide.busy.collectAsStateWithLifecycle()
    val err by com.hmz.play.data.Guide.error.collectAsStateWithLifecycle()
    Box(modifier.clip(CardShape).background(Color(0xFF15171C))) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { c ->
                MapView(c).apply {
                    setTileSource(TileSourceFactory.MAPNIK)
                    setMultiTouchControls(false)
                    zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
                    setTilesScaledToDpi(true)
                    if (C.dark) overlayManager.tilesOverlay.setColorFilter(darkMapFilter())
                    overlayManager.tilesOverlay.setLoadingBackgroundColor(android.graphics.Color.rgb(21, 23, 28))
                    overlayManager.tilesOverlay.setLoadingLineColor(android.graphics.Color.rgb(21, 23, 28))
                    controller.setZoom(16.5)
                    controller.setCenter(GeoPoint(50.6292, 3.0573))
                    // tracé de l'itinéraire du GPS HMZ (sous la position)
                    val line = org.osmdroid.views.overlay.Polyline(this).apply {
                        outlinePaint.color = android.graphics.Color.rgb(10, 132, 255)
                        outlinePaint.strokeWidth = 14f
                        outlinePaint.strokeCap = android.graphics.Paint.Cap.ROUND
                        outlinePaint.strokeJoin = android.graphics.Paint.Join.ROUND
                        isEnabled = false
                    }
                    overlays.add(line)
                    tag = line
                    if (locationGranted) {
                        val provider = GpsMyLocationProvider(c).apply {
                            addLocationSource(LocationManager.NETWORK_PROVIDER)
                        }
                        val me = MyLocationNewOverlay(provider, this)
                        me.enableMyLocation()
                        me.enableFollowLocation()
                        overlays.add(me)
                    }
                    onResume()
                }
            },
            update = { map ->
                val line = map.tag as? org.osmdroid.views.overlay.Polyline
                val g = guide
                if (line != null) {
                    val key = g?.points?.size to g?.points?.lastOrNull()
                    if (g == null) { if (line.isEnabled) { line.isEnabled = false; line.setPoints(emptyList()); map.controller.setZoom(16.5); map.invalidate() } }
                    else if (line.relatedObject != key) {
                        line.setPoints(g.points.map { GeoPoint(it.first, it.second) })
                        line.isEnabled = true
                        line.relatedObject = key
                        map.controller.setZoom(17.5)
                        map.invalidate()
                    }
                }
            },
            onRelease = { it.onPause(); it.onDetach() },
        )
        // Appui sur la carte : la recherche d'adresse (GPS HMZ) ou l'appli GPS choisie
        Box(
            Modifier
                .fillMaxSize()
                .clickable(remember { MutableInteractionSource() }, null) {
                    if (com.hmz.play.data.Split.internalNav(ctx)) { if (guide == null) Ui.searchOpen = true } else Split.openNavigation(ctx)
                },
        )
        val g = guide
        if (g != null) {
            GuideBanner(g, Modifier.align(Alignment.TopStart).padding(14.dp).fillMaxWidth())
            Row(Modifier.align(Alignment.BottomStart).padding(14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    Modifier.clip(RoundedCornerShape(50)).background(C.Panel.copy(alpha = 0.94f)).padding(horizontal = 18.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val arr = java.text.SimpleDateFormat("HH:mm", java.util.Locale.FRANCE).format(java.util.Date(g.eta))
                    Text(arr, color = C.Text, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.width(10.dp))
                    Text("${com.hmz.play.data.Guide.minutes(g.left / (g.total / g.duration.coerceAtLeast(1.0)))} · ${com.hmz.play.data.Guide.shortDist(g.left)}", color = C.Sub, fontSize = 15.sp)
                }
                Box(
                    Modifier.clip(RoundedCornerShape(50)).background(C.Red).tap { com.hmz.play.data.Guide.stop() }.padding(horizontal = 18.dp, vertical = 12.dp),
                ) { Text("Arrêter", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold) }
            }
            return@Box
        }
        if (busy || err != null) {
            Box(
                Modifier.align(Alignment.TopCenter).padding(14.dp).clip(RoundedCornerShape(16.dp)).background(C.Panel.copy(alpha = 0.95f))
                    .tap { com.hmz.play.data.Guide.clearError() }.padding(horizontal = 18.dp, vertical = 12.dp),
            ) { Text(if (busy) "Calcul de l'itinéraire…" else err.orEmpty(), color = if (busy) C.Text else C.Orange, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
        }
        Row(
            Modifier.align(Alignment.BottomStart).padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
        Row(
                Modifier
                                    .clip(RoundedCornerShape(50))
                    .background(C.Panel.copy(alpha = 0.94f))
                    .tap { Ui.searchOpen = true }
                    .padding(horizontal = 18.dp, vertical = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Filled.Search, null, tint = C.Sub, modifier = Modifier.size(22.dp))
                Spacer(Modifier.width(10.dp))
                Text("Où allons-nous ?", color = C.Text, fontSize = 17.sp, fontWeight = FontWeight.Medium)
            }
            VoiceButton(46.dp)
            FavoriteChips()
        }
    }
}

/** Bandeau bleu du guidage, comme CarPlay : flèche, distance, instruction. */
@Composable
private fun GuideBanner(g: com.hmz.play.data.Guide.State, modifier: Modifier) {
    val st = g.next
    Row(
        modifier.clip(RoundedCornerShape(20.dp)).background(if (g.rerouting) C.Orange else C.Blue).padding(horizontal = 18.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        val icon = when (st?.kind) {
            "left" -> Icons.Filled.TurnLeft; "right" -> Icons.Filled.TurnRight
            "slight_left" -> Icons.Filled.TurnSlightLeft; "slight_right" -> Icons.Filled.TurnSlightRight
            "uturn" -> Icons.Filled.UTurnLeft; "roundabout" -> Icons.Filled.RoundaboutRight
            "arrive" -> Icons.Filled.Place; else -> Icons.Filled.Straight
        }
        Icon(icon, null, tint = Color.White, modifier = Modifier.size(44.dp))
        Column(Modifier.weight(1f)) {
            Text(
                when { g.rerouting -> "Nouvel itinéraire…"; g.arrived -> "Vous êtes arrivé"; else -> com.hmz.play.data.Guide.shortDist(g.toNext) },
                color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold,
            )
            Text(if (g.arrived) g.label else st?.text ?: g.label, color = Color.White, fontSize = 16.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
        }
    }
}

// ------------------------------------------------------------------ now playing

@Composable
fun rememberPosition(track: Track): Float {
    val now by produceState(SystemClock.elapsedRealtime(), track.playing, track.elapsedAt) {
        while (track.playing) {
            value = SystemClock.elapsedRealtime()
            delay(250)
        }
        value = SystemClock.elapsedRealtime()
    }
    return track.positionAt(now)
}

@Composable
fun Artwork(track: Track, size: Dp, corner: Dp) {
    Box(
        Modifier.size(size).clip(RoundedCornerShape(corner)).background(
            if (track.isEmpty) Brush.linearGradient(listOf(C.Panel2, C.Panel2)) else artBrush(track.title + track.artist),
        ),
        contentAlignment = Alignment.Center,
    ) {
        val art = track.art
        if (art != null) {
            val img = remember(art) { art.asImageBitmap() }
            androidx.compose.foundation.Image(
                img, null, contentScale = androidx.compose.ui.layout.ContentScale.Crop, modifier = Modifier.matchParentSize(),
            )
        } else {
            Icon(Icons.Filled.MusicNote, null, tint = Color.White.copy(alpha = 0.9f), modifier = Modifier.size(size * 0.42f))
        }
    }
}

@Composable
fun ProgressBar(track: Track, modifier: Modifier = Modifier, height: Dp = 5.dp) {
    val pos = rememberPosition(track)
    val target = if (track.duration > 0f) (pos / track.duration).coerceIn(0f, 1f) else 0f
    val fraction by animateFloatAsState(target, tween(250, easing = LinearEasing), label = "progress")
    Box(modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(50)).background(C.Panel2)) {
        Box(Modifier.fillMaxWidth(fraction).fillMaxHeight().clip(RoundedCornerShape(50)).background(C.Text))
    }
}

@Composable
fun NowPlayingCard(modifier: Modifier, onOpen: () -> Unit) {
    val track by IphoneLink.track.collectAsStateWithLifecycle()
    Column(modifier.card().tap(0.97f, onOpen).padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Artwork(track, 74.dp, 12.dp)
            Spacer(Modifier.width(14.dp))
            AnimatedContent(track.title to track.artist, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "t") { (t, a) ->
                Column {
                    Text(
                        t.ifBlank { "Aucune musique" },
                        color = C.Text, fontSize = 19.sp, fontWeight = FontWeight.SemiBold,
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        a.ifBlank { "Lance une musique sur ton iPhone" },
                        color = C.Sub, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
        Spacer(Modifier.weight(1f))
        ProgressBar(track)
        Spacer(Modifier.weight(1f))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
            ControlButton(Icons.Filled.SkipPrevious, 46.dp) { IphoneLink.command(Cmd.PREVIOUS) }
            ControlButton(if (track.playing) Icons.Filled.Pause else Icons.Filled.PlayArrow, 56.dp) {
                IphoneLink.command(Cmd.TOGGLE)
            }
            ControlButton(Icons.Filled.SkipNext, 46.dp) { IphoneLink.command(Cmd.NEXT) }
        }
    }
}

@Composable
fun ControlButton(icon: ImageVector, size: Dp, onClick: () -> Unit) {
    Box(Modifier.size(size + 20.dp).clip(CircleShape).tap(0.85f, onClick), contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = C.Text, modifier = Modifier.size(size))
    }
}

// ------------------------------------------------------------------ info card

@Composable
fun InfoCard(modifier: Modifier, onNavigate: (Screen) -> Unit) {
    val status by IphoneLink.status.collectAsStateWithLifecycle()
    val notifs by IphoneLink.notifications.collectAsStateWithLifecycle()
    val battery by IphoneLink.battery.collectAsStateWithLifecycle()
    val phone by IphoneLink.phoneName.collectAsStateWithLifecycle()
    val latest = notifs.firstOrNull()

    Box(
        modifier.card().tap(0.97f) {
            onNavigate(if (status == LinkStatus.CONNECTED && latest != null) Screen.NOTIFS else Screen.SETTINGS)
        }.padding(18.dp),
    ) {
        if (status == LinkStatus.CONNECTED && latest != null) {
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    AppBadge(latest.appName, 28.dp)
                    Spacer(Modifier.width(10.dp))
                    Text(latest.appName.uppercase(), color = C.Sub, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.weight(1f))
                    Text(ago(latest.time), color = C.Sub, fontSize = 13.sp)
                }
                Spacer(Modifier.height(10.dp))
                Text(latest.title, color = C.Text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(latest.message, color = C.Sub, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        } else {
            val carPhone by com.hmz.play.ble.CarBluetooth.connected.collectAsStateWithLifecycle()
            val (icon, color, title, sub) = if (status != LinkStatus.CONNECTED && carPhone != null) {
                Quad(Icons.Filled.PhoneIphone, C.Green, carPhone!!, "Connecté · appels et musique")
            } else when (status) {
                LinkStatus.CONNECTED -> Quad(Icons.Filled.PhoneIphone, C.Green, phone ?: "iPhone connecté", battery?.let { "Connecté · batterie $it %" } ?: "Connecté")
                LinkStatus.CONNECTING -> Quad(Icons.Filled.Bluetooth, C.Orange, "iPhone non connecté", "Active le Bluetooth de l'iPhone")
                LinkStatus.WAITING -> Quad(Icons.Filled.Bluetooth, C.Orange, "iPhone non connecté", "Active le Bluetooth de l'iPhone")
                LinkStatus.BLUETOOTH_OFF -> Quad(Icons.Filled.BluetoothDisabled, C.Red, "Bluetooth désactivé", "Active le Bluetooth de la tablette")
                LinkStatus.NEED_PERMISSION -> Quad(Icons.Filled.BluetoothDisabled, C.Red, "Autorisations requises", "Touche ici pour les accorder")
            }
            Row(Modifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
                GlyphTile(icon, color, 56.dp)
                Spacer(Modifier.width(16.dp))
                Column {
                    Text(title, color = C.Text, fontSize = 19.sp, fontWeight = FontWeight.SemiBold)
                    Text(sub, color = C.Sub, fontSize = 15.sp)
                }
            }
        }
    }
}

private data class Quad(val icon: ImageVector, val color: Color, val title: String, val sub: String)
