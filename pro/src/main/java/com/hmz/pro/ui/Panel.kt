package com.hmz.pro.ui

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hmz.pro.ClientActivity
import com.hmz.pro.data.Day
import com.hmz.pro.data.LiveAlerts
import com.hmz.pro.data.LiveInfo
import com.hmz.pro.data.LiveItem
import com.hmz.pro.data.Nav
import com.hmz.pro.data.Panel
import com.hmz.pro.data.ProPrefs
import com.hmz.pro.data.Reports
import com.hmz.pro.data.Sync
import kotlinx.coroutines.delay
import java.time.Duration
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

object C {
    val bg = Color(0xFF07090B)
    val glass = Color(0xEB07090B)
    val card = Color(0xFF13181E)
    val chip = Color(0xFF252B33)
    val accent = Color(0xFF2EE6A8)
    val onAccent = Color(0xFF06140F)
    val text = Color(0xFFF4F6F8)
    val muted = Color(0xFFB4BDC8)
    val orange = Color(0xFFFF9F0A)
}

private val HM = DateTimeFormatter.ofPattern("HH:mm")

@Composable
fun Pill(label: String, bg: Color = C.chip, fg: Color = C.text, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.clip(RoundedCornerShape(14.dp)).background(bg).clickable(onClick = onClick)
            .height(48.dp).padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = fg, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
}

@Composable
fun CardBox(border: Color? = null, content: @Composable () -> Unit) {
    var m = Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(C.card)
    if (border != null) m = m.border(2.dp, border, RoundedCornerShape(18.dp))
    Column(m.padding(14.dp)) { content() }
}

@Composable
fun Label(text: String, color: Color = C.muted) =
    Text(text.uppercase(), color = color, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)

fun euros(cents: Int) = if (cents % 100 == 0) "${cents / 100} €" else "%.2f €".format(cents / 100.0).replace('.', ',')

fun duration(ms: Long): String { val m = ms / 60_000; return if (m < 60) "$m min" else "${m / 60} h %02d".format(m % 60) }

/** The panel the driver sees on top of Waze / Google Maps. */
@Composable
fun DriverPanel() {
    val ctx = LocalContext.current
    val expanded by Panel.expanded.collectAsState()
    val day by Day.state.collectAsState()
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(30_000); now = System.currentTimeMillis() } }

    if (!expanded) {
        Column(
            Modifier.padding(end = 8.dp).clip(RoundedCornerShape(18.dp)).background(C.glass)
                .clickable { Panel.expanded.value = true }.padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(C.accent), contentAlignment = Alignment.Center) {
                Text("HMZ", color = C.onAccent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(6.dp))
            Text(euros(day.totalCents), color = C.text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text("‹", color = C.muted, fontSize = 22.sp)
        }
        return
    }

    var adding by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }
    val goal = ProPrefs.goal(ctx)

    Column(
        Modifier.width(360.dp).fillMaxHeight().padding(8.dp).clip(RoundedCornerShape(24.dp)).background(C.glass)
            .padding(12.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(C.accent), contentAlignment = Alignment.Center) {
                Text("HMZ", color = C.onAccent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.width(10.dp))
            Text(
                (if (day.paused) "En pause · " else "En ligne · ") + LocalDateTime.now().format(HM),
                color = C.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f),
            )
            Pill("›", onClick = { Panel.expanded.value = false })
        }

        // Ma journée
        CardBox {
            Row { Label("Ma journée"); Spacer(Modifier.weight(1f)); Text("${day.rides.size} courses · ${duration(day.online(now))}", color = C.muted, fontSize = 13.sp) }
            Row(verticalAlignment = Alignment.Bottom) {
                Text(euros(day.totalCents), color = C.text, fontSize = 40.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.width(8.dp))
                Text("/ $goal €", color = C.muted, fontSize = 15.sp, modifier = Modifier.padding(bottom = 8.dp))
            }
            val ratio = (day.totalCents / (goal * 100f)).coerceIn(0f, 1f)
            Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(8.dp)).background(C.chip)) {
                Box(Modifier.fillMaxWidth(ratio).height(8.dp).background(C.accent))
            }
            Spacer(Modifier.height(10.dp))
            if (!adding) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Pill("+ Course", bg = C.text, fg = Color.Black, modifier = Modifier.weight(1f)) { adding = true }
                    if (day.rides.isNotEmpty()) Pill("Annuler", modifier = Modifier.weight(1f)) { Day.undoRide() }
                }
            } else {
                Text("Montant de la course", color = C.muted, fontSize = 13.sp)
                Spacer(Modifier.height(6.dp))
                listOf(listOf(10, 15, 20, 25), listOf(30, 40, 50, 70)).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 6.dp)) {
                        row.forEach { v -> Pill("$v €", modifier = Modifier.weight(1f)) { Day.addRide(v); adding = false } }
                    }
                }
                Pill("Fermer", modifier = Modifier.fillMaxWidth()) { adding = false }
            }
        }

        // Alertes de demande (trains, avions, événements)
        AlertCard(ctx)

        // Réservation directe (arrive du téléphone / de la page de réservation)
        BookingCard(ctx)

        if (reporting) {
            CardBox {
                Label("Signaler")
                Spacer(Modifier.height(6.dp))
                Reports.KINDS.chunked(2).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 6.dp)) {
                        row.forEach { k -> Pill(k, modifier = Modifier.weight(1f)) { Reports.send(ctx, k); reporting = false } }
                        if (row.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
                Pill("Fermer", modifier = Modifier.fillMaxWidth()) { reporting = false }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Pill("Signaler", bg = C.text, fg = Color.Black, modifier = Modifier.weight(1f)) { reporting = !reporting }
            Pill(if (day.paused) "Reprendre" else "Pause", modifier = Modifier.weight(1f)) { if (day.paused) Day.goOnline() else Day.pause() }
            Pill("Client", bg = C.accent, fg = C.onAccent, modifier = Modifier.weight(1f)) {
                ctx.startActivity(Intent(ctx, ClientActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
    }
}

@Composable
private fun AlertCard(ctx: Context) {
    val alert by LiveAlerts.current.collectAsState()
    val items by LiveInfo.items.collectAsState()
    val a = alert
    if (a != null) {
        CardBox(border = C.accent) {
            Label("Alerte demande", C.accent)
            Text(a.headline.lowercase().replaceFirstChar { it.uppercase() } + " · " + a.at.format(HM), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            Text("${a.place} · dans ${a.minutesBefore} min", color = C.muted, fontSize = 14.sp)
            a.lines.take(2).forEach { Text(it, color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (a.lat != null && a.lon != null) Pill("Y aller", bg = C.accent, fg = C.onAccent, modifier = Modifier.weight(1f)) {
                    Nav.navigate(ctx, a.lat, a.lon, a.place); LiveAlerts.dismiss()
                }
                Pill("OK", modifier = Modifier.weight(1f)) { LiveAlerts.dismiss() }
            }
        }
        return
    }
    val now = LocalDateTime.now()
    val next = items.filter { it.big && it.time.isAfter(now) && Duration.between(now, it.time).toHours() < 4 }
        .sortedBy { it.time }.take(2)
    CardBox {
        Label("Prochaines affluences")
        Spacer(Modifier.height(4.dp))
        if (next.isEmpty()) {
            Text("Rien de gros dans les 4 h.", color = C.text, fontSize = 15.sp)
            Text("Trains : ajoute ta clé SNCF dans les réglages.", color = C.muted, fontSize = 13.sp)
        }
        next.forEach { it2 ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 3.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(
                        (when (it2.kind) { LiveItem.Kind.TRAIN -> "Train"; LiveItem.Kind.FLIGHT -> "Avion"; LiveItem.Kind.EVENT -> "Événement" }) + " · " + it2.time.format(HM),
                        color = C.orange, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                    )
                    Text(it2.title, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(it2.place, color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                val la = it2.lat; val lo = it2.lon
                if (la != null && lo != null) Pill("Y aller") { Nav.navigate(ctx, la, lo, it2.place) }
            }
        }
    }
}

@Composable
private fun BookingCard(ctx: Context) {
    val remote by Sync.remote.collectAsState()
    val status by Sync.status.collectAsState()
    val r = remote
    if (!Sync.configured(ctx) || r == null) {
        CardBox {
            Label("Réservation directe")
            Spacer(Modifier.height(4.dp))
            Text("Tes clients réservent avec ton QR code, sans commission.", color = C.text, fontSize = 15.sp)
            Text(
                if (!Sync.configured(ctx)) "Relie la voiture à ton téléphone dans les réglages." else status.ifBlank { "Connexion au téléphone…" },
                color = C.muted, fontSize = 13.sp,
            )
        }
        return
    }
    val p = r.pending.firstOrNull()
    if (p != null) {
        CardBox(border = C.accent) {
            Label(if (r.pending.size > 1) "${r.pending.size} demandes à accepter" else "Nouvelle demande", C.accent)
            Text("${p.date.drop(5).split('-').reversed().joinToString("/")} · ${p.time} · ${p.name}", color = C.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text("${p.from} → ${p.to}", color = C.muted, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (p.note.isNotBlank()) Text("« ${p.note} »", color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill("Accepter", bg = C.accent, fg = C.onAccent, modifier = Modifier.weight(1f)) { Sync.accept(p.id) }
                Pill("Refuser", modifier = Modifier.weight(1f)) { Sync.refuse(p.id) }
            }
        }
        return
    }
    CardBox {
        Row { Label("Prochaine réservation"); Spacer(Modifier.weight(1f)); Text("● $status", color = C.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
        val n = r.next
        if (n == null) Text("Aucune pour l'instant.", color = C.text, fontSize = 15.sp)
        else {
            Text("${n.date.drop(5).split('-').reversed().joinToString("/")} · ${n.time} · ${n.name}" + (n.price?.let { " · $it €" } ?: ""), color = C.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text("${n.from} → ${n.to}", color = C.muted, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}
