//! Was dich unterwegs erwartet: Zeiten, Leistungskilometer, Tageslicht, Wasser und Warnungen.

use crate::minutes_per_km;
use wasm_bindgen::prelude::*;

/// Minuten ab Start an jeder Stelle eines Profils mit gleichen Abständen, am Ende genau `total_min`.
#[wasm_bindgen]
pub fn minutes_along(heights: &[f64], distance_m: f64, total_min: f64) -> Vec<f64> {
    let step = distance_m / heights.len().saturating_sub(1).max(1) as f64;
    let mut sum = 0.0;
    let mut at: Vec<f64> = heights.first().map(|_| 0.0).into_iter().collect();
    for h in heights.windows(2) {
        sum += step / 1000.0 * minutes_per_km((h[1] - h[0]) * 10.0 / step.max(1.0));
        at.push(sum);
    }
    if sum > 0.0 {
        at.iter_mut().for_each(|m| *m *= total_min / sum);
    }
    at
}

/// Leistungskilometer: Strecke in km, dazu 1 pro 100 m Aufstieg und 1 pro 150 m Abstieg, der steiler
/// als 20 % ist. `ascent_m` ist der genaue Aufstieg der Tour, das Profil hier ist gröber.
#[wasm_bindgen]
pub fn performance_km(heights: &[f64], distance_m: f64, ascent_m: f64) -> f64 {
    let step = distance_m / heights.len().saturating_sub(1).max(1) as f64;
    let steep: f64 = heights
        .windows(2)
        .map(|h| h[0] - h[1])
        .filter(|d| *d > 0.2 * step)
        .sum();
    distance_m / 1000.0 + ascent_m / 100.0 + steep / 150.0
}

/// Sonnenaufgang und Sonnenuntergang in Millisekunden seit 1970, auf wenige Minuten genau und ohne Berge.
/// `day` zählt die Tage seit dem 1.1.1970. Leer, wenn die Sonne den ganzen Tag oben oder unten bleibt.
#[wasm_bindgen]
pub fn sun_times(lon: f64, lat: f64, day: f64) -> Vec<f64> {
    let sin = |degrees: f64| degrees.to_radians().sin();
    // Tage seit dem 1.1.2000 um 12 Uhr UTC, verschoben auf den Mittag am Ort
    let noon = day - 10_957.0 + 0.0008 - lon / 360.0;
    let m = (357.5291 + 0.985_600_28 * noon).rem_euclid(360.0);
    let sun = m + 1.9148 * sin(m) + 0.02 * sin(2.0 * m) + 0.0003 * sin(3.0 * m) + 282.9372;
    let highest = noon + 0.0053 * sin(m) - 0.0069 * sin(2.0 * sun);
    let tilt = (sin(sun) * sin(23.4397)).asin();
    let arc = (sin(-0.833) - sin(lat) * tilt.sin()) / (lat.to_radians().cos() * tilt.cos());
    if !(-1.0..=1.0).contains(&arc) {
        return Vec::new();
    }
    let half = arc.acos().to_degrees() / 360.0;
    [highest - half, highest + half]
        .map(|d| (d + 10_957.5) * 86_400_000.0)
        .to_vec()
}

/// Eine Stunde unterwegs. Fehlt ein Wert, ist er NaN und löst nichts aus.
#[derive(Clone, Copy)]
struct Hour {
    /// So viele Minuten davon wird gewandert oder gerastet
    minutes: f64,
    /// Uhrzeit, 0 bis 23
    clock: f64,
    feels: f64,
    uv: f64,
    gusts: f64,
    rain: f64,
    /// Wettercode der WMO
    code: f64,
}

fn read(hours: &[f64]) -> impl Iterator<Item = Hour> {
    let rows = hours.as_chunks::<7>().0.iter();
    rows.map(|&[minutes, clock, feels, uv, gusts, rain, code]| Hour {
        minutes,
        clock,
        feels,
        uv,
        gusts,
        rain,
        code,
    })
}

/// Wasser für die ganze Tour in Litern, auf einen halben Liter aufgerundet.
///
/// Üblich sind ein halber Liter pro Stunde und bei Hitze bis zu einem ganzen. Die Schwellen dazwischen
/// sind eine eigene Abstufung.
#[wasm_bindgen]
pub fn water_l(hours: &[f64]) -> f64 {
    let sum: f64 = read(hours)
        .map(|h| {
            let per_hour = match h.feels {
                f if f >= 32.0 => 1.0,
                f if f >= 26.0 => 0.75,
                _ => 0.5,
            };
            per_hour * h.minutes / 60.0
        })
        .sum();
    // Rundungsfehler sollen keine halbe Flasche kosten.
    ((sum * 2.0 - 1e-6).ceil() / 2.0).max(0.5)
}

/// Tipps und Warnungen zum Wetter unterwegs, die wichtigsten zuerst. Pro Stunde sieben Zahlen, siehe `Hour`.
#[wasm_bindgen]
pub fn weather_tips(hours: &[f64]) -> Vec<String> {
    let hours: Vec<Hour> = read(hours).collect();
    let first = |fits: &dyn Fn(&Hour) -> bool| hours.iter().find(|h| fits(h)).map(|h| h.clock);
    let peak = |value: fn(&Hour) -> f64| {
        let known = hours.iter().map(|h| (value(h), h.clock)).filter(|v| v.0.is_finite());
        known
            .reduce(|a, b| if b.0 > a.0 { b } else { a })
            .unwrap_or((f64::NEG_INFINITY, 0.0))
    };
    let mut tips = Vec::new();

    if let Some(clock) = first(&|h| h.code >= 95.0) {
        tips.push(format!(
            "Gewitter möglich ab {clock} Uhr. Sei dann nicht auf Gipfeln oder Graten, starte lieber früher."
        ));
    }
    if let Some(clock) = first(&|h| [56.0, 57.0, 66.0, 67.0].contains(&h.code)) {
        tips.push(format!(
            "Gefrierender Regen ab {clock} Uhr, die Wege werden spiegelglatt."
        ));
    }
    let (gusts, clock) = peak(|h| h.gusts);
    if gusts >= 75.0 {
        tips.push(format!(
            "Sturmböen bis {gusts:.0} km/h um {clock} Uhr. Bleib weg von Graten und aus dem Wald."
        ));
    } else if gusts >= 50.0 {
        tips.push(format!(
            "Starke Böen bis {gusts:.0} km/h um {clock} Uhr, auf Graten ist es viel kälter."
        ));
    }
    let (feels, clock) = peak(|h| h.feels);
    if feels >= 30.0 {
        tips.push(format!(
            "Hitze: gefühlt {feels:.0} °C um {clock} Uhr. Starte früher, mach Pausen im Schatten und iss etwas Salziges."
        ));
    }
    let (cold, clock) = peak(|h| -h.feels);
    if cold >= 5.0 {
        tips.push(format!(
            "Kälte: gefühlt −{cold:.0} °C um {clock} Uhr. Nimm Mütze, Handschuhe und eine warme Schicht mit."
        ));
    }
    let snow = |h: &Hour| (71.0..=77.0).contains(&h.code) || h.code == 85.0 || h.code == 86.0;
    let rain: f64 = hours.iter().map(|h| h.rain).filter(|r| r.is_finite()).sum();
    if let Some(clock) = first(&snow) {
        tips.push(format!(
            "Schneefall ab {clock} Uhr. Wege und Wegzeichen können verschwinden."
        ));
    } else if rain >= 1.0 {
        let clock = first(&|h| h.rain >= 0.1).unwrap_or(0.0);
        tips.push(format!(
            "Regen ab {clock} Uhr, zusammen etwa {rain:.0} mm. Nimm eine Regenjacke mit."
        ));
    }
    let (uv, clock) = peak(|h| h.uv);
    if uv >= 8.0 {
        tips.push(format!(
            "Sehr starke Sonne: UV-Index {uv:.0} um {clock} Uhr. Meide sie über Mittag, trag Hut, Brille und Sonnencreme."
        ));
    } else if uv >= 3.0 {
        tips.push(format!(
            "UV-Index {uv:.0} um {clock} Uhr. Hut, Sonnenbrille und Sonnencreme gehören dazu."
        ));
    }
    tips
}

/// Wie gut sich ein Tag zum Wandern eignet, von 0 bis 100. Pro Stunde sieben Zahlen, siehe `Hour`.
///
/// Eine eigene Abstufung: Gewitter, Eis und Sturm verderben den Tag, Regen kostet am meisten, danach kommen
/// Wind, Hitze, Kälte und Wolken. Ohne Vorhersage gibt es NaN.
#[wasm_bindgen]
pub fn day_score(hours: &[f64]) -> f64 {
    let hours: Vec<Hour> = read(hours).filter(|h| h.feels.is_finite()).collect();
    if hours.is_empty() {
        return f64::NAN;
    }
    let count = hours.len() as f64;
    let mean = |value: &dyn Fn(&Hour) -> f64| hours.iter().map(value).filter(|v| v.is_finite()).sum::<f64>() / count;
    let rain = mean(&|h| h.rain) * count;
    let gusts = hours.iter().map(|h| h.gusts).fold(0.0, f64::max);
    let sky = mean(&|h| match h.code {
        c if c >= 95.0 => 60.0,
        c if [56.0, 57.0, 66.0, 67.0].contains(&c) => 50.0,
        c if (71.0..=77.0).contains(&c) || (85.0..=86.0).contains(&c) => 20.0,
        c if (45.0..=48.0).contains(&c) => 20.0,
        c if c >= 51.0 => 15.0,
        c if c >= 3.0 => 10.0,
        c if c >= 2.0 => 4.0,
        _ => 0.0,
    });
    // Angenehm ist es zwischen gefühlten 5 und 22 Grad, Hitze belastet mehr als Kälte.
    let comfort = mean(&|h| (5.0 - h.feels).max(0.0) * 1.5 + (h.feels - 22.0).max(0.0) * 4.0);
    (100.0 - sky - (rain * 8.0).min(50.0) - (gusts - 40.0).max(0.0) - comfort).clamp(0.0, 100.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    const X: f64 = f64::NAN;

    #[test]
    fn zeiten_enden_genau_bei_der_gehzeit() {
        // Flach, dann 20 % hinauf: Die zweite Hälfte dauert länger.
        let m = minutes_along(&[500.0, 500.0, 700.0], 2000.0, 60.0);
        assert!(m[0] == 0.0 && m[1] < 25.0 && (m[2] - 60.0).abs() < 1e-9, "{m:?}");
        assert!(minutes_along(&[], 0.0, 0.0).is_empty());
        assert_eq!(minutes_along(&[500.0, 500.0], 0.0, 0.0), [0.0, 0.0]);
    }

    #[test]
    fn leistungskilometer_wie_im_lehrbuch() {
        // Beispiel aus Wikipedia: 10 km mit 900 m hinauf, dann 5 km mit 1100 m hinab (22 %)
        let heights = [500.0, 950.0, 1400.0, 300.0];
        assert!((performance_km(&heights, 15_000.0, 900.0) - 31.33).abs() < 0.01);
        // 10 % Gefälle zählt nicht.
        assert_eq!(performance_km(&[600.0, 500.0], 1000.0, 0.0), 1.0);
    }

    /// Vergleichswerte von Open-Meteo für Bern, in Minuten nach Mitternacht UTC
    #[test]
    fn sonne_in_bern() {
        for (day, rise, set) in [(20_810.0, 433.0, 944.0), (20_625.0, 215.0, 1168.0)] {
            let t = sun_times(7.44, 46.95, day);
            let minutes = [0, 1].map(|i| t[i] / 60_000.0 - day * 1440.0);
            assert!(
                (minutes[0] - rise).abs() < 4.0 && (minutes[1] - set).abs() < 4.0,
                "{day}: {minutes:?}"
            );
        }
        assert!(sun_times(20.0, 80.0, 20_810.0).is_empty());
    }

    #[test]
    fn wasser_steigt_mit_der_hitze() {
        let tour = |feels: f64| [60.0, 10.0, feels, X, X, X, X].repeat(4);
        assert_eq!([X, 10.0, 28.0, 35.0].map(|f| water_l(&tour(f))), [2.0, 2.0, 3.0, 4.0]);
        assert_eq!(water_l(&[20.0, 10.0, X, X, X, X, X]), 0.5);
        assert_eq!(water_l(&[70.0, 10.0, X, X, X, X, X]), 1.0);
    }

    #[test]
    fn der_schoenste_tag_gewinnt() {
        let day = |feels, gusts, rain, code| day_score(&[60.0, 12.0, feels, 1.0, gusts, rain, code].repeat(6));
        assert_eq!(day(15.0, 20.0, 0.0, 1.0), 100.0);
        let order = [
            day(15.0, 20.0, 0.0, 1.0),
            day(-2.0, 20.0, 0.0, 1.0),  // kalt, aber sonnig
            day(2.0, 20.0, 0.0, 45.0),  // Nebel
            day(12.0, 20.0, 0.5, 61.0), // Regen
            day(20.0, 90.0, 2.0, 95.0), // Gewittersturm
        ];
        assert!(order.windows(2).all(|w| w[0] > w[1]), "{order:?}");
        assert!(day(X, X, X, X).is_nan() && day_score(&[]).is_nan());
    }

    #[test]
    fn tipps_nennen_stunde_und_wert() {
        let mild = [60.0, 9.0, 15.0, 2.0, 20.0, 0.0, 1.0];
        assert!(weather_tips(&mild).is_empty());
        assert!(weather_tips(&[60.0, 9.0, X, X, X, X, X]).is_empty() && weather_tips(&[]).is_empty());

        let storm = [60.0, 14.0, 31.0, 8.4, 80.0, 6.0, 95.0];
        let tips = weather_tips(&[mild, storm].concat());
        let begins = [
            "Gewitter möglich ab 14 Uhr",
            "Sturmböen bis 80 km/h um 14 Uhr",
            "Hitze: gefühlt 31 °C",
            "Regen ab 14 Uhr, zusammen etwa 6 mm",
            "Sehr starke Sonne: UV-Index 8",
        ];
        assert_eq!(tips.len(), begins.len(), "{tips:?}");
        for (tip, begin) in tips.iter().zip(begins) {
            assert!(tip.starts_with(begin), "{tip}");
        }

        let winter = weather_tips(&[60.0, 8.0, -12.0, 1.0, 55.0, 2.0, 73.0]);
        let begins = [
            "Starke Böen bis 55",
            "Kälte: gefühlt −12 °C um 8 Uhr",
            "Schneefall ab 8 Uhr",
        ];
        assert!(
            winter.len() == 3 && winter.iter().zip(begins).all(|(t, b)| t.starts_with(b)),
            "{winter:?}"
        );
    }
}
