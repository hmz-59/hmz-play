package com.hmz.play.data

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import com.hmz.play.R

/**
 * Sons des notifications sur l'écran, au choix du chauffeur pour chaque type : un des sons HMZ
 * (vrais carillons, pas des bips), un son de la tablette, ou rien. Volume réglable, et répétition
 * possible pour les nouvelles réservations (pour ne pas en rater une en roulant).
 */
object Sounds {
    enum class Kind(val key: String, val label: String, val default: String, val defaultRepeat: Int) {
        BOOKING("booking", "Nouvelle réservation", "raw:hmz_carillon", 2),
        OFFER("offer", "Offre d'un hôtel", "raw:hmz_taxi", 2),
        MESSAGE("message", "Message d'un client", "raw:hmz_douce", 1),
        ALERT("alert", "Alerte demande (trains, avions, événements)", "raw:hmz_cloche", 1),
        REMINDER("reminder", "Rappel de course", "raw:hmz_alerte", 1),
    }

    data class Choice(val id: String, val label: String)

    val BUILT_IN = listOf(
        Choice("raw:hmz_carillon", "Carillon"), Choice("raw:hmz_cloche", "Cloche"), Choice("raw:hmz_douce", "Douce"),
        Choice("raw:hmz_alerte", "Alerte"), Choice("raw:hmz_taxi", "Montée"),
    )
    val OFF = Choice("off", "Aucun son")

    private fun p(ctx: Context) = ctx.getSharedPreferences("sounds", Context.MODE_PRIVATE)
    fun choice(ctx: Context, k: Kind) = p(ctx).getString("s_${k.key}", k.default)!!
    fun setChoice(ctx: Context, k: Kind, id: String) = p(ctx).edit().putString("s_${k.key}", id).apply()
    fun volume(ctx: Context, k: Kind) = p(ctx).getInt("v_${k.key}", 85)
    fun setVolume(ctx: Context, k: Kind, v: Int) = p(ctx).edit().putInt("v_${k.key}", v.coerceIn(10, 100)).apply()
    fun repeat(ctx: Context, k: Kind) = p(ctx).getInt("r_${k.key}", k.defaultRepeat)
    fun setRepeat(ctx: Context, k: Kind, v: Int) = p(ctx).edit().putInt("r_${k.key}", v.coerceIn(1, 3)).apply()

    /** Sons de notification installés sur la tablette (pour ceux qui préfèrent leur son habituel). */
    fun systemSounds(ctx: Context): List<Choice> = runCatching {
        val rm = RingtoneManager(ctx).apply { setType(RingtoneManager.TYPE_NOTIFICATION) }
        val c = rm.cursor
        val out = mutableListOf<Choice>()
        while (c.moveToNext() && out.size < 40) {
            out += Choice("uri:" + rm.getRingtoneUri(c.position), c.getString(RingtoneManager.TITLE_COLUMN_INDEX))
        }
        out
    }.getOrDefault(emptyList())

    fun label(ctx: Context, id: String): String =
        (BUILT_IN + OFF).firstOrNull { it.id == id }?.label
            ?: runCatching { RingtoneManager.getRingtone(ctx, Uri.parse(id.removePrefix("uri:"))).getTitle(ctx) }.getOrNull()
            ?: "Son de la tablette"

    private var player: MediaPlayer? = null

    fun play(ctx: Context, k: Kind) = play(ctx, choice(ctx, k), volume(ctx, k), repeat(ctx, k))

    fun play(ctx: Context, id: String, volume: Int, times: Int = 1) {
        if (id == "off") return
        val app = ctx.applicationContext
        val uri = when {
            id.startsWith("raw:") -> {
                val res = app.resources.getIdentifier(id.removePrefix("raw:"), "raw", app.packageName).takeIf { it != 0 } ?: R.raw.hmz_carillon
                Uri.parse("android.resource://${app.packageName}/$res")
            }
            id.startsWith("uri:") -> Uri.parse(id.removePrefix("uri:"))
            else -> return
        }
        runCatching {
            player?.release()
            var left = times
            val mp = MediaPlayer()
            // sur l'écran de la voiture, le canal « média » est celui qui sort dans les haut-parleurs
            mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            mp.setDataSource(app, uri)
            val v = volume / 100f
            mp.setVolume(v, v)
            mp.setOnCompletionListener { if (--left > 0) { it.seekTo(0); it.start() } else { it.release(); if (player === it) player = null } }
            mp.prepare()
            mp.start()
            player = mp
        }
    }
}
