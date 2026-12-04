package com.hmz.play.ui

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.hmz.play.data.Sounds
import com.hmz.play.pro.Booking
import com.hmz.play.pro.Popup
import com.hmz.play.pro.Remote
import com.hmz.play.pro.Sync
import com.hmz.play.pro.hourly

private val Mint = Color(0xFF2EE6A8)

/** Mise en route : choisir son GPS, relier son téléphone, activer la barre par-dessus les applis. */
object Setup {
    var open by mutableStateOf(false)
    var askGps by mutableStateOf(false)
}

@Composable
fun SetupSheet() {
    val ctx = LocalContext.current
    if (!Setup.open && !Setup.askGps) return
    var tick by remember { mutableIntStateOf(0) }
    androidx.lifecycle.compose.LifecycleResumeEffect(Unit) { tick++; onPauseOrDispose { } }
    val r by Sync.remote.collectAsStateWithLifecycle()
    val bt by com.hmz.play.ble.CarBluetooth.connected.collectAsStateWithLifecycle()
    val apps = remember(tick) { com.hmz.play.data.Split.navApps(ctx) }
    val gps = remember(tick) { com.hmz.play.data.Split.navChoice(ctx) }
    val bar = remember(tick) { com.hmz.play.data.Split.serviceEnabled() }
    val linked = Sync.configured(ctx)
    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.7f)).clickable(remember { MutableInteractionSource() }, null) { },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.widthIn(max = 880.dp).fillMaxWidth(0.88f).clip(RoundedCornerShape(28.dp)).background(Color(0xFF1C1C1E)).padding(24.dp)
                .androidx_verticalScroll(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(if (Setup.askGps && !Setup.open) "Quel GPS veux-tu utiliser ?" else "Mise en route · une seule fois", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
            // 1. GPS
            Text("1 · Mon GPS ${if (gps != null) "✓" else ""}", color = if (gps != null) C.Green else Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            if (apps.isEmpty()) Text("Aucun GPS installé : Waze s'installera au premier appui sur Navigation.", color = C.Sub, fontSize = 15.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                apps.take(4).forEach { (label, pkg) ->
                    Box(
                        Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if (gps == pkg) C.Blue else Color(0xFF2C2C2E))
                            .tap(0.96f) {
                                com.hmz.play.data.Split.setNavChoice(ctx, pkg); tick++
                                if (Setup.askGps && !Setup.open) { Setup.askGps = false; com.hmz.play.data.Split.openNavigation(ctx) }
                            }.padding(vertical = 14.dp),
                        contentAlignment = Alignment.Center,
                    ) { Text(label, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1) }
                }
            }
            if (Setup.open) {
                // 2. barre HMZ par-dessus les applis
                Text("2 · Barre HMZ par-dessus Waze et les autres applis ${if (bar) "✓" else ""}", color = if (bar) C.Green else Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                if (!bar) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Accessibilité → HMZ Play → Activer (sans ça, Waze cache tout et les réservations n'apparaissent pas par-dessus)", color = C.Sub, fontSize = 15.sp, modifier = Modifier.weight(1f))
                    PillButton("Ouvrir", C.Blue) { com.hmz.play.data.Split.openAccessibilitySettings(ctx) }
                }
                // 3. téléphone
                Text("3 · Mon iPhone en Bluetooth ${if (bt != null) "✓ $bt" else ""}", color = if (bt != null) C.Green else Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                if (bt == null) Text("Appels, messages et musique : connecte ton iPhone en Bluetooth à la tablette (Réglages Bluetooth de l'iPhone → nom de la tablette).", color = C.Sub, fontSize = 15.sp)
                Text("4 · Mon compte chauffeur (réservations) ${if (linked) "✓" else ""}", color = if (linked) C.Green else Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                if (!linked) PairSettings()
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Btn(if (gps != null && bar && linked) "C'est parti" else "Plus tard", if (gps != null && bar && linked) Mint else Color(0xFF2C2C2E),
                        if (gps != null && bar && linked) MintInk else Color.White, Modifier.weight(1f)) { Setup.open = false; Setup.askGps = false }
                }
            } else {
                Btn("Annuler", Color(0xFF2C2C2E), modifier = Modifier.fillMaxWidth()) { Setup.askGps = false }
            }
        }
    }
}

@Composable
private fun Modifier.androidx_verticalScroll(): Modifier = this.verticalScroll(androidx.compose.foundation.rememberScrollState())
private val MintInk = Color(0xFF06140F)

private fun dm(b: Booking) = b.date.drop(5).split('-').reversed().joinToString("/")

/** Client à bord : à la main, ou tout seul entre « Je suis arrivé » et « Course terminée ». */
@Composable
fun aboard(): Boolean {
    val manual by Popup.aboardManual.collectAsStateWithLifecycle()
    val r by Sync.remote.collectAsStateWithLifecycle()
    return manual || r?.next?.status == "arrived"
}

@Composable
private fun Btn(label: String, bg: Color, fg: Color = Color.White, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.clip(RoundedCornerShape(16.dp)).background(bg).tap(0.96f, onClick).padding(vertical = 15.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = fg, fontSize = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
}

// ---------------------------------------------------------------- carte qui surgit (réservation, message)

@Composable
fun ProPopup() {
    val n by Popup.notice.collectAsStateWithLifecycle()
    val r by Sync.remote.collectAsStateWithLifecycle()
    val priv = aboard()
    val notice = n ?: return
    val rem = r ?: return
    val b = (rem.pending + rem.inbox).firstOrNull { it.id == notice.id }
    if (b == null || (notice is Popup.Notice.NewBooking && b.status != "pending")) {
        LaunchedEffect(notice) { Popup.dismiss() }
        return
    }
    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.55f))
            .clickable(remember { MutableInteractionSource() }, null) { },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            Modifier.widthIn(max = 760.dp).fillMaxWidth(0.8f).clip(RoundedCornerShape(30.dp)).background(Color(0xFF111114))
                .border(2.dp, Mint, RoundedCornerShape(30.dp)).padding(26.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            when (notice) {
                is Popup.Notice.NewBooking -> {
                    Text(if (b.offer) "OFFRE · ${b.partner.uppercase()}" else "NOUVELLE RÉSERVATION", color = Mint, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text(
                        "${dm(b)} · ${b.time} · ${b.name}" + (if (b.room.isNotBlank()) " (ch. ${b.room})" else "") + (if (!priv) b.price?.let { " · $it €" } ?: "" else ""),
                        color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    )
                    Text("${b.from} → ${b.to}", color = Color(0xFFA1A1A6), fontSize = 19.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (b.min != null && b.km != null) Text("${b.min} min · ${"%.1f".format(b.km).replace('.', ',')} km", color = Color(0xFFA1A1A6), fontSize = 17.sp)
                    if (!priv) rem.hourly(b, b.price)?.let { (h, v) ->
                        Text("$v · ≈ $h €/h net", color = when (v) { "Rentable" -> C.Green; "Moyen" -> C.Orange; else -> C.Red }, fontSize = 19.sp, fontWeight = FontWeight.Bold)
                    }
                    if (b.note.isNotBlank()) Text("« ${b.note} »", color = Color(0xFFA1A1A6), fontSize = 16.sp, maxLines = 2)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (b.offer) {
                            Btn("Je prends", Mint, MintInk, Modifier.weight(1f)) { Sync.offer(b.id, true); Popup.dismiss() }
                            Btn("Je passe", Color(0xFF2C2C2E), modifier = Modifier.weight(1f)) { Sync.offer(b.id, false); Popup.dismiss() }
                        } else {
                            Btn("Accepter", Mint, MintInk, Modifier.weight(1f)) { Sync.accept(b.id); Popup.dismiss() }
                            Btn("Refuser", Color(0xFF2C2C2E), modifier = Modifier.weight(1f)) { Sync.refuse(b.id); Popup.dismiss() }
                        }
                        Btn("Plus tard", Color(0xFF2C2C2E), modifier = Modifier.weight(0.7f)) { Popup.dismiss() }
                    }
                }
                is Popup.Notice.Message -> {
                    Text("MESSAGE DE ${b.name.uppercase()}", color = Mint, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    Text(b.lastClient, color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.SemiBold, maxLines = 4, overflow = TextOverflow.Ellipsis)
                    Text("Course ${dm(b)} · ${b.time}", color = Color(0xFFA1A1A6), fontSize = 16.sp)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        listOf("J'arrive", "Je suis là", "5 min").forEach { q -> Btn(q, Color(0xFF2C2C2E), modifier = Modifier.weight(1f)) { Sync.message(b.id, q); Popup.dismiss() } }
                    }
                    Btn("Lu", Mint, MintInk, Modifier.fillMaxWidth()) { Sync.read(b.id); Popup.dismiss() }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- accueil (comme la maquette)

/** « Ma journée » : gros montant, courses, temps de conduite et km du jour (montant caché quand un client est à bord). */
@Composable
fun DayCard(modifier: Modifier) {
    val r by Sync.remote.collectAsStateWithLifecycle()
    val d by com.hmz.play.data.Drive.state.collectAsStateWithLifecycle()
    val priv = aboard()
    val rem = r
    Column(modifier.card().padding(horizontal = 18.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(if (priv) "CLIENT À BORD" else "MA JOURNÉE", color = if (priv) Mint else C.Sub, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            val h = d.movingSec / 3600; val m = (d.movingSec % 3600) / 60
            Text(listOfNotNull(rem?.let { "${it.dayCount} course${if (it.dayCount > 1) "s" else ""}" }, "$h h ${"%02d".format(m)}", "${"%.0f".format(d.km)} km").joinToString(" · "), color = C.Sub, fontSize = 14.sp)
        }
        Text(if (priv) "Chiffres masqués" else rem?.let { "${it.dayTotal.toInt()} €" } ?: "—", color = C.Text, fontSize = if (priv) 24.sp else 40.sp, fontWeight = FontWeight.ExtraBold)
    }
}

/** Réservation à accepter, ou prochaine course avec le bon bouton (Je pars → Je suis arrivé → Course terminée). */
@Composable
fun ProCard(modifier: Modifier, onSettings: () -> Unit) {
    val ctx = LocalContext.current
    val r by Sync.remote.collectAsStateWithLifecycle()
    val priv = aboard()
    val rem = r
    val p = rem?.pending?.firstOrNull()
    Column(
        modifier.card().then(if (p != null) Modifier.border(2.dp, Mint, RoundedCornerShape(24.dp)) else Modifier).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (!Sync.configured(ctx) || rem == null) {
            Row(Modifier.fillMaxWidth().tap(0.98f, onSettings), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Réservations directes", color = C.Text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                    Text("Relie ton téléphone une seule fois", color = C.Sub, fontSize = 15.sp)
                }
                PillButton("Relier", C.Blue, onSettings)
            }
            return@Column
        }
        val n = rem.next
        when {
            p != null -> {
                Text(if (p.offer) "OFFRE · ${p.partner.uppercase()}" else "NOUVELLE RÉSERVATION" + (if (p.partner.isNotBlank()) " · ${p.partner.uppercase()}" else ""), color = Mint, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                Text("${p.time} · ${p.name}" + (if (p.room.isNotBlank()) " (ch. ${p.room})" else "") + (if (!priv) p.price?.let { " · $it €" } ?: "" else ""), color = C.Text, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${p.from} → ${p.to}", color = C.Sub, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!priv) rem.hourly(p, p.price)?.let { (h, v) -> Text("$v · ≈ $h €/h net" + (p.min?.let { " · $it min" } ?: ""), color = when (v) { "Rentable" -> C.Green; "Moyen" -> C.Orange; else -> C.Red }, fontSize = 15.sp, fontWeight = FontWeight.Bold) }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 4.dp)) {
                    Btn(if (p.offer) "Je prends" else "Accepter", Mint, MintInk, Modifier.weight(1f)) { if (p.offer) Sync.offer(p.id, true) else Sync.accept(p.id) }
                    Btn(if (p.offer) "Je passe" else "Refuser", Color(0xFF2C2C2E), modifier = Modifier.weight(1f)) { if (p.offer) Sync.offer(p.id, false) else Sync.refuse(p.id) }
                }
            }
            n != null -> {
                Text("PROCHAINE COURSE · ${dm(n)}", color = C.Sub, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text("${n.time} · ${n.name}" + (if (!priv) n.price?.let { " · $it €" } ?: "" else ""), color = C.Text, fontSize = 19.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${n.from} → ${n.to}", color = C.Sub, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                when (n.status) {
                    "accepted" -> Btn("Je pars", Mint, MintInk, Modifier.fillMaxWidth()) { Sync.enroute(n.id); com.hmz.play.data.Split.navigateTo(ctx, n.from) }
                    "enroute" -> Btn("Je suis arrivé", Mint, MintInk, Modifier.fillMaxWidth()) { Sync.arrived(n.id); com.hmz.play.data.Split.navigateTo(ctx, n.to) }
                    else -> Btn("Course terminée", Mint, MintInk, Modifier.fillMaxWidth()) { Sync.done(n.id); Popup.aboardManual.value = false }
                }
            }
            else -> {
                Text("RÉSERVATIONS", color = C.Sub, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text("Aucune réservation à venir", color = C.Text, fontSize = 17.sp)
            }
        }
    }
}

@Composable
fun AboardButton(modifier: Modifier) {
    val priv = aboard()
    Box(
        modifier.clip(RoundedCornerShape(18.dp)).background(if (priv) Mint else C.Panel).tap(0.97f) { Popup.aboardManual.value = !priv }.padding(vertical = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(if (priv) "Fin de course · afficher mes chiffres" else "Client à bord · masquer mes chiffres", color = if (priv) MintInk else C.Text, fontSize = 17.sp, fontWeight = FontWeight.Bold) }
}

// ---------------------------------------------------------------- réglages : liaison et sons

fun qr(text: String, size: Int = 400): Bitmap {
    val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, mapOf(EncodeHintType.MARGIN to 1))
    val px = IntArray(size * size) { i -> if (m.get(i % size, i / size)) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }
    return Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888)
}

@Composable
fun PairSettings() {
    val ctx = LocalContext.current
    val st by Sync.pair.collectAsStateWithLifecycle()
    val status by Sync.status.collectAsStateWithLifecycle()
    var linked by remember { mutableStateOf(Sync.configured(ctx)) }
    LaunchedEffect(st.done) { if (st.done) { linked = true; Sync.refreshNow() } }
    Column(Modifier.fillMaxWidth().card().padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Mon compte chauffeur (réservations, hôtels, compta)", color = C.Text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        if (linked && st.code.isEmpty()) {
            Text("● Relié à ton téléphone", color = C.Green, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            if (status.isNotBlank()) Text(status, color = C.Sub, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { PillButton("Relier un autre téléphone", C.Panel2) { Sync.startPair(ctx); linked = false } }
        } else if (st.code.isEmpty()) {
            Text("Une seule fois : ensuite l'écran reste relié, même voiture éteinte.", color = C.Sub, fontSize = 15.sp)
            if (st.msg.isNotBlank()) Text(st.msg, color = C.Orange, fontSize = 15.sp)
            Row { PillButton(if (st.busy) "Un instant…" else "Relier mon téléphone", C.Blue) { if (!st.busy) Sync.startPair(ctx) } }
        } else {
            val bmp = remember(st.url) { qr(st.url) }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                Image(bmp.asImageBitmap(), "QR code de liaison", Modifier.size(180.dp).clip(RoundedCornerShape(14.dp)))
                Column {
                    Text("Scanne avec ton téléphone,", color = C.Text, fontSize = 17.sp)
                    Text("ou entre ce code dans l'appli (Profil → Relier ma voiture) :", color = C.Sub, fontSize = 15.sp)
                    Text(st.code.chunked(3).joinToString(" "), color = C.Text, fontSize = 44.sp, fontWeight = FontWeight.Bold)
                    Text("Valable 15 min", color = C.Sub, fontSize = 13.sp)
                    Spacer(Modifier.height(6.dp))
                    PillButton("Annuler", C.Panel2) { Sync.cancelPair(); linked = Sync.configured(ctx) }
                }
            }
        }
    }
}

@Composable
fun SoundSettings() {
    val ctx = LocalContext.current
    val system = remember { Sounds.systemSounds(ctx) }
    var refresh by remember { mutableIntStateOf(0) }
    var open by remember { mutableStateOf<Sounds.Kind?>(null) }
    Column(Modifier.fillMaxWidth().card().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Sons des notifications", color = C.Text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        Sounds.Kind.entries.forEach { k ->
            key(refresh) {
                val choice = Sounds.choice(ctx, k)
                Column {
                    Row(Modifier.fillMaxWidth().tap(0.99f) { open = if (open == k) null else k }, verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(k.label, color = C.Text, fontSize = 16.sp)
                            Text(Sounds.label(ctx, choice) + if (choice != "off") " · volume ${Sounds.volume(ctx, k)} %" + (if (Sounds.repeat(ctx, k) > 1) " · ×${Sounds.repeat(ctx, k)}" else "") else "", color = C.Sub, fontSize = 14.sp)
                        }
                        PillButton("Écouter", C.Panel2) { Sounds.play(ctx, k) }
                    }
                    if (open == k) {
                        Spacer(Modifier.height(8.dp))
                        val all = Sounds.BUILT_IN + system + Sounds.OFF
                        all.chunked(4).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 8.dp)) {
                                row.forEach { c ->
                                    val on = c.id == choice
                                    Box(
                                        Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(if (on) C.Blue else C.Panel2)
                                            .tap(0.96f) { Sounds.setChoice(ctx, k, c.id); Sounds.play(ctx, c.id, Sounds.volume(ctx, k)); refresh++ }.padding(vertical = 10.dp, horizontal = 8.dp),
                                        contentAlignment = Alignment.Center,
                                    ) { Text(c.label, color = Color.White, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                                }
                                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                        var vol by remember { mutableStateOf(Sounds.volume(ctx, k).toFloat()) }
                        Text("Volume", color = C.Sub, fontSize = 14.sp)
                        Slider(vol, { vol = it }, valueRange = 10f..100f, onValueChangeFinished = { Sounds.setVolume(ctx, k, vol.toInt()); Sounds.play(ctx, k); refresh++ },
                            colors = SliderDefaults.colors(thumbColor = C.Blue, activeTrackColor = C.Blue))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("Répéter", color = C.Sub, fontSize = 14.sp, modifier = Modifier.width(80.dp))
                            (1..3).forEach { t ->
                                val on = Sounds.repeat(ctx, k) == t
                                Box(Modifier.clip(RoundedCornerShape(12.dp)).background(if (on) C.Blue else C.Panel2).tap(0.96f) { Sounds.setRepeat(ctx, k, t); refresh++ }.padding(horizontal = 18.dp, vertical = 8.dp)) {
                                    Text(if (t == 1) "1 fois" else "$t fois", color = Color.White, fontSize = 14.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun key(k: Int, content: @Composable () -> Unit) = androidx.compose.runtime.key(k) { content() }
