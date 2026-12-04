package com.hmz.pro.ui

import android.graphics.Bitmap
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import com.hmz.pro.data.Gps
import com.hmz.pro.data.LiveAlerts
import com.hmz.pro.data.Ui
import com.hmz.pro.data.LiveInfo
import com.hmz.pro.data.Nav
import com.hmz.pro.data.ProPrefs
import com.hmz.pro.data.Sync
import java.time.LocalTime
import java.time.format.DateTimeFormatter

@Composable
fun UpdateCard() {
    val ctx = LocalContext.current
    val st by com.hmz.pro.data.Updater.state.collectAsState()
    LaunchedEffect(Unit) { com.hmz.pro.data.Updater.check() }
    when (val s = st) {
        is com.hmz.pro.data.Updater.St.Available -> CardBox(border = C.accent) {
            Text("Nouvelle version disponible", color = C.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Pill("Installer la mise à jour", bg = C.accent, fg = C.onAccent, modifier = Modifier.fillMaxWidth()) { com.hmz.pro.data.Updater.install(ctx) }
        }
        is com.hmz.pro.data.Updater.St.Downloading -> CardBox { Text("Téléchargement… ${s.percent} %", color = C.text, fontSize = 15.sp) }
        is com.hmz.pro.data.Updater.St.Failed -> CardBox { Text(s.reason, color = C.orange, fontSize = 14.sp) }
        else -> return
    }
    Spacer(Modifier.height(12.dp))
}

/** One-time link with the driver's phone: a 6-digit code and a QR code, then the car stays linked. */
@Composable
fun PairCard(onLinked: () -> Unit) {
    val ctx = LocalContext.current
    val st by Sync.pair.collectAsState()
    val status by Sync.status.collectAsState()
    var linked by remember { mutableStateOf(Sync.configured(ctx)) }
    LaunchedEffect(st.done) { if (st.done) { linked = true; onLinked(); Sync.refreshNow() } }
    if (linked && st.code.isEmpty()) {
        CardBox {
            Text("● Relié à ton téléphone", color = C.accent, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            if (status.isNotBlank()) Text(status, color = C.muted, fontSize = 13.sp)
            Spacer(Modifier.height(6.dp))
            Pill("Relier un autre téléphone", modifier = Modifier.fillMaxWidth()) { Sync.startPair(ctx); linked = false }
        }
        return
    }
    CardBox(border = C.accent) {
        if (st.code.isEmpty()) {
            Text("Relier mon téléphone", color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text("Une seule fois. Ensuite la voiture reste reliée, même après l'avoir éteinte.", color = C.muted, fontSize = 14.sp)
            if (st.msg.isNotBlank()) Text(st.msg, color = C.orange, fontSize = 14.sp)
            Spacer(Modifier.height(8.dp))
            Pill(if (st.busy) "Un instant…" else "Afficher le code", bg = C.accent, fg = C.onAccent, modifier = Modifier.fillMaxWidth()) { if (!st.busy) Sync.startPair(ctx) }
        } else {
            Text("Scanne avec ton téléphone", color = C.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            val bmp = remember(st.url) { qr(st.url, 400) }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Image(bmp.asImageBitmap(), contentDescription = "QR code de liaison", modifier = Modifier.size(150.dp).clip(RoundedCornerShape(12.dp)))
                Column {
                    Text("ou entre ce code dans l'appli, Profil → Relier ma voiture", color = C.muted, fontSize = 13.sp)
                    Text(st.code.chunked(3).joinToString(" "), color = C.text, fontSize = 38.sp, fontWeight = FontWeight.Bold)
                    Text("Valable 15 min", color = C.muted, fontSize = 12.sp)
                }
            }
            Spacer(Modifier.height(6.dp))
            Pill("Annuler", modifier = Modifier.fillMaxWidth()) { Sync.cancelPair(); linked = Sync.configured(ctx) }
        }
    }
}

fun qr(text: String, size: Int = 512): Bitmap {
    val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, mapOf(EncodeHintType.MARGIN to 1))
    val px = IntArray(size * size) { i -> if (m.get(i % size, i / size)) 0xFF07090B.toInt() else 0xFFFFFFFF.toInt() }
    return Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888)
}

/** What the passenger sees: welcome, wifi, and the QR code to book the driver directly next time. */
@Composable
fun ClientScreen(onBack: () -> Unit) {
    val ctx = LocalContext.current
    val name = ProPrefs.name(ctx).ifBlank { "votre chauffeur" }
    val car = ProPrefs.car(ctx)
    val link = ProPrefs.booking(ctx).ifBlank { Sync.bookingLink(ctx) }
    val wifi = ProPrefs.wifiName(ctx)
    val bmp = remember(link) { if (link.isNotBlank()) qr(link) else null }
    val hour = LocalTime.now().hour
    var en by remember { mutableStateOf(false) }
    val remote by Sync.remote.collectAsState()
    val trip = remote?.next?.takeIf { it.status == "enroute" || it.status == "arrived" }
    val hello = if (en) (if (hour in 5..17) "Good morning" else "Good evening") else (if (hour in 5..17) "Bonjour" else "Bonsoir")

    Row(Modifier.fillMaxSize().background(C.bg).padding(36.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.weight(1f).fillMaxHeight()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).clip(RoundedCornerShape(10.dp)).background(C.accent))
                Spacer(Modifier.width(10.dp))
                Text((if (en) "Your driver: " else "Votre chauffeur : ") + name + (if (car.isNotBlank()) " · $car" else ""), color = C.muted, fontSize = 17.sp, modifier = Modifier.weight(1f))
                Pill("FR", bg = if (!en) C.accent else C.chip, fg = if (!en) C.onAccent else C.text) { en = false }
                Spacer(Modifier.width(6.dp))
                Pill("EN", bg = if (en) C.accent else C.chip, fg = if (en) C.onAccent else C.text) { en = true }
            }
            Spacer(Modifier.height(18.dp))
            Text(if (en) "$hello, welcome on board" else "$hello, bienvenue à bord", color = C.text, fontSize = 52.sp, fontWeight = FontWeight.Bold, lineHeight = 56.sp)
            Spacer(Modifier.height(10.dp))
            Text(if (en) "Sit back and relax, we take care of the rest." else "Installez-vous, on s'occupe du reste.", color = C.muted, fontSize = 20.sp)
            if (trip != null) {
                Spacer(Modifier.height(18.dp))
                CardBox(border = C.accent) {
                    Label(if (en) "Your trip" else "Votre trajet")
                    Text((if (en) "Destination: " else "Destination : ") + trip.to, color = C.text, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(28.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                if (wifi.isNotBlank()) Box(Modifier.weight(1f)) {
                    CardBox {
                        Label(if (en) "Free Wi-Fi" else "Wi-Fi offert")
                        Spacer(Modifier.height(8.dp))
                        Text(wifi, color = C.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                        val code = ProPrefs.wifiCode(ctx)
                        if (code.isNotBlank()) Text((if (en) "Password: " else "Mot de passe : ") + code, color = C.muted, fontSize = 17.sp)
                    }
                }
                Box(Modifier.weight(1f)) {
                    CardBox {
                        Label(if (en) "During the ride" else "Pendant le trajet")
                        Spacer(Modifier.height(8.dp))
                        Text(if (en) "Music, temperature, a stop: just ask." else "Musique, température, arrêt : demandez simplement.", color = C.text, fontSize = 18.sp)
                    }
                }
            }
            Spacer(Modifier.weight(1f))
            Text("Retour chauffeur", color = C.muted, fontSize = 15.sp, modifier = Modifier.clickable { onBack() }.padding(8.dp))
        }
        Column(
            Modifier.width(340.dp).fillMaxHeight().clip(RoundedCornerShape(28.dp)).background(C.text).padding(28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(if (en) "YOUR NEXT RIDE" else "VOTRE PROCHAIN TRAJET", color = Color(0xFF3D4652), fontSize = 14.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Spacer(Modifier.height(10.dp))
            Text(if (en) "Book me directly" else "Réservez-moi directement", color = C.bg, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 32.sp)
            Spacer(Modifier.height(20.dp))
            if (bmp != null) {
                Image(bmp.asImageBitmap(), contentDescription = "QR code de réservation", modifier = Modifier.size(210.dp))
                Spacer(Modifier.height(16.dp))
                Text(if (en) "Scan with your phone: book online, no app needed." else "Scannez avec votre téléphone : réservation en ligne, sans appli.", color = Color(0xFF3D4652), fontSize = 16.sp, textAlign = TextAlign.Center)
            } else {
                Text("Le chauffeur n'a pas encore ajouté son lien de réservation.", color = Color(0xFF3D4652), fontSize = 16.sp, textAlign = TextAlign.Center)
            }
        }
    }
}

/** First screen: the driver's settings and the button that starts the day. */
@Composable
fun SetupScreen(canOverlay: Boolean, askOverlay: () -> Unit, start: () -> Unit, stop: () -> Unit, client: () -> Unit) {
    val ctx = LocalContext.current
    var name by remember { mutableStateOf(ProPrefs.name(ctx)) }
    var car by remember { mutableStateOf(ProPrefs.car(ctx)) }
    var gps by remember { mutableStateOf(ProPrefs.gps(ctx)) }
    var goal by remember { mutableStateOf(ProPrefs.goal(ctx).toString()) }
    var booking by remember { mutableStateOf(ProPrefs.booking(ctx)) }
    var wifiName by remember { mutableStateOf(ProPrefs.wifiName(ctx)) }
    var wifiCode by remember { mutableStateOf(ProPrefs.wifiCode(ctx)) }
    var sncf by remember { mutableStateOf(LiveInfo.sncfKey(ctx)) }
    var air by remember { mutableStateOf(LiveInfo.airKey(ctx)) }
    var server by remember { mutableStateOf(Sync.server(ctx)) }
    var key by remember { mutableStateOf(Sync.key(ctx)) }
    var ui by remember { mutableStateOf(Ui.state.value) }
    var offs by remember { mutableStateOf(LiveAlerts.offsets(ctx)) }
    var showS by remember { mutableStateOf(LiveAlerts.showSeconds(ctx)) }
    var minTrains by remember { mutableStateOf(LiveAlerts.minTrains(ctx)) }
    var alertSound by remember { mutableStateOf(LiveAlerts.sound(ctx)) }
    var alertsOn by remember { mutableStateOf(LiveAlerts.enabled(ctx)) }
    var types by remember { mutableStateOf(LiveAlerts.TYPES.associate { it.first to LiveAlerts.typeOn(ctx, it.first) }) }

    fun save() {
        ProPrefs.save(ctx, name, car, gps, goal.toIntOrNull() ?: 250, booking, wifiName, wifiCode)
        if (sncf != LiveInfo.sncfKey(ctx) || air != LiveInfo.airKey(ctx)) LiveInfo.setKeys(ctx, sncf, air)
        if (server != Sync.server(ctx) || key != Sync.key(ctx)) Sync.save(ctx, server, key)
        Ui.set(ctx, ui)
        LiveAlerts.setEnabled(ctx, alertsOn); LiveAlerts.setOffsets(ctx, offs); LiveAlerts.setShowSeconds(ctx, showS)
        LiveAlerts.setMinTrains(ctx, minTrains); LiveAlerts.setSound(ctx, alertSound)
        types.forEach { (t, v) -> LiveAlerts.setType(ctx, t, v) }
    }

    Row(Modifier.fillMaxSize().background(C.bg).padding(28.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.width(360.dp).fillMaxHeight()) {
            Box(Modifier.size(56.dp).clip(RoundedCornerShape(16.dp)).background(C.accent), contentAlignment = Alignment.Center) {
                Text("HMZ", color = C.onAccent, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(16.dp))
            Text("HMZ Pro", color = C.text, fontSize = 40.sp, fontWeight = FontWeight.Bold)
            Text("Garde ton GPS préféré, on ajoute tout le reste.", color = C.muted, fontSize = 17.sp)
            Spacer(Modifier.height(24.dp))
            if (!canOverlay) {
                CardBox(border = C.orange) {
                    Text("Une autorisation à donner une seule fois", color = C.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Text("Pour afficher HMZ par-dessus ton GPS.", color = C.muted, fontSize = 14.sp)
                    Spacer(Modifier.height(8.dp))
                    Pill("Autoriser", bg = C.orange, fg = Color.Black, modifier = Modifier.fillMaxWidth()) { askOverlay() }
                }
                Spacer(Modifier.height(12.dp))
            }
            UpdateCard()
            PairCard(onLinked = { key = Sync.key(ctx); server = Sync.server(ctx) })
            Spacer(Modifier.height(12.dp))
            Pill("Démarrer la journée", bg = C.accent, fg = C.onAccent, modifier = Modifier.fillMaxWidth().height(64.dp)) { save(); start() }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Pill("Mode client", modifier = Modifier.weight(1f)) { save(); client() }
                Pill("Arrêter", modifier = Modifier.weight(1f)) { stop() }
            }
        }
        Column(Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            var auto by remember { mutableStateOf(ctx.getSharedPreferences("pro", android.content.Context.MODE_PRIVATE).getBoolean("autostart", true)) }
            Toggle("Au démarrage de la voiture : ouvrir mon GPS avec le panneau", auto) { auto = it; ctx.getSharedPreferences("pro", android.content.Context.MODE_PRIVATE).edit().putBoolean("autostart", it).apply() }
            Text("Version ${com.hmz.pro.data.Updater.current}", color = C.muted, fontSize = 12.sp)
            Label("Ton GPS")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Gps.entries.forEach { g ->
                    val on = gps == g.id
                    val ok = Nav.installed(ctx, g)
                    Pill(g.label + if (ok) "" else " (absent)", bg = if (on) C.accent else C.chip, fg = if (on) C.onAccent else C.text, modifier = Modifier.weight(1f)) { gps = g.id }
                }
            }
            if (gps == Gps.OTHER.id) {
                val apps = remember { Nav.navApps(ctx) }
                var other by remember { mutableStateOf(Nav.otherPkg(ctx)) }
                if (apps.isEmpty()) Text("Aucune autre appli GPS trouvée sur cet écran.", color = C.muted, fontSize = 14.sp)
                apps.chunked(3).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { (label, pkg) -> Pill(label, bg = if (other == pkg) C.accent else C.chip, fg = if (other == pkg) C.onAccent else C.text, modifier = Modifier.weight(1f)) { other = pkg; Nav.setOtherPkg(ctx, pkg) } }
                        repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
            Label("Liaison manuelle (si besoin)")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Adresse du site HMZ (ex. hmz-pro.vercel.app)", server, Modifier.weight(2f), KeyboardType.Uri) { server = it }
                Field("Code de liaison", key, Modifier.weight(1f), KeyboardType.Ascii) { key = it.uppercase().filter(Char::isLetterOrDigit).take(12) }
            }
            Text("Le code est dans l'appli chauffeur, onglet Profil. Tes réservations, bons de commande et clients arrivent alors ici.", color = C.muted, fontSize = 14.sp)
            Label("Toi")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Prénom", name, Modifier.weight(1f)) { name = it }
                Field("Voiture (ex. Toyota Prius)", car, Modifier.weight(1f)) { car = it }
            }
            Field("Objectif du jour (€)", goal, Modifier.fillMaxWidth(), KeyboardType.Number) { goal = it.filter(Char::isDigit).take(4) }
            Label("Mode client")
            Field("Lien de réservation (vide = celui du site HMZ)", booking, Modifier.fillMaxWidth(), KeyboardType.Uri) { booking = it }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Wi-Fi : nom", wifiName, Modifier.weight(1f)) { wifiName = it }
                Field("Wi-Fi : mot de passe", wifiCode, Modifier.weight(1f)) { wifiCode = it }
            }
            Label("Alertes de demande")
            Text("Les événements marchent sans rien faire. Pour les trains, une clé SNCF gratuite (numerique.sncf.com) ; pour les avions, une clé AirLabs gratuite.", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Clé SNCF", sncf, Modifier.weight(1f)) { sncf = it }
                Field("Clé AirLabs", air, Modifier.weight(1f)) { air = it }
            }
            Toggle("Alertes de demande activées", alertsOn) { alertsOn = it }
            Text("Quelles alertes", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveAlerts.TYPES.forEach { (t, label) ->
                    val on = types[t] == true
                    Chip(label, on, Modifier.weight(1f)) { types = types + (t to !on) }
                }
            }
            Text("Me prévenir avant (plusieurs choix possibles)", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveAlerts.ALL_OFFSETS.forEach { o ->
                    val on = o in offs
                    Chip("$o min", on, Modifier.weight(1f)) { offs = if (on && offs.size > 1) offs - o else offs + o }
                }
            }
            Text("L'alerte reste affichée", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LiveAlerts.SHOW_CHOICES.forEach { v -> Chip(if (v == 0) "Jusqu'à OK" else "$v s", showS == v, Modifier.weight(1f)) { showS = v } }
            }
            Text("Trains : seulement s'il en arrive au moins", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(1, 2, 3).forEach { v -> Chip(if (v == 1) "1 train" else "$v trains", minTrains == v, Modifier.weight(1f)) { minTrains = v } }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { Toggle("Son des alertes", alertSound) { alertSound = it } }
                Box(Modifier.weight(1f)) { Toggle("Son des réservations", ui.bookingSound) { ui = ui.copy(bookingSound = it) } }
            }
            Pill("Tester une alerte", modifier = Modifier.fillMaxWidth()) { save(); LiveAlerts.demo() }
            Label("Affichage du panneau")
            Text("Taille du texte", color = C.muted, fontSize = 14.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(1f to "Normal", 1.15f to "Grand", 1.3f to "Très grand").forEach { (v, l) -> Chip(l, ui.textScale == v, Modifier.weight(1f)) { ui = ui.copy(textScale = v) } }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Panneau à droite", !ui.left, Modifier.weight(1f)) { ui = ui.copy(left = false) }
                Chip("Panneau à gauche", ui.left, Modifier.weight(1f)) { ui = ui.copy(left = true) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Chip("Compact", !ui.wide, Modifier.weight(1f)) { ui = ui.copy(wide = false) }
                Chip("Large", ui.wide, Modifier.weight(1f)) { ui = ui.copy(wide = true) }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun Chip(label: String, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) =
    Pill(label, bg = if (on) C.accent else C.chip, fg = if (on) C.onAccent else C.text, modifier = modifier, onClick = onClick)

@Composable
private fun Toggle(label: String, on: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(C.card).clickable { onChange(!on) }.padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = C.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
        Switch(checked = on, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedThumbColor = C.onAccent, checkedTrackColor = C.accent, uncheckedThumbColor = C.muted, uncheckedTrackColor = C.chip))
    }
}

@Composable
private fun Field(label: String, value: String, modifier: Modifier, type: KeyboardType = KeyboardType.Text, onChange: (String) -> Unit) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, singleLine = true, modifier = modifier,
        keyboardOptions = KeyboardOptions(keyboardType = type),
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = C.text, unfocusedTextColor = C.text, focusedBorderColor = C.accent, unfocusedBorderColor = C.chip,
            focusedLabelColor = C.accent, unfocusedLabelColor = C.muted, cursorColor = C.accent,
        ),
    )
}
