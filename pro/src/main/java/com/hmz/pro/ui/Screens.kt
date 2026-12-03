package com.hmz.pro.ui

import android.graphics.Bitmap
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
import com.hmz.pro.data.Gps
import com.hmz.pro.data.LiveInfo
import com.hmz.pro.data.Nav
import com.hmz.pro.data.ProPrefs
import com.hmz.pro.data.Sync
import java.time.LocalTime
import java.time.format.DateTimeFormatter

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
    val hello = if (hour in 5..17) "Bonjour" else "Bonsoir"

    Row(Modifier.fillMaxSize().background(C.bg).padding(36.dp), horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.weight(1f).fillMaxHeight()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).clip(RoundedCornerShape(10.dp)).background(C.accent))
                Spacer(Modifier.width(10.dp))
                Text("Votre chauffeur : $name" + (if (car.isNotBlank()) " · $car" else ""), color = C.muted, fontSize = 17.sp)
            }
            Spacer(Modifier.height(18.dp))
            Text("$hello, bienvenue à bord", color = C.text, fontSize = 52.sp, fontWeight = FontWeight.Bold, lineHeight = 56.sp)
            Spacer(Modifier.height(10.dp))
            Text("Installez-vous, on s'occupe du reste.", color = C.muted, fontSize = 20.sp)
            Spacer(Modifier.height(28.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                if (wifi.isNotBlank()) Box(Modifier.weight(1f)) {
                    CardBox {
                        Label("Wi-Fi offert")
                        Spacer(Modifier.height(8.dp))
                        Text(wifi, color = C.text, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                        val code = ProPrefs.wifiCode(ctx)
                        if (code.isNotBlank()) Text("Mot de passe : $code", color = C.muted, fontSize = 17.sp)
                    }
                }
                Box(Modifier.weight(1f)) {
                    CardBox {
                        Label("Pendant le trajet")
                        Spacer(Modifier.height(8.dp))
                        Text("Musique, température, arrêt : demandez simplement.", color = C.text, fontSize = 18.sp)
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
            Text("VOTRE PROCHAIN TRAJET", color = Color(0xFF3D4652), fontSize = 14.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Spacer(Modifier.height(10.dp))
            Text("Réservez-moi directement", color = C.bg, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 32.sp)
            Spacer(Modifier.height(20.dp))
            if (bmp != null) {
                Image(bmp.asImageBitmap(), contentDescription = "QR code de réservation", modifier = Modifier.size(210.dp))
                Spacer(Modifier.height(16.dp))
                Text("Scannez avec votre téléphone : réservation en ligne, sans appli.", color = Color(0xFF3D4652), fontSize = 16.sp, textAlign = TextAlign.Center)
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
    var pin by remember { mutableStateOf(Sync.pin(ctx)) }

    fun save() {
        ProPrefs.save(ctx, name, car, gps, goal.toIntOrNull() ?: 250, booking, wifiName, wifiCode)
        if (sncf != LiveInfo.sncfKey(ctx) || air != LiveInfo.airKey(ctx)) LiveInfo.setKeys(ctx, sncf, air)
        if (server != Sync.server(ctx) || pin != Sync.pin(ctx)) Sync.save(ctx, server, pin)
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
            Pill("Démarrer la journée", bg = C.accent, fg = C.onAccent, modifier = Modifier.fillMaxWidth().height(64.dp)) { save(); start() }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Pill("Mode client", modifier = Modifier.weight(1f)) { save(); client() }
                Pill("Arrêter", modifier = Modifier.weight(1f)) { stop() }
            }
        }
        Column(Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Label("Ton GPS")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Gps.entries.forEach { g ->
                    val on = gps == g.id
                    val ok = Nav.installed(ctx, g)
                    Pill(g.label + if (ok) "" else " (absent)", bg = if (on) C.accent else C.chip, fg = if (on) C.onAccent else C.text, modifier = Modifier.weight(1f)) { gps = g.id }
                }
            }
            Label("Liaison avec ton téléphone")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Field("Adresse du site HMZ (ex. hmz-pro.vercel.app)", server, Modifier.weight(2f), KeyboardType.Uri) { server = it }
                Field("Code PIN", pin, Modifier.weight(1f), KeyboardType.Number) { pin = it.filter(Char::isDigit).take(8) }
            }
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
            Spacer(Modifier.height(16.dp))
        }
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
