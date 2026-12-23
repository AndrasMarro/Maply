//! Welche Kartenkacheln eine Tour braucht, damit man sie ohne Empfang sieht.

use crate::line::{Point, sample};
use std::collections::BTreeSet;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

const EQUATOR_M: f64 = 40_075_016.7;

/// Kacheln bis `margin_m` neben der Linie, für die Stufen `from` bis und mit `to`: Stufe, Spalte, Zeile abwechselnd.
#[wasm_bindgen]
pub fn tiles_along(lonlat: &[f64], from: u32, to: u32, margin_m: f64) -> Vec<u32> {
    let line: &[Point] = lonlat.as_chunks().0;
    let mut tiles = BTreeSet::new();
    for z in from..=to {
        let count = f64::from(1u32 << z);
        for [lon, lat] in sample(line, margin_m) {
            let lat = lat.to_radians();
            let x = (lon + 180.0) / 360.0 * count;
            let y = (1.0 - lat.tan().asinh() / PI) / 2.0 * count;
            let margin = margin_m / (EQUATOR_M * lat.cos() / count);
            let range = |v: f64| (v - margin).max(0.0) as u32..=(v + margin).min(count - 1.0) as u32;
            tiles.extend(range(x).flat_map(|x| range(y).map(move |y| [z, x, y])));
        }
    }
    Vec::from_iter(tiles).into_flattened()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deckt_die_linie_mit_rand_ab() {
        // Göschenen nach Andermatt, rund 5 km
        let line = [8.5886, 46.6656, 8.5939, 46.6364];
        let tiles = tiles_along(&line, 10, 16, 500.0);
        let tiles = tiles.as_chunks::<3>().0;
        // Mit der Mercator-Formel in Metern nachgerechnet: die Kachel mit dem Start
        assert!(tiles.contains(&[16, 34_331, 23_139]), "{:?}", &tiles[tiles.len() - 5..]);
        assert_eq!(tiles.iter().filter(|t| t[0] == 10).count(), 1);
        assert!((40..90).contains(&tiles.len()), "{}", tiles.len());
        assert!(tiles.windows(2).all(|w| w[0] < w[1]), "doppelt oder ungeordnet");
        assert!(tiles_along(&[], 10, 16, 500.0).is_empty());
    }
}
