//! Linien: vereinfachen, gleichmässig abtasten und als kurze Zeichenkette schreiben.

use crate::{distance_m, foot};
use wasm_bindgen::prelude::*;

pub type Point = [f64; 2];

/// Vereinfacht eine Linie auf `tolerance_m` genau und kodiert sie, wie `dekodiere` in der Web-App sie liest.
#[wasm_bindgen]
pub fn encode_line(lonlat: &[f64], tolerance_m: f64) -> String {
    encode(&simplify(lonlat.as_chunks().0, tolerance_m))
}

/// Höhen an `count` gleichmässig verteilten Stellen eines Profils.
#[wasm_bindgen]
pub fn even_heights(dist_m: &[f64], height_m: &[f64], count: usize) -> Vec<f64> {
    if dist_m.len() < 2 || dist_m.len() != height_m.len() || count < 2 {
        return Vec::new();
    }
    evenly(dist_m, height_m, count)
}

/// Anteil einer Strecke, den man zweimal geht, von 0 bis 1. Ein reiner Hin- und Rückweg ergibt 1.
#[wasm_bindgen]
pub fn walked_twice(lonlat: &[f64]) -> f64 {
    const STEP_M: f64 = 25.0;
    /// So nah liegen Hin- und Rückweg auf derselben Strasse höchstens beieinander.
    const NEAR_M: f64 = 25.0;
    /// So weit vorher oder nachher zählt eine Stelle nicht als zweites Mal.
    const APART: usize = 8;
    let points = sample(lonlat.as_chunks().0, STEP_M);
    let again = |(i, p): (usize, &Point)| {
        points
            .iter()
            .enumerate()
            .any(|(j, q)| i.abs_diff(j) > APART && distance_m(p[0], p[1], q[0], q[1]) < NEAR_M)
    };
    points.iter().enumerate().filter(|&v| again(v)).count() as f64 / points.len().max(1) as f64
}

/// Lässt Punkte weg, die weniger als `tolerance_m` neben der vereinfachten Linie liegen (Douglas-Peucker).
pub fn simplify(line: &[Point], tolerance_m: f64) -> Vec<Point> {
    if line.len() < 3 {
        return line.to_vec();
    }
    let mut keep = vec![false; line.len()];
    (keep[0], keep[line.len() - 1]) = (true, true);
    let mut open = vec![(0, line.len() - 1)];
    while let Some((from, to)) = open.pop() {
        let farthest = (from + 1..to)
            .map(|i| (i, foot(line[i], line[from], line[to]).1))
            .max_by(|a, b| a.1.total_cmp(&b.1));
        if let Some((i, _)) = farthest.filter(|f| f.1 > tolerance_m) {
            keep[i] = true;
            open.extend([(from, i), (i, to)]);
        }
    }
    line.iter().zip(keep).filter(|(_, k)| *k).map(|(p, _)| *p).collect()
}

/// «Encoded Polyline» mit fünf Nachkommastellen: die Schritte von Punkt zu Punkt als lesbare Zeichen.
pub fn encode(line: &[Point]) -> String {
    let mut text = String::new();
    let mut before = [0i64; 2];
    for p in line {
        let now = [(p[1] * 1e5).round() as i64, (p[0] * 1e5).round() as i64];
        for i in 0..2 {
            let step = now[i] - before[i];
            let mut rest = if step < 0 { !(step << 1) } else { step << 1 } as u64;
            while rest >= 0x20 {
                text.push(((0x20 | (rest & 0x1f)) as u8 + 63) as char);
                rest >>= 5;
            }
            text.push((rest as u8 + 63) as char);
        }
        before = now;
    }
    text
}

/// Punkte alle `step_m` Meter entlang der Linie, Anfang und Ende inbegriffen.
pub fn sample(line: &[Point], step_m: f64) -> Vec<Point> {
    let mut points = Vec::from_iter(line.first().copied());
    let mut rest = step_m;
    for w in line.windows(2) {
        let length = distance_m(w[0][0], w[0][1], w[1][0], w[1][1]);
        let mut at = rest;
        while at <= length {
            let t = at / length;
            points.push([w[0][0] + t * (w[1][0] - w[0][0]), w[0][1] + t * (w[1][1] - w[0][1])]);
            at += step_m;
        }
        rest = at - length;
    }
    points.extend(line.last());
    points
}

/// Werte an `count` gleichmässig verteilten Stellen, dazwischen geradlinig.
pub fn evenly(dist: &[f64], value: &[f64], count: usize) -> Vec<f64> {
    let end = dist[dist.len() - 1];
    let mut i = 0;
    (0..count)
        .map(|n| {
            let d = end * n as f64 / (count - 1) as f64;
            while i + 2 < dist.len() && dist[i + 1] < d {
                i += 1;
            }
            let length = dist[i + 1] - dist[i];
            let t = if length > 0.0 {
                ((d - dist[i]) / length).clamp(0.0, 1.0)
            } else {
                0.0
            };
            value[i] + t * (value[i + 1] - value[i])
        })
        .collect()
}

/// Meter ab Start an jedem Punkt der Linie.
pub fn lengths(line: &[Point]) -> Vec<f64> {
    let mut sum = 0.0;
    let legs = line.windows(2).map(|w| distance_m(w[0][0], w[0][1], w[1][0], w[1][1]));
    let ends = legs.map(|l| {
        sum += l;
        sum
    });
    line.first().map(|_| 0.0).into_iter().chain(ends).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hin_und_zurueck_ist_keine_runde() {
        let square = [7.0, 47.0, 7.03, 47.0, 7.03, 47.02, 7.0, 47.02, 7.0, 47.0];
        // Nur rund um Start und Ziel liegen Anfang und Ende nebeneinander.
        assert!(walked_twice(&square) < 0.01);
        assert!(walked_twice(&[7.0, 47.0, 7.03, 47.0, 7.0, 47.0]) > 0.9);
        // Ein Abstecher von einem Viertel des Umfangs
        let detour = [&square[..], &[6.97, 47.0, 7.0, 47.0]].concat();
        assert!((0.3..0.5).contains(&walked_twice(&detour)), "{}", walked_twice(&detour));
        assert_eq!(walked_twice(&[]), 0.0);
    }

    /// Beispiel aus der Beschreibung des Formats von Google
    #[test]
    fn kodiert_wie_die_vorlage() {
        assert_eq!(
            encode(&[[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]),
            "_p~iF~ps|U_ulLnnqC_mqNvxq`@"
        );
    }

    #[test]
    fn laesst_nur_unwichtige_punkte_weg() {
        // 0.0001° Breite sind 11 m, 0.001° sind 111 m.
        let line = [[8.0, 47.0], [8.01, 47.0001], [8.02, 47.001], [8.03, 47.0]];
        assert_eq!(simplify(&line, 60.0), [line[0], line[2], line[3]]);
        assert_eq!(simplify(&line, 500.0), [line[0], line[3]]);
        // Ein Rundweg darf nicht auf einen Punkt zusammenfallen.
        assert_eq!(simplify(&[line[0], line[2], line[0]], 60.0).len(), 3);
    }

    #[test]
    fn abtasten_ist_gleichmaessig() {
        let p = sample(&[[8.0, 47.0], [8.0, 47.001], [8.0, 47.003]], 100.0);
        assert_eq!(p.len(), 5);
        assert!((p[2][1] - 47.001_798_7).abs() < 1e-6, "{p:?}");
        let (dist, height) = ([0.0, 10.0, 40.0], [100.0, 200.0, 500.0]);
        assert_eq!(evenly(&dist, &height, 5), [100.0, 200.0, 300.0, 400.0, 500.0]);
        assert!(even_heights(&dist, &height[..2], 5).is_empty() && even_heights(&[], &[], 5).is_empty());
    }

    #[test]
    fn laengen_zaehlen_ab_start() {
        let l = lengths(&[[8.0, 46.0], [8.0, 47.0], [8.0, 46.0]]);
        assert!(
            l[0] == 0.0 && (l[1] - 111_195.0).abs() < 1.0 && (l[2] - 222_390.0).abs() < 2.0,
            "{l:?}"
        );
        assert!(lengths(&[]).is_empty());
    }
}
