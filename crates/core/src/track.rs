//! Aufnahmen: aus rohen GPS-Punkten wird eine saubere Strecke mit Zeiten.

use crate::distance_m;
use wasm_bindgen::prelude::*;

/// Ungenauere Punkte kommen meist vom Funkmast und nicht vom GPS.
const WORST_M: f64 = 100.0;
/// So schnell darf sich die geglättete Spur ohne Widerstand bewegen, in m/s. Höher heisst weniger Glättung.
const WALK: f64 = 1.5;
const CLIMB: f64 = 0.3;
/// Kürzere Schritte sind vom Zittern des GPS nicht zu unterscheiden.
const STEP_M: f64 = 10.0;
/// Wer langsamer ist, macht Pause. Auch steil bergauf geht man schneller.
const REST: f64 = 0.15;
/// Ein Stück ohne Signal: So lange kam nichts, und so weit war man danach weg. Liegen die Punkte einer Datei
/// ohnehin weit auseinander, zählt erst das Fünffache des üblichen Abstands.
const GAP_S: f64 = 60.0;
const GAP_M: f64 = 100.0;

#[wasm_bindgen(getter_with_clone)]
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Track {
    /// Zeit des ersten brauchbaren Punkts in Sekunden, wie sie hereinkam
    pub start: f64,
    /// Länge und Breite abwechselnd
    pub lonlat: Vec<f64>,
    /// Meter ab Start an jedem Punkt
    pub dist: Vec<f64>,
    /// Sekunden ab Start an jedem Punkt, Pausen inbegriffen
    pub seconds: Vec<f64>,
    /// GPS-Höhe an jedem Punkt, leer ohne Angaben
    pub heights: Vec<f64>,
    /// Zeit ohne Pausen
    pub moving_s: f64,
    /// Strecke, auf der das Signal fehlte. Dort zeigt die Linie den direkten Weg.
    pub gap_m: f64,
    /// Anfang und Ende jeder solchen Strecke in Metern ab Start
    pub gaps: Vec<f64>,
}

/// Macht aus rohen Punkten eine Strecke. Pro Punkt fünf Zahlen: Sekunden, Länge, Breite,
/// Genauigkeit in Metern und Höhe (NaN, wenn sie fehlt). Die Reihenfolge ist egal.
#[wasm_bindgen]
pub fn clean_track(fixes: &[f64]) -> Track {
    let mut fixes: Vec<[f64; 5]> = fixes
        .as_chunks()
        .0
        .iter()
        .filter(|f| f[..4].iter().all(|v| v.is_finite()) && (0.0..=WORST_M).contains(&f[3]))
        .copied()
        .collect();
    fixes.sort_by(|a, b| a[0].total_cmp(&b[0]));
    fixes.dedup_by_key(|f| f[0]);
    let Some(&[start, lon0, lat0, ..]) = fixes.first() else {
        return Track::default();
    };

    // Auf der Ebene um den Start. Das Glätten braucht nur kleine Abstände, gemessen wird später richtig.
    const DEGREE: f64 = 111_195.0;
    let width = DEGREE * lat0.to_radians().cos();
    let column = |f: &dyn Fn(&[f64; 5]) -> f64| -> Vec<f64> { fixes.iter().map(f).collect() };
    let time = column(&|f| f[0]);
    // Manche Geräte melden 0 Meter Genauigkeit.
    let sigma = column(&|f| f[3].max(3.0));
    let x = smooth(&time, &column(&|f| (f[1] - lon0) * width), &sigma, WALK);
    let y = smooth(&time, &column(&|f| (f[2] - lat0) * DEGREE), &sigma, WALK);
    let height = smooth(&time, &column(&|f| f[4]), &sigma, CLIMB);
    let place = |i: usize| [lon0 + x[i] / width, lat0 + y[i] / DEGREE];
    let between = |a: usize, b: usize| {
        let (p, q) = (place(a), place(b));
        distance_m(p[0], p[1], q[0], q[1])
    };

    let last = fixes.len() - 1;
    let mut steps: Vec<f64> = time.windows(2).map(|w| w[1] - w[0]).collect();
    steps.sort_by(f64::total_cmp);
    let silence = steps.get(steps.len() / 2).map_or(GAP_S, |usual| GAP_S.max(5.0 * usual));
    let mut track = Track {
        start,
        ..Track::default()
    };
    let mut kept = 0;
    for i in 0..=last {
        let (length, duration) = (between(kept, i), time[i] - time[kept]);
        let gap = i > 0 && time[i] - time[i - 1] > silence && between(i - 1, i) > GAP_M;
        if i > 0 && i < last && !gap && length < sigma[i].max(STEP_M) {
            continue;
        }
        let [lon, lat] = place(i);
        track.lonlat.extend([lon, lat]);
        let before = *track.dist.last().unwrap_or(&0.0);
        track.dist.push(before + length);
        if gap {
            track.gap_m += length;
            track.gaps.extend([before, before + length]);
        }
        track.seconds.push(time[i] - start);
        track.heights.extend(height.get(i));
        // Nach einer Pause zählen nur die paar Schritte danach.
        track.moving_s += if length < REST * duration { length } else { duration };
        kept = i;
    }
    track
}

/// Ersetzt die Höhen in jeder Lücke durch eine gerade Verbindung. Der direkte Weg führt sonst über Berge,
/// auf denen niemand war.
#[wasm_bindgen]
pub fn bridge(dist: &[f64], heights: &[f64], gaps: &[f64]) -> Vec<f64> {
    let mut result = heights.to_vec();
    for &[from, to] in gaps.as_chunks().0 {
        let a = dist.partition_point(|&d| d <= from).saturating_sub(1);
        let b = dist.partition_point(|&d| d < to).min(dist.len().saturating_sub(1));
        for i in a + 1..b {
            let share = (dist[i] - dist[a]) / (dist[b] - dist[a]);
            result[i] = heights[a] + share * (heights[b] - heights[a]);
        }
    }
    result
}

/// Glättet eine Messreihe vorwärts und rückwärts (Kalman-Filter mit Rauch-Tung-Striebel).
/// Genaue Werte ziehen stärker, Ausreisser schwächer. Bei NaN fehlt die Messung. Leer, wenn alle fehlen.
fn smooth(time: &[f64], value: &[f64], sigma: &[f64], speed: f64) -> Vec<f64> {
    let Some(first) = value.iter().position(|v| v.is_finite()) else {
        return Vec::new();
    };
    let (mut x, mut p) = (value[first], sigma[first].powi(2));
    let mut states = Vec::with_capacity(value.len());
    for i in 0..value.len() {
        let drift = if i > 0 {
            (speed * (time[i] - time[i - 1])).powi(2)
        } else {
            0.0
        };
        p += drift;
        if value[i].is_finite() {
            let miss = value[i] - x;
            // Liegt ein Punkt mehr als drei Standardabweichungen daneben, gilt er als entsprechend ungenau.
            let noise = sigma[i].powi(2).max(miss * miss / 9.0 - p);
            let gain = p / (p + noise);
            x += gain * miss;
            p *= 1.0 - gain;
        }
        states.push((x, p, drift));
    }
    let mut result: Vec<f64> = states.iter().map(|s| s.0).collect();
    for i in (0..states.len() - 1).rev() {
        let (_, p, _) = states[i];
        result[i] += p / (p + states[i + 1].2) * (result[i + 1] - result[i]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Gleichmässig verteiltes Rauschen von -1 bis 1, bei jedem Lauf dasselbe
    fn noise(seed: &mut u64) -> f64 {
        *seed = seed
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (*seed >> 33) as f64 / (1u64 << 30) as f64 - 1.0
    }

    /// Geht mit 1.2 m/s nach Norden, `rest` Sekunden Pause nach der Hälfte. Jede Sekunde ein Punkt mit Rauschen.
    fn walk(seconds: usize, rest: usize, noise_m: f64) -> Vec<[f64; 5]> {
        let mut seed = 7;
        (0..seconds + rest)
            .map(|t| {
                let walked = if t < seconds / 2 {
                    t
                } else {
                    t.saturating_sub(rest).max(seconds / 2)
                };
                let north = 47.0 + (walked as f64 * 1.2 + noise_m * noise(&mut seed)) / 111_195.0;
                let east = 8.0 + noise_m * noise(&mut seed) / 75_834.0;
                [
                    1000.0 + t as f64,
                    east,
                    north,
                    noise_m.max(4.0),
                    500.0 + walked as f64 * 0.1,
                ]
            })
            .collect()
    }

    fn length(t: &Track) -> f64 {
        *t.dist.last().unwrap()
    }

    #[test]
    fn rauschen_verlaengert_die_strecke_kaum() {
        // Eine Stunde, 4320 m
        for noise_m in [0.0, 5.0, 12.0] {
            let t = clean_track(walk(3600, 0, noise_m).as_flattened());
            assert!((length(&t) / 4320.0 - 1.0).abs() < 0.05, "{noise_m}: {}", length(&t));
            assert!((t.moving_s - 3599.0).abs() < 60.0, "{}", t.moving_s);
            assert!((t.heights.last().unwrap() - 860.0).abs() < 5.0 && t.gap_m == 0.0);
            assert!(t.lonlat.len() == 2 * t.dist.len() && t.dist.len() == t.seconds.len());
        }
    }

    #[test]
    fn eine_pause_ist_keine_strecke() {
        let t = clean_track(walk(3600, 1800, 8.0).as_flattened());
        assert!((length(&t) / 4320.0 - 1.0).abs() < 0.05, "{}", length(&t));
        assert!((t.moving_s - 3600.0).abs() < 180.0, "{}", t.moving_s);
        assert_eq!(*t.seconds.last().unwrap(), 5399.0);
    }

    #[test]
    fn ein_sprung_zaehlt_nicht() {
        let mut fixes = walk(600, 0, 4.0);
        let clean = length(&clean_track(fixes.as_flattened()));
        for fix in &mut fixes[300..303] {
            fix[1] += 0.006; // 450 m daneben, angeblich genau
        }
        fixes[400][3] = 900.0; // Funkmast
        fixes[400][2] += 0.02;
        let jump = length(&clean_track(fixes.as_flattened()));
        assert!((jump - clean).abs() < 80.0, "{clean} {jump}");
    }

    #[test]
    fn eine_luecke_wird_gemeldet() {
        let mut fixes = walk(1200, 0, 3.0);
        fixes.drain(400..900);
        let t = clean_track(fixes.as_flattened());
        assert!((t.gap_m - 600.0).abs() < 20.0, "{}", t.gap_m);
        assert!((length(&t) / 1440.0 - 1.0).abs() < 0.05);
        assert!((t.gaps[0] - 480.0).abs() < 30.0 && (t.gaps[1] - t.gaps[0] - t.gap_m).abs() < 1e-9);
    }

    #[test]
    fn wenige_punkte_sind_keine_luecke() {
        let sparse: Vec<_> = walk(3000, 0, 3.0).into_iter().step_by(90).collect();
        assert_eq!(clean_track(sparse.as_flattened()).gap_m, 0.0);
    }

    #[test]
    fn hoehen_in_einer_luecke() {
        let dist = [0.0, 100.0, 200.0, 300.0, 400.0];
        let heights = [500.0, 510.0, 900.0, 530.0, 540.0];
        assert_eq!(
            bridge(&dist, &heights, &[120.0, 290.0]),
            [500.0, 510.0, 520.0, 530.0, 540.0]
        );
        assert_eq!(bridge(&dist, &heights, &[]), heights);
        // Bis ganz ans Ende, auch wenn die Lücke gerundet darüber hinausgeht
        assert_eq!(bridge(&dist, &heights, &[90.0, 401.0])[1..4], [510.0, 520.0, 530.0]);
    }

    #[test]
    fn reihenfolge_und_doppelte_sind_egal() {
        let fixes = walk(300, 0, 5.0);
        let mut mixed = [&fixes[100..], &fixes[..200]].concat();
        mixed.push([f64::NAN, 8.0, 47.0, 5.0, 0.0]);
        assert_eq!(clean_track(mixed.as_flattened()), clean_track(fixes.as_flattened()));
    }

    #[test]
    fn wenig_oder_nichts() {
        assert_eq!(clean_track(&[]), Track::default());
        let one = clean_track(&[5.0, 8.0, 47.0, 5.0, f64::NAN]);
        assert!(one.dist == [0.0] && one.heights.is_empty());
        // Ohne die erste Höhe gilt dort die nächste bekannte.
        let some = clean_track(&[0.0, 8.0, 47.0, 5.0, f64::NAN, 60.0, 8.001, 47.0, 5.0, 700.0]);
        assert_eq!(some.heights, [700.0, 700.0]);
    }
}
