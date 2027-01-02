//! Liest die Wegkategorie aus dem Bild der amtlichen Wanderwegkarte von swisstopo.
//!
//! Die Schnittstelle des Bundes nennt nur Alpinwanderwege beim Namen. Die Karte zeigt aber alle drei
//! Kategorien in festen Farben: gelb Wanderweg, rot Bergwanderweg, blau Alpinwanderweg.

use crate::{
    line::{Point, sample},
    to_lv95, to_wgs84,
};
use wasm_bindgen::prelude::*;

/// Abstand der Proben entlang der Linie in Metern
const STEP: f64 = 25.0;

#[wasm_bindgen]
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct OfficialPath {
    /// Tiefste Stufe der SAC-Skala, die zur Kategorie gehört: 1, 2 oder 4. Bei 0 liegt zu wenig auf Wanderwegen
    pub level: u8,
    /// Anteil der Strecke auf amtlichen Wanderwegen, 0 bis 1
    pub share: f64,
}

/// - `rgba`: das Bild, vier Bytes pro Punkt, Zeile um Zeile von Norden
/// - `extent`: West, Süd, Ost und Nord in LV95
#[wasm_bindgen]
pub fn official_path(rgba: &[u8], width: usize, extent: &[f64], lonlat: &[f64]) -> OfficialPath {
    let none = OfficialPath { level: 0, share: 0.0 };
    let (pixels, &[west, _, east, north]) = (rgba.as_chunks::<4>().0, extent) else {
        return none;
    };
    if width == 0 || pixels.len() < width || east <= west {
        return none;
    }
    let metres = (east - west) / width as f64;
    // Der eigene Weg kann etwas neben dem amtlichen liegen.
    let reach = (20.0 / metres).max(1.5);
    let (w, h) = (width as i64, (pixels.len() / width) as i64);
    let near = |p: Point| {
        let c = to_lv95(&p);
        let (x, y) = ((c[0] - west) / metres - 0.5, (north - c[1]) / metres - 0.5);
        let span = |v: f64, end: i64| ((v - reach).ceil() as i64).max(0)..((v + reach).floor() as i64 + 1).min(end);
        span(y, h)
            .flat_map(|j| span(x, w).map(move |i| (i, j)))
            .filter_map(|(i, j)| {
                let away = (i as f64 - x).hypot(j as f64 - y);
                category(pixels[(j * w + i) as usize])
                    .filter(|_| away <= reach)
                    .map(|c| (away, c))
            })
            .min_by(|a, b| a.0.total_cmp(&b.0))
            .map_or(0, |(_, c)| c)
    };
    let levels: Vec<u8> = sample(lonlat.as_chunks().0, STEP).into_iter().map(near).collect();
    if levels.is_empty() {
        return none;
    }
    let share = levels.iter().filter(|l| **l > 0).count() as f64 / levels.len() as f64;
    OfficialPath {
        level: hardest(&levels).filter(|_| share >= 0.5).unwrap_or(0),
        share,
    }
}

/// Zu jedem Punkt die nächste Stelle auf einem amtlichen Wanderweg, als Länge und Breite. Liegt im Umkreis
/// von `reach_m` keiner, steht dort zweimal NaN. Bild und `extent` wie bei `official_path`.
#[wasm_bindgen]
pub fn nearest_trail(rgba: &[u8], width: usize, extent: &[f64], lonlat: &[f64], reach_m: f64) -> Vec<f64> {
    let (pixels, &[west, _, east, north]) = (rgba.as_chunks::<4>().0, extent) else {
        return vec![f64::NAN; lonlat.len()];
    };
    let metres = (east - west) / width.max(1) as f64;
    let trail: Vec<[f64; 2]> = (pixels.iter().enumerate())
        .filter(|(_, p)| category(**p).is_some())
        .map(|(i, _)| {
            let (x, y) = ((i % width) as f64 + 0.5, (i / width) as f64 + 0.5);
            [west + x * metres, north - y * metres]
        })
        .collect();
    let nearest = |p: &[f64; 2]| {
        let c = to_lv95(p);
        (trail.iter())
            .map(|t| ((t[0] - c[0]).hypot(t[1] - c[1]), t))
            .min_by(|a, b| a.0.total_cmp(&b.0))
            .filter(|(away, _)| *away <= reach_m)
            .map_or([f64::NAN; 2], |(_, t)| to_wgs84(t[0], t[1]).into())
    };
    lonlat.as_chunks().0.iter().flat_map(nearest).collect()
}

fn category([r, g, b, alpha]: [u8; 4]) -> Option<u8> {
    match (alpha > 100, r > 150, g > 110, b > 150) {
        (true, false, false, true) => Some(4),
        (true, true, false, false) => Some(2),
        (true, true, true, false) => Some(1),
        _ => None,
    }
}

/// Die schwierigste Stufe, die mindestens 100 m am Stück gilt. Kürzer berühren sich auch Wege,
/// die sich nur kreuzen. Erwartet Proben im Abstand von 25 m, 0 heisst unbekannt.
pub fn hardest(levels: &[u8]) -> Option<u8> {
    (1..=6)
        .rev()
        .find(|t| levels.windows(5).any(|w| w.iter().all(|l| l >= t)))
}

#[cfg(test)]
mod tests {
    use super::*;

    const YELLOW: [u8; 4] = [253, 194, 0, 255];
    const RED: [u8; 4] = [255, 0, 0, 255];
    const BLUE: [u8; 4] = [0, 0, 255, 255];

    /// 2 km × 1 km um den Weg von 8.0 nach Osten, 10 m pro Bildpunkt, bemalt nach Spalte und Zeile
    fn map(paint: impl Fn(usize, usize) -> Option<[u8; 4]>) -> (Vec<u8>, [f64; 4]) {
        let c = to_lv95(&[8.0, 47.0]);
        let extent = [c[0] - 200.0, c[1] - 500.0, c[0] + 1800.0, c[1] + 500.0];
        let rgba = (0..100)
            .flat_map(|y| (0..200).map(move |x| (x, y)))
            .flat_map(|(x, y)| paint(x, y).unwrap_or([0; 4]));
        (rgba.collect(), extent)
    }
    // 0.01° Länge sind bei 47° rund 758 m, der Weg reicht von Spalte 20 bis 172.
    const WALK: [f64; 4] = [8.0, 47.0, 8.02, 47.0];

    #[test]
    fn farbe_bestimmt_die_kategorie() {
        let band = |y: usize| (47..=53).contains(&y);
        let (img, e) = map(|x, y| band(y).then_some(if x < 100 { YELLOW } else { RED }));
        assert_eq!(
            official_path(&img, 200, &e, &WALK),
            OfficialPath { level: 2, share: 1.0 }
        );
        // Ein Alpinwanderweg, der nur kreuzt, zählt nicht.
        let (img, e) = map(|x, y| (99..102).contains(&x).then_some(BLUE).or(band(y).then_some(YELLOW)));
        assert_eq!(official_path(&img, 200, &e, &WALK).level, 1);
        let (img, e) = map(|x, y| band(y).then_some(if x < 80 { BLUE } else { RED }));
        assert_eq!(official_path(&img, 200, &e, &WALK).level, 4);
    }

    #[test]
    fn findet_den_naechsten_wanderweg() {
        // Der Weg liegt in den Zeilen 20 bis 24, also gut 250 m nördlich.
        let (img, e) = map(|_, y| (20..25).contains(&y).then_some(YELLOW));
        let p = nearest_trail(&img, 200, &e, &[8.01, 47.0], 300.0);
        let away = crate::distance_m(8.01, 47.0, p[0], p[1]);
        assert!(p[1] > 47.0 && (away - 255.0).abs() < 10.0, "{away}");
        assert!(nearest_trail(&img, 200, &e, &[8.01, 47.0], 200.0)[0].is_nan());
        assert!(nearest_trail(&[], 0, &[], &[8.01, 47.0], 200.0)[0].is_nan());
    }

    #[test]
    fn neben_den_wegen_bleibt_es_unbekannt() {
        let (img, e) = map(|x, y| (x < 60 && (47..=53).contains(&y)).then_some(RED));
        let p = official_path(&img, 200, &e, &WALK);
        assert!(p.level == 0 && (p.share - 0.27).abs() < 0.03, "{p:?}");
        let (img, e) = map(|_, y| (y < 40).then_some(RED));
        assert_eq!(official_path(&img, 200, &e, &WALK).share, 0.0);
        assert_eq!(official_path(&img, 200, &e, &[]).share, 0.0);
        assert_eq!(official_path(&[], 0, &[], &WALK).level, 0);
    }
}
