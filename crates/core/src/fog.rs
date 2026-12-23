//! Der Nebel der Spiel-Karte: Er liegt über allem und lichtet sich dort, wo man war.

use crate::{distance_m, to_lv95};
use std::collections::HashSet;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

const SIZE: usize = 256;
/// So weit sieht man neben dem Weg, in Metern
const SIGHT_M: f64 = 1000.0;
/// Auf der Übersicht wäre ein Kilometer kleiner als ein Pixel.
const SIGHT_PX: f64 = 20.0;
const EQUATOR_M: f64 = 40_075_016.7;

#[wasm_bindgen]
pub struct Fog {
    lonlat: Vec<f64>,
    starts: Vec<u32>,
    /// Dieselben Linien in Weltkoordinaten von 0 bis 1
    lines: Vec<Vec<[f64; 2]>>,
}

#[wasm_bindgen]
impl Fog {
    /// `lonlat` sind alle Linien hintereinander, `starts` die Nummer des ersten Punkts jeder Linie.
    #[wasm_bindgen(constructor)]
    pub fn new(lonlat: &[f64], starts: &[u32]) -> Fog {
        let points = lonlat.as_chunks::<2>().0;
        let lines = starts.iter().enumerate().map(|(i, &from)| {
            let to = starts.get(i + 1).map_or(points.len(), |&n| n as usize);
            points
                .get(from as usize..to)
                .unwrap_or_default()
                .iter()
                .map(world)
                .collect()
        });
        Fog {
            lines: lines.collect(),
            lonlat: lonlat.to_vec(),
            starts: starts.to_vec(),
        }
    }

    /// Eine Kachel mit 256 × 256 Pixeln als RGBA
    pub fn tile(&self, z: u32, x: u32, y: u32) -> Vec<u8> {
        let scale = SIZE as f64 * 2f64.powi(z as i32);
        let (left, top) = (x as f64 * SIZE as f64, y as f64 * SIZE as f64);
        let lat = (PI * (1.0 - 2.0 * (top + 128.0) / scale)).sinh().atan();
        let sight = (SIGHT_M / (EQUATOR_M * lat.cos() / scale)).max(SIGHT_PX);
        // Hinter dem ausgefransten Rand ändert sich nichts mehr.
        let reach = sight * 1.5;

        let mut near = vec![f32::MAX; SIZE * SIZE];
        let mut clear = |[ax, ay]: [f64; 2], [bx, by]: [f64; 2]| {
            let range = |a: f64, b: f64| {
                let from = (a.min(b) - reach).max(0.0) as usize;
                let to = (a.max(b) + reach).clamp(0.0, SIZE as f64) as usize;
                from..to
            };
            let (dx, dy) = (bx - ax, by - ay);
            let square = (dx * dx + dy * dy).max(1e-9);
            for row in range(ay, by) {
                for column in range(ax, bx) {
                    let (px, py) = (column as f64 + 0.5 - ax, row as f64 + 0.5 - ay);
                    let t = ((px * dx + py * dy) / square).clamp(0.0, 1.0);
                    let away = (px - t * dx).powi(2) + (py - t * dy).powi(2);
                    let cell = &mut near[row * SIZE + column];
                    *cell = cell.min(away as f32);
                }
            }
        };
        for line in &self.lines {
            let mut points = line
                .iter()
                .map(|p| [p[0] * scale - left, p[1] * scale - top])
                .peekable();
            let Some(mut last) = points.next() else { continue };
            // Ein einzelner Ort ist ein Stück ohne Länge.
            if points.peek().is_none() {
                clear(last, last);
            }
            while let Some(p) = points.next() {
                // Auf der Übersicht liegen hunderte Punkte im selben Pixel. Was man nicht sieht, kostet nur Zeit.
                if points.peek().is_none() || (p[0] - last[0]).hypot(p[1] - last[1]) > sight / 8.0 {
                    clear(last, p);
                    last = p;
                }
            }
        }

        let mut pixels = Vec::with_capacity(SIZE * SIZE * 4);
        for (i, away) in near.iter().enumerate() {
            let (px, py) = (left + (i % SIZE) as f64, top + (i / SIZE) as f64);
            // Verdoppelte Grössen: So teilen sich benachbarte Kartenstufen dieselben Wolken, sonst sieht man die Naht.
            let cloud = [(256.0, 1.0), (128.0, 2.0), (64.0, 2.0), (32.0, 1.0)]
                .iter()
                .map(|(size, weight)| weight / 6.0 * noise(px / size, py / size))
                .sum::<f64>();
            let edge = (away.sqrt() as f64 / sight - 0.65 - 0.5 * cloud) / 0.35;
            let cover = edge.clamp(0.0, 1.0);
            let cover = cover * cover * (3.0 - 2.0 * cover);
            let light = 228.0 + 14.0 * cloud;
            pixels.extend([
                light as u8,
                (light + 4.0) as u8,
                (light + 7.0) as u8,
                (cover * (130.0 + 80.0 * cloud)) as u8,
            ]);
        }
        pixels
    }

    /// Zahl der Kilometerquadrate der Landeskarte, durch die der Weg führt
    pub fn squares(&self) -> u32 {
        let points = self.lonlat.as_chunks::<2>().0;
        let mut dense = Vec::new();
        for (i, p) in points.iter().enumerate() {
            if i > 0 && self.starts.binary_search(&(i as u32)).is_err() {
                let q = points[i - 1];
                let steps = (distance_m(q[0], q[1], p[0], p[1]) / 50.0).ceil().max(1.0);
                for k in 1..steps as u32 {
                    let t = k as f64 / steps;
                    dense.extend([q[0] + t * (p[0] - q[0]), q[1] + t * (p[1] - q[1])]);
                }
            }
            dense.extend(p);
        }
        let cells: HashSet<(i32, i32)> = to_lv95(&dense)
            .as_chunks::<2>()
            .0
            .iter()
            .map(|p| ((p[0] / 1000.0).floor() as i32, (p[1] / 1000.0).floor() as i32))
            .collect();
        cells.len() as u32
    }
}

fn world(p: &[f64; 2]) -> [f64; 2] {
    let y = p[1].to_radians().tan().asinh() / PI;
    [(p[0] + 180.0) / 360.0, (1.0 - y) / 2.0]
}

/// Weiches Rauschen von 0 bis 1. Es hängt nur vom Ort ab, darum passen benachbarte Kacheln zusammen.
fn noise(x: f64, y: f64) -> f64 {
    let corner = |dx: f64, dy: f64| {
        let mut h = ((x.floor() + dx) as i64 as u32).wrapping_mul(0x9E37_79B1)
            ^ ((y.floor() + dy) as i64 as u32).wrapping_mul(0x85EB_CA77);
        h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
        h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
        (h ^ (h >> 15)) as f64 / u32::MAX as f64
    };
    let ease = |t: f64| t * t * (3.0 - 2.0 * t);
    let (u, v) = (ease(x - x.floor()), ease(y - y.floor()));
    let above = corner(0.0, 0.0) * (1.0 - u) + corner(1.0, 0.0) * u;
    let below = corner(0.0, 1.0) * (1.0 - u) + corner(1.0, 1.0) * u;
    above * (1.0 - v) + below * v
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Deckkraft an einer Stelle
    fn cover(fog: &Fog, z: u32, lon: f64, lat: f64) -> u8 {
        let [x, y] = world(&[lon, lat]).map(|v| v * 2f64.powi(z as i32));
        let pixel = |v: f64| ((v.fract()) * SIZE as f64) as usize;
        fog.tile(z, x as u32, y as u32)[(pixel(y) * SIZE + pixel(x)) * 4 + 3]
    }

    #[test]
    fn lichtet_sich_nur_wo_man_war() {
        // Eine Linie von Göschenen nach Andermatt und ein einzelner Ort bei Bern
        let fog = Fog::new(&[8.588, 46.666, 8.594, 46.636, 7.45, 46.95], &[0, 2]);
        for z in [7, 10, 13] {
            assert_eq!(cover(&fog, z, 8.591, 46.651), 0, "auf dem Weg, Stufe {z}");
            assert_eq!(cover(&fog, z, 7.45, 46.95), 0, "am Ort, Stufe {z}");
            assert!(cover(&fog, z, 8.3, 46.8) > 140, "zwischen den Linien, Stufe {z}");
        }
        assert!(cover(&fog, 13, 8.591 + 0.03, 46.651) > 140, "2,3 km daneben");
        assert!(cover(&Fog::new(&[], &[]), 8, 8.0, 47.0) > 140);
    }

    #[test]
    fn kacheln_passen_zusammen() {
        let edge = world(&[8.59, 46.65]);
        let x = (edge[0] * 4096.0).round() / 4096.0;
        let lon = x * 360.0 - 180.0;
        let fog = Fog::new(&[lon, 46.65], &[0]);
        let (column, row) = ((x * 4096.0) as u32, (edge[1] * 4096.0) as u32);
        let (left, right) = (fog.tile(12, column - 1, row), fog.tile(12, column, row));
        for line in 0..SIZE {
            let a = left[(line * SIZE + SIZE - 1) * 4 + 3] as i32;
            let b = right[line * SIZE * 4 + 3] as i32;
            assert!((a - b).abs() < 24, "Zeile {line}: {a} {b}");
        }
    }

    #[test]
    fn kilometerquadrate() {
        let count = |lonlat: &[f64], starts: &[u32]| Fog::new(lonlat, starts).squares();
        assert_eq!(count(&[], &[]), 0);
        assert_eq!(count(&[7.45, 46.95], &[0]), 1);
        // 10 km nach Osten kreuzen 10 oder 11 Quadrate, auch mit nur zwei Punkten.
        let east = count(&[7.45, 46.952, 7.45 + 10.0 / 76.0, 46.952], &[0]);
        assert!((10..=13).contains(&east), "{east}");
        // Zwischen zwei Linien war man nicht.
        assert_eq!(count(&[7.45, 46.952, 7.45 + 10.0 / 76.0, 46.952], &[0, 1]), 2);
    }
}
