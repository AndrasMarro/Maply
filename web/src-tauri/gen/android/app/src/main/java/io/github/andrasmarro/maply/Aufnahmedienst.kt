package io.github.andrasmarro.maply

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.io.File
import java.util.Locale

/**
 * Schreibt GPS-Punkte in eine Datei, auch bei gesperrtem Bildschirm. Läuft in einem eigenen Prozess (siehe
 * AndroidManifest.xml), damit die Aufnahme weitergeht, wenn Android die Oberfläche beendet.
 */
class Aufnahmedienst : Service(), LocationListener {
  private var wach: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (wach != null) return START_STICKY
    try {
      val beginn = intent?.getLongExtra(BEGINN, 0L)?.takeIf { it > 0 } ?: System.currentTimeMillis()
      val art = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
      ServiceCompat.startForeground(this, 1, mitteilung(beginn), art)
      getSystemService(LocationManager::class.java)
        .requestLocationUpdates(LocationManager.GPS_PROVIDER, TAKT_MS, 0f, this, Looper.getMainLooper())
      wach = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "maply:aufnahme")
        .apply { acquire(HOECHSTENS_MS) }
    } catch (e: Exception) {
      // Startet Android den Dienst selbst neu, darf er ohne offene App nicht ans GPS. Beim Öffnen geht es weiter.
      Log.w("Maply", "Aufnahme startet nicht", e)
      stopSelf()
      return START_NOT_STICKY
    }
    return START_STICKY
  }

  override fun onLocationChanged(ort: Location) {
    // Die Uhr des Geräts und nicht die des GPS: Manche Empfänger melden ein falsches Datum.
    val zeile = String.format(
      Locale.ROOT, "%.3f,%.7f,%.7f,%.1f,%s\n",
      System.currentTimeMillis() / 1000.0, ort.longitude, ort.latitude, ort.accuracy,
      if (ort.hasAltitude()) String.format(Locale.ROOT, "%.1f", ort.altitude) else "NaN",
    )
    try {
      spur(this).appendText(zeile)
    } catch (e: Exception) {
      Log.e("Maply", "Punkt nicht gespeichert", e)
    }
  }

  // Bis Android 10 stürzt der Dienst ohne diese drei ab, wenn man den Standort aus- und einschaltet.
  override fun onProviderEnabled(provider: String) {}
  override fun onProviderDisabled(provider: String) {}
  @Deprecated("Bis Android 9")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}

  override fun onDestroy() {
    getSystemService(LocationManager::class.java).removeUpdates(this)
    wach?.let { if (it.isHeld) it.release() }
    super.onDestroy()
  }

  private fun mitteilung(beginn: Long) = NotificationCompat.Builder(this, KANAL).run {
    this@Aufnahmedienst.getSystemService(NotificationManager::class.java).createNotificationChannel(
      NotificationChannel(KANAL, getString(R.string.aufnahme_kanal), NotificationManager.IMPORTANCE_LOW),
    )
    setSmallIcon(R.drawable.ic_aufnahme)
    setContentTitle(getString(R.string.aufnahme_titel))
    setContentText(getString(R.string.aufnahme_text))
    setWhen(beginn)
    setUsesChronometer(true)
    setOngoing(true)
    setCategory(NotificationCompat.CATEGORY_WORKOUT)
    setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    setContentIntent(
      PendingIntent.getActivity(
        this@Aufnahmedienst, 0, Intent(this@Aufnahmedienst, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
      ),
    )
    build()
  }

  companion object {
    const val BEGINN = "beginn"
    private const val KANAL = "aufnahme"
    /** Zu Fuss sind das zwei bis drei Meter. */
    private const val TAKT_MS = 2000L
    /** Spätestens dann darf das Handy wieder schlafen, falls jemand das Beenden vergisst. */
    private const val HOECHSTENS_MS = 24 * 3_600_000L

    /** Eine Zeile pro Punkt: Sekunden seit 1970, Länge, Breite, Genauigkeit in Metern, Höhe */
    fun spur(context: Context) = File(context.filesDir, "spur.csv")
  }
}
