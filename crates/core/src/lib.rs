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

#[cfg(test)]
mod tests {
    use super::*;

    fn minutes(length: f64, climb: f64) -> u32 {
        stats(&[0.0, length], &[1000.0, 1000.0 + climb])
            .unwrap()
            .minutes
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
        let s = stats(
            &[0.0, 500.0, 900.0, 900.0],
            &[1100.0, 1180.0, 1150.0, 1150.0],
        )
        .unwrap();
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
}
