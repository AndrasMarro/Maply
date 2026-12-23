package io.github.andrasmarro.maply

import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Helle Zeichen, dahinter liegt das Grün aus themes.xml.
    enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
    super.onCreate(savedInstanceState)
    // Die Oberfläche endet vor Statusleiste, Navigationsleiste, Kamera und Tastatur.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById<View>(android.R.id.content)) { inhalt, fenster ->
      val rand = fenster.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime(),
      )
      inhalt.setPadding(rand.left, rand.top, rand.right, rand.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }
}
