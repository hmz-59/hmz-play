package com.hmz.play.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hmz.play.data.AudioSource
import com.hmz.play.data.MediaBridge
import com.hmz.play.data.SoundMode
import com.hmz.play.data.Split
import kotlinx.coroutines.delay

/**
 * Gardien du son. Sur cet autoradio, le son Bluetooth est coupé dès que HMZ Play est devant en mode
 * classique. Si « Son garanti » ne tourne pas (autorisation coupée par Android, appli Bluetooth pas
 * encore repérée…), on le relance tout seul quand une musique joue, et un bouton rouge permet de
 * rétablir le son en un geste.
 */
@Composable
fun SoundGuard() {
    val ctx = LocalContext.current
    val media by MediaBridge.info.collectAsStateWithLifecycle()
    var tick by remember { mutableIntStateOf(0) }
    // Vérifie toutes les 5 s (l'autorisation peut revenir, l'overlay peut s'afficher)
    LaunchedEffect(Unit) { while (true) { delay(5_000); tick++ } }
    val overlay = SoundMode.active()
    val enabled = SoundMode.enabled(ctx)
    val svcOn = remember(tick) { Split.serviceEnabled() }
    // Relance automatique : une musique joue et HMZ Play est devant en mode classique → son coupé
    LaunchedEffect(tick, media.playing) {
        if (enabled && !overlay && media.playing && SoundMode.available(ctx)) SoundMode.enter(ctx)
    }
    if (overlay || !enabled) return
    val label = if (!svcOn) "Son coupé ? Active « HMZ Play » dans Accessibilité" else "Son coupé ? Toucher ici pour rétablir le son"
    Box(Modifier.fillMaxSize().padding(top = 14.dp), contentAlignment = Alignment.TopCenter) {
        Text(
            label, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold,
            modifier = Modifier.clip(RoundedCornerShape(24.dp)).background(Color(0xFFD93025))
                .clickable {
                    if (!Split.serviceEnabled()) Split.openAccessibilitySettings(ctx)
                    else if (!SoundMode.enter(ctx)) AudioSource.activate(ctx)
                    tick++
                }
                .padding(horizontal = 20.dp, vertical = 12.dp),
        )
    }
}
