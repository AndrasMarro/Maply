//! Rechenkern von Maply. Läuft als WebAssembly im Browser.

use wasm_bindgen::prelude::*;

/// Schweizer Wanderzeit-Formel: Minuten pro Kilometer als Polynom der Steigung
/// (in Zehnteln, 1.0 = 10 %). Quelle: geoadmin/mf-geoadmin3, ProfileService.js.
const PACE: [f64; 16] = [
    14.271,
    3.6991,
    2.5922,
    -1.4384,
    0.32105,
    0.81542,
    -0.090261,
    -0.20757,
    0.010192,
    0.028588,
    -0.00057466,
    -0.0021842,
    1.5176e-5,
    8.6894e-5,
    -1.3584e-7,
    -1.4026e-6,
];

/// Ab dieser Steigung (40 %) gilt statt des Polynoms eine Gerade.
const STEEP: f64 = 4.0;

#[wasm_bindgen]
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TourStats {
    pub distance_m: f64,
    pub ascent_m: f64,
    pub descent_m: f64,
    /// Reine Gehzeit ohne Pausen.
    pub minutes: u32,
}

/// Kennzahlen einer Tour aus ihrem Höhenprofil: Distanz ab Start und Höhe, je Punkt in Metern.
#[wasm_bindgen]
pub fn tour_stats(dist_m: &[f64], height_m: &[f64]) -> Result<TourStats, JsError> {
    stats(dist_m, height_m).map_err(JsError::new)
}

// ponytail: zählt jeden Höhenmeter. Passt für das swisstopo-Geländemodell,
// verrauschtes GPS braucht in Phase 5 vorher eine Glättung.
fn stats(dist_m: &[f64], height_m: &[f64]) -> Result<TourStats, &'static str> {
    if dist_m.len() != height_m.len() {
        return Err("Distanzen und Höhen sind unterschiedlich lang");
    }
    if dist_m.len() < 2 {
        return Err("Ein Profil braucht mindestens zwei Punkte");
    }
    if dist_m.iter().chain(height_m).any(|v| !v.is_finite()) {
        return Err("Das Profil enthält ungültige Zahlen");
    }

    let (mut ascent_m, mut descent_m, mut minutes) = (0.0, 0.0, 0.0);
    for (d, h) in dist_m.windows(2).zip(height_m.windows(2)) {
        let (length, climb) = (d[1] - d[0], h[1] - h[0]);
        if length < 0.0 {
            return Err("Die Distanz darf nicht rückwärts laufen");
        }
        if climb > 0.0 {
            ascent_m += climb;
        } else {
            descent_m -= climb;
        }
        if length > 0.0 {
            minutes += length / 1000.0 * minutes_per_km(climb * 10.0 / length);
        }
    }

    Ok(TourStats {
        distance_m: dist_m[dist_m.len() - 1] - dist_m[0],
        ascent_m,
        descent_m,
        minutes: minutes.round() as u32,
    })
}

fn minutes_per_km(slope: f64) -> f64 {
    if slope >= STEEP {
        17.0 * slope
    } else if slope <= -STEEP {
        -9.0 * slope
    } else {
        PACE.iter().rev().fold(0.0, |sum, c| sum * slope + c)
    }
}

/// Luftlinie zwischen zwei Punkten in Metern (Haversine).
pub fn distance_m(lon1: f64, lat1: f64, lon2: f64, lat2: f64) -> f64 {
    let (a1, a2) = (lat1.to_radians(), lat2.to_radians());
    let h = ((a2 - a1) / 2.0).sin().powi(2) + a1.cos() * a2.cos() * ((lon2 - lon1).to_radians() / 2.0).sin().powi(2);
    2.0 * 6_371_008.8 * h.sqrt().min(1.0).asin()
}

/// Luftlinien von einem Punkt zu vielen Orten. `lonlat` enthält Länge und Breite abwechselnd.
#[wasm_bindgen]
pub fn distances(lonlat: &[f64], lon: f64, lat: f64) -> Vec<f64> {
    lonlat
        .as_chunks()
        .0
        .iter()
        .map(|&[x, y]| distance_m(lon, lat, x, y))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn minutes(length: f64, climb: f64) -> u32 {
        stats(&[0.0, length], &[1000.0, 1000.0 + climb]).unwrap().minutes
    }

    #[test]
    fn wanderzeit_folgt_der_formel() {
        assert_eq!(minutes(5000.0, 0.0), 71);
        assert_eq!(minutes(3000.0, 300.0), 60);
        assert_eq!(minutes(1000.0, 500.0), 85);
        assert_eq!(minutes(1000.0, -500.0), 45);
    }

    /// Das Original springt hier selbst um gut 1 Minute. Ein Tippfehler in den hohen
    /// Koeffizienten würde dagegen um Hunderte Minuten abweichen.
    #[test]
    fn formel_springt_bei_40_prozent_nicht() {
        for edge in [STEEP, -STEEP] {
            let jump = (minutes_per_km(edge * 0.9999) - minutes_per_km(edge)).abs();
            assert!(jump < 2.0, "Sprung bei {edge}: {jump}");
        }
    }

    #[test]
    fn auf_und_abstieg_werden_getrennt_gezaehlt() {
        let s = stats(&[0.0, 500.0, 900.0, 900.0], &[1100.0, 1180.0, 1150.0, 1150.0]).unwrap();
        assert_eq!((s.distance_m, s.ascent_m, s.descent_m), (900.0, 80.0, 30.0));
    }

    #[test]
    fn ungueltige_profile_geben_einen_fehler() {
        assert!(stats(&[0.0, 1.0], &[0.0]).is_err());
        assert!(stats(&[0.0], &[0.0]).is_err());
        assert!(stats(&[], &[]).is_err());
        assert!(stats(&[0.0, 1.0], &[0.0, f64::NAN]).is_err());
        assert!(stats(&[0.0, 2.0, 1.0], &[0.0, 0.0, 0.0]).is_err());
    }

    #[test]
    fn luftlinie_bern_zuerich() {
        // Bahnhof Bern, Zürich HB und noch einmal Bern
        let m = distances(&[8.5402, 47.3782, 7.4391, 46.9488], 7.4391, 46.9488);
        assert!((m[0] - 95_900.0).abs() < 500.0, "{}", m[0]);
        assert_eq!(m[1], 0.0);
        // Ein Grad Breite sind auf jeder Kugel dieses Umfangs 111,195 km.
        assert!((distance_m(8.0, 46.0, 8.0, 47.0) - 111_195.0).abs() < 1.0);
    }
}
