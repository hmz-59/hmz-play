package com.hmz.pro.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.time.LocalDate

/**
 * Counts the kilometres driven and the driving time of the day with the car's GPS, while the
 * panel is on. Saved per day and sent to the phone app (Sync), where the weekly and monthly
 * recaps are built.
 */
object Odometer {
    data class Today(val day: String, val km: Double, val minutes: Int)

    private val _today = MutableStateFlow(Today(LocalDate.now().toString(), 0.0, 0))
    val today: StateFlow<Today> = _today.asStateFlow()

    private var lm: LocationManager? = null
    private var last: Location? = null
    private var ctx: Context? = null
    private var meters = 0.0
    private var seconds = 0L

    private fun p(c: Context) = c.getSharedPreferences("odo", Context.MODE_PRIVATE)

    fun allowed(c: Context) = c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun load(c: Context) {
        val day = LocalDate.now().toString()
        val sp = p(c)
        if (sp.getString("day", "") != day) {
            meters = 0.0; seconds = 0
            sp.edit().putString("day", day).putFloat("m", 0f).putLong("s", 0).apply()
        } else {
            meters = sp.getFloat("m", 0f).toDouble(); seconds = sp.getLong("s", 0)
        }
        _today.value = Today(day, meters / 1000, (seconds / 60).toInt())
    }

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) = onLocation(location)
        // obligatoires sur Android 9 et avant (sinon plantage quand le GPS s'allume ou s'éteint)
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
        @Deprecated("Android < 10")
        override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit
    }

    private fun onLocation(loc: Location) {
        val c = ctx ?: return
        if (p(c).getString("day", "") != LocalDate.now().toString()) { load(c); last = null }
        if (loc.hasAccuracy() && loc.accuracy > 40f) return
        val prev = last
        last = loc
        if (prev == null) return
        val dt = (loc.time - prev.time) / 1000
        if (dt <= 0 || dt > 120) return               // GPS lost for a while: don't invent a straight line
        val d = prev.distanceTo(loc).toDouble()
        val speed = d / dt                              // m/s
        if (speed < 1.5 || speed > 70) return           // stopped / jitter, or an impossible jump
        meters += d; seconds += dt
        p(c).edit().putFloat("m", meters.toFloat()).putLong("s", seconds).apply()
        _today.value = Today(LocalDate.now().toString(), meters / 1000, (seconds / 60).toInt())
    }

    @SuppressLint("MissingPermission")
    fun start(c: Context) {
        ctx = c.applicationContext
        load(c)
        if (!allowed(c) || lm != null) return
        val m = c.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        runCatching {
            m.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3000L, 10f, listener, Looper.getMainLooper())
            lm = m
        }
    }

    fun stop() {
        runCatching { lm?.removeUpdates(listener) }
        lm = null; last = null
    }
}
