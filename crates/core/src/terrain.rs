//! Höhenprofile aus Geländekacheln, für Gegenden ohne Höhendienst.

use crate::line::{Point, lengths, simplify};
use std::collections::HashMap;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

/// Geländekacheln einer Kartenstufe, die Höhe steckt in den Farben («Terrarium»).
#[wasm_bindgen]
pub struct Terrain {
    zoom: u32,
    size: usize,
    tiles: HashMap<(u32, u32), Vec<f32>>,
}

#[wasm_bindgen]
impl Terrain {
    /// `size` ist die Breite einer Kachel in Pixeln.
    #[wasm_bindgen(constructor)]
    pub fn new(zoom: u32, size: usize) -> Terrain {
        Terrain {
            zoom,
            size,
            tiles: HashMap::new(),
        }
    }

    /// Eine Kachel als RGBA. Mit der falschen Grösse zählt sie als nicht geladen.
    pub fn add(&mut self, x: u32, y: u32, rgba: &[u8]) {
        if rgba.len() == self.size * self.size * 4 {
            let heights = rgba
                .as_chunks::<4>()
                .0
                .iter()
                .map(|&[r, g, b, _]| (f64::from(r) * 256.0 + f64::from(g) + f64::from(b) / 256.0 - 32768.0) as f32);
            self.tiles.insert((x, y), heights.collect());
        }
    }

    /// Distanz ab Start und Höhe abwechselnd, an `count` Stellen in gleichen Abständen.
    /// Leer, wenn unterwegs eine Kachel fehlt.
    pub fn profile(&self, lonlat: &[f64], count: usize) -> Vec<f64> {
        let line = simplify(lonlat.as_chunks::<2>().0, 4.0);
        let dist = lengths(&line);
        let total = dist.last().copied().unwrap_or(0.0);
        if total <= 0.0 || count < 2 {
            return Vec::new();
        }
        let mut result = Vec::with_capacity(count * 2);
        let mut i = 1;
        for k in 0..count {
            let at = total * k as f64 / (count - 1) as f64;
            while i < dist.len() - 1 && dist[i] < at {
                i += 1;
            }
            let t = ((at - dist[i - 1]) / (dist[i] - dist[i - 1]).max(1e-9)).clamp(0.0, 1.0);
            let (a, b) = (line[i - 1], line[i]);
            match self.height([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) {
                Some(height) => result.extend([at, height]),
                None => return Vec::new(),
            }
        }
        result
    }
}

impl Terrain {
    /// Zwischen den vier nächsten Pixeln gemittelt, auch über den Rand einer Kachel hinweg
    fn height(&self, [lon, lat]: Point) -> Option<f64> {
        let size = self.size as f64;
        let scale = f64::from(1u32 << self.zoom) * size;
        let x = (lon + 180.0) / 360.0 * scale - 0.5;
        let y = (1.0 - lat.to_radians().tan().asinh() / PI) / 2.0 * scale - 0.5;
        let pixel = |px: f64, py: f64| {
            let tile = self.tiles.get(&((px / size) as u32, (py / size) as u32))?;
            Some(f64::from(tile[(py % size) as usize * self.size + (px % size) as usize]))
        };
        let (x0, y0) = (x.floor(), y.floor());
        let (tx, ty) = (x - x0, y - y0);
        let nearest = pixel((x + 0.5).floor(), (y + 0.5).floor())?;
        // Am Rand der geladenen Kacheln genügt der nächste Pixel.
        let or = |v: Option<f64>| v.unwrap_or(nearest);
        let top = or(pixel(x0, y0)) * (1.0 - tx) + or(pixel(x0 + 1.0, y0)) * tx;
        let bottom = or(pixel(x0, y0 + 1.0)) * (1.0 - tx) + or(pixel(x0 + 1.0, y0 + 1.0)) * tx;
        Some(top * (1.0 - ty) + bottom * ty)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Vier Pixel breite Kacheln, deren Höhe nach Osten pro Pixel um 10 m steigt
    fn hang(x: u32) -> Vec<u8> {
        (0..16)
            .flat_map(|i| {
                let height = 32768 + (x * 4 + i % 4) * 10;
                [(height / 256) as u8, (height % 256) as u8, 0, 255]
            })
            .collect()
    }

    #[test]
    fn steigt_auch_ueber_den_kachelrand_gleichmaessig() {
        // Stufe 3: Eine Kachel ist 45° breit, ein Pixel 11.25°. Die Linie bleibt in Zeile 3.
        let mut t = Terrain::new(3, 4);
        t.add(4, 3, &hang(4));
        t.add(5, 3, &hang(5));
        let p = t.profile(&[11.25, 20.0, 78.75, 20.0], 7);
        let heights: Vec<f64> = p.as_chunks::<2>().0.iter().map(|s| s[1]).collect();
        assert_eq!(heights.len(), 7);
        assert!(
            heights.windows(2).all(|h| (h[1] - h[0] - 10.0).abs() < 0.01),
            "{heights:?}"
        );
        assert!((heights[0] - 165.0).abs() < 0.01, "{heights:?}");
        // Weiter östlich fehlt die Kachel.
        assert!(t.profile(&[11.25, 20.0, 100.0, 20.0], 7).is_empty());
        assert!(t.profile(&[11.25, 20.0], 7).is_empty());
    }
}
