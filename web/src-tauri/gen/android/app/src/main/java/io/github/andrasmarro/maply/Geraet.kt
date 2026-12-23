package io.github.andrasmarro.maply

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.RandomAccessFile

@InvokeArg
class StarteArgs { var beginn: Long = 0 }

@InvokeArg
class PunkteArgs { var ab: Long = 0 }

@InvokeArg
class TeileArgs {
  lateinit var name: String
  lateinit var art: String
  lateinit var inhalt: String
}

@InvokeArg
class OeffneArgs { lateinit var adresse: String }

/** Was die Oberfläche vom Handy braucht. Das Gegenstück steht in web/src/geraet.ts. */
@TauriPlugin(
  permissions = [
    Permission(
      strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION],
      alias = "standort",
    ),
    Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "mitteilung"),
  ],
)
class Geraet(private val activity: Activity) : Plugin(activity) {
  private fun darf(recht: String) =
    ContextCompat.checkSelfPermission(activity, recht) == PackageManager.PERMISSION_GRANTED

  /** Startet die Aufnahme oder lässt sie weiterlaufen. Lehnt ab mit «erlaubnis», «ungenau» oder «aus». */
  @Command
  fun starte(invoke: Invoke) {
    val fehlt = buildList {
      if (!darf(Manifest.permission.ACCESS_FINE_LOCATION)) add("standort")
      if (Build.VERSION.SDK_INT >= 33 && !darf(Manifest.permission.POST_NOTIFICATIONS)) add("mitteilung")
    }
    if (fehlt.isEmpty()) los(invoke) else requestPermissionForAliases(fehlt.toTypedArray(), invoke, "gefragt")
  }

  @PermissionCallback
  fun gefragt(invoke: Invoke) = los(invoke)

  // Ohne Mitteilung läuft die Aufnahme auch, darum entscheidet nur der Standort.
  private fun los(invoke: Invoke) {
    if (!darf(Manifest.permission.ACCESS_FINE_LOCATION)) {
      return invoke.reject(if (darf(Manifest.permission.ACCESS_COARSE_LOCATION)) "ungenau" else "erlaubnis")
    }
    if (!activity.getSystemService(LocationManager::class.java).isProviderEnabled(LocationManager.GPS_PROVIDER)) {
      return invoke.reject("aus")
    }
    val dienst = Intent(activity, Aufnahmedienst::class.java)
      .putExtra(Aufnahmedienst.BEGINN, invoke.parseArgs(StarteArgs::class.java).beginn)
    ContextCompat.startForegroundService(activity, dienst)
    invoke.resolve()
  }

  @Command
  fun beende(invoke: Invoke) {
    activity.stopService(Intent(activity, Aufnahmedienst::class.java))
    invoke.resolve()
  }

  /** Alle ganzen Zeilen ab dieser Stelle. Die letzte kann der Dienst gerade noch schreiben. */
  @Command
  fun punkte(invoke: Invoke) {
    val ab = invoke.parseArgs(PunkteArgs::class.java).ab
    val datei = Aufnahmedienst.spur(activity)
    val text = if (datei.length() <= ab) "" else RandomAccessFile(datei, "r").use {
      it.seek(ab)
      val bytes = ByteArray((it.length() - ab).toInt())
      it.readFully(bytes)
      String(bytes, Charsets.US_ASCII).let { t -> t.substring(0, t.lastIndexOf('\n') + 1) }
    }
    invoke.resolve(JSObject().apply { put("text", text) })
  }

  @Command
  fun leere(invoke: Invoke) {
    Aufnahmedienst.spur(activity).delete()
    invoke.resolve()
  }

  /** Öffnet das Teilen-Menü, dort kann man die Datei auch speichern. */
  @Command
  fun teile(invoke: Invoke) {
    val args = invoke.parseArgs(TeileArgs::class.java)
    val ordner = File(activity.cacheDir, "teilen").apply { deleteRecursively(); mkdirs() }
    val datei = File(ordner, File(args.name).name).apply { writeText(args.inhalt) }
    val adresse = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", datei)
    val senden = Intent(Intent.ACTION_SEND)
      .setType(args.art)
      .putExtra(Intent.EXTRA_STREAM, adresse)
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    activity.startActivity(Intent.createChooser(senden, args.name))
    invoke.resolve()
  }

  @Command
  fun oeffne(invoke: Invoke) {
    val adresse = Uri.parse(invoke.parseArgs(OeffneArgs::class.java).adresse)
    if (adresse.scheme != "https" && adresse.scheme != "http") return invoke.reject("adresse")
    activity.startActivity(Intent(Intent.ACTION_VIEW, adresse).addCategory(Intent.CATEGORY_BROWSABLE))
    invoke.resolve()
  }

  @Command
  fun verlasse(invoke: Invoke) {
    activity.moveTaskToBack(true)
    invoke.resolve()
  }
}
