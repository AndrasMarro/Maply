//! Rechenkern von Maply. Läuft als WebAssembly im Browser.

pub mod fog;
pub mod gpx;
pub mod klang;
pub mod line;
pub mod paths;
pub mod terrain;
pub mod tiles;
pub mod tips;
pub mod track;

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

/// Zählt jeden Höhenmeter. Verrauschtes GPS braucht vorher `clean_track`.
pub fn stats(dist_m: &[f64], height_m: &[f64]) -> Result<TourStats, &'static str> {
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

/// Orte an einer Linie, in der Reihenfolge des Wegs. Gibt pro Ort drei Zahlen zurück:
/// seine Nummer, die Meter ab Start und den Abstand zur Linie. Weiter als `max_m` entfernte fehlen.
#[wasm_bindgen]
pub fn along(line: &[f64], lonlat: &[f64], max_m: f64) -> Vec<f64> {
    let line = line.as_chunks::<2>().0;
    let mut start = 0.0;
    let legs: Vec<_> = line
        .windows(2)
        .map(|w| {
            let length = distance_m(w[0][0], w[0][1], w[1][0], w[1][1]);
            start += length;
            (w[0], w[1], start - length, length)
        })
        .collect();
    // Die meisten Orte der Schweiz liegen weit weg vom Weg, die muss man nicht mit jedem Stück vergleichen.
    let range = |axis: usize| {
        line.iter().fold((f64::MAX, f64::MIN), |(low, high), p| {
            (low.min(p[axis]), high.max(p[axis]))
        })
    };
    let ((west, east), (south, north)) = (range(0), range(1));
    let near = |p: &[f64; 2]| {
        let (dy, dx) = (max_m / DEGREE, max_m / (DEGREE * p[1].to_radians().cos()));
        (west - dx..=east + dx).contains(&p[0]) && (south - dy..=north + dy).contains(&p[1])
    };
    let mut hits: Vec<[f64; 3]> = lonlat
        .as_chunks::<2>()
        .0
        .iter()
        .enumerate()
        .filter(|(_, p)| near(p))
        .filter_map(|(i, &p)| {
            legs.iter()
                .map(|&(a, b, start, length)| {
                    let (t, away) = foot(p, a, b);
                    [i as f64, start + t * length, away]
                })
                .min_by(|x, y| x[2].total_cmp(&y[2]))
                .filter(|hit| hit[2] <= max_m)
        })
        .collect();
    hits.sort_by(|x, y| x[1].total_cmp(&y[1]));
    hits.into_flattened()
}

/// Meter pro Breitengrad
const DEGREE: f64 = 111_195.0;

/// Lotfusspunkt von `p` auf der Strecke von `a` nach `b`: Anteil von 0 bis 1 und Abstand in Metern.
/// Rechnet auf der Ebene um `p`, das genügt für ein paar Kilometer.
pub fn foot(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> (f64, f64) {
    let flat = |q: [f64; 2]| ((q[0] - p[0]) * DEGREE * p[1].to_radians().cos(), (q[1] - p[1]) * DEGREE);
    let ((ax, ay), (bx, by)) = (flat(a), flat(b));
    let (dx, dy) = (bx - ax, by - ay);
    let square = dx * dx + dy * dy;
    let t = if square > 0.0 {
        (-(ax * dx + ay * dy) / square).clamp(0.0, 1.0)
    } else {
        0.0
    };
    (t, (ax + t * dx).hypot(ay + t * dy))
}

/// Länge und Breite in Schweizer Landeskoordinaten LV95, auf rund einen Meter genau.
/// Näherungsformeln von swisstopo.
#[wasm_bindgen]
pub fn to_lv95(lonlat: &[f64]) -> Vec<f64> {
    lonlat
        .as_chunks::<2>()
        .0
        .iter()
        .flat_map(|&[lon, lat]| {
            let (l, p) = ((lon * 3600.0 - 26_782.5) / 1e4, (lat * 3600.0 - 169_028.66) / 1e4);
            [
                2_600_072.37 + 211_455.93 * l - 10_938.51 * l * p - 0.36 * l * p * p - 44.54 * l.powi(3),
                1_200_147.07 + 308_807.95 * p + 3_745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p
                    + 119.79 * p.powi(3),
            ]
        })
        .collect()
}

/// Umkehrung von `to_lv95` nach den Näherungsformeln von swisstopo, auf rund einen Meter genau
pub fn to_wgs84(east: f64, north: f64) -> (f64, f64) {
    let (y, x) = ((east - 2_600_000.0) / 1e6, (north - 1_200_000.0) / 1e6);
    let lon = 2.677_909_4 + 4.728_982 * y + 0.791_484 * y * x + 0.1306 * y * x * x - 0.0436 * y.powi(3);
    let lat =
        16.902_389_2 + 3.238_272 * x - 0.270_978 * y * y - 0.002_528 * x * x - 0.0447 * y * y * x - 0.0140 * x.powi(3);
    (lon * 100.0 / 36.0, lat * 100.0 / 36.0)
}

/// Zieht zufällig eine Ausflugsidee: einen Höhepunkt und Orte in seiner Nähe, in kurzer Reihenfolge.
///
/// - `lonlat`: Länge und Breite aller Orte abwechselnd
/// - `weight`: Wie gern ein Ort gezogen wird, 0 schliesst ihn aus
/// - `kind`: Art des Orts. Gemischte Ausflüge werden bevorzugt
/// - `area`: Länge, Breite, kleinster und grösster Abstand des Höhepunkts in Metern. Leer heisst überall
/// - `radius_m`: So weit dürfen die weiteren Orte vom Höhepunkt weg sein
/// - `random`: Eine Zufallszahl von 0 bis 1 pro Ort, sie bestimmt auch die Anzahl
///
/// Gibt die Nummern der Orte zurück. Ohne passenden Höhepunkt ist die Liste leer.
#[wasm_bindgen]
pub fn draw_trip(lonlat: &[f64], weight: &[f64], kind: &[u8], area: &[f64], radius_m: f64, random: &[f64]) -> Vec<u32> {
    let points = lonlat.as_chunks::<2>().0;
    let gap = |a: usize, b: usize| distance_m(points[a][0], points[a][1], points[b][0], points[b][1]);
    let count = points.len().min(weight.len()).min(kind.len());
    let mut trip: Vec<usize> = Vec::new();

    for &r in random {
        let options: Vec<(usize, f64)> = (0..count)
            .filter(|&i| weight[i] > 0.0)
            .filter_map(|i| match trip.first() {
                None => {
                    let fits = match *area {
                        [lon, lat, min, max] => (min..=max).contains(&distance_m(lon, lat, points[i][0], points[i][1])),
                        _ => true,
                    };
                    fits.then_some((i, weight[i]))
                }
                Some(&main) => {
                    // Näher als 150 m ist meist derselbe Ort noch einmal, etwa ein Turm der Burg.
                    let fits = gap(main, i) <= radius_m && trip.iter().all(|&t| gap(t, i) >= 150.0);
                    let known = trip.iter().any(|&t| kind[t] == kind[i]);
                    fits.then_some((i, weight[i] * if known { 0.3 } else { 1.0 }))
                }
            })
            .collect();
        match pick(&options, r) {
            Some(i) => trip.push(i),
            None => break,
        }
    }
    short_order(&trip, gap).into_iter().map(|i| i as u32).collect()
}

/// Gewichtete Auswahl mit einer Zufallszahl von 0 bis 1.
fn pick(options: &[(usize, f64)], random: f64) -> Option<usize> {
    let mut rest = random * options.iter().map(|o| o.1).sum::<f64>();
    options
        .iter()
        .find(|o| {
            rest -= o.1;
            rest < 0.0
        })
        // Bei 1.0 oder durch Rundung bleibt der letzte.
        .or(options.last())
        .map(|o| o.0)
}

// ponytail: von jedem Start aus immer zum nächsten Ort. Für vier Orte genügt das,
// echte Routen in Phase 3 rechnen mit Wegen statt Luftlinien.
fn short_order(places: &[usize], gap: impl Fn(usize, usize) -> f64) -> Vec<usize> {
    let from = |start: usize| {
        let (mut rest, mut order, mut length) = (places.to_vec(), vec![places[start]], 0.0);
        rest.swap_remove(start);
        while !rest.is_empty() {
            let last = order[order.len() - 1];
            let next = (0..rest.len())
                .min_by(|&a, &b| gap(last, rest[a]).total_cmp(&gap(last, rest[b])))
                .unwrap();
            length += gap(last, rest[next]);
            order.push(rest.swap_remove(next));
        }
        (length, order)
    };
    (0..places.len())
        .map(from)
        .min_by(|a, b| a.0.total_cmp(&b.0))
        .map(|best| best.1)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn landesnetz_hin_und_zurueck() {
        let netz = to_lv95(&[8.590_43, 46.647_12]);
        let (lon, lat) = to_wgs84(netz[0], netz[1]);
        assert!(distance_m(lon, lat, 8.590_43, 46.647_12) < 2.0, "{lon} {lat}");
    }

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

    #[test]
    fn orte_am_weg_in_der_reihenfolge_des_wegs() {
        // Der Weg führt nach Osten und dann nach Norden. 0.001° Breite sind 111 m.
        let line = [8.0, 47.0, 8.02, 47.0, 8.02, 47.02];
        let places = [8.021, 47.01, 8.01, 47.001, 8.01, 47.01, 7.99, 47.0];
        let hits = along(&line, &places, 300.0);
        let (hits, _) = hits.as_chunks::<3>();
        assert_eq!(hits.iter().map(|h| h[0]).collect::<Vec<_>>(), [1.0, 0.0]);
        assert!(
            (hits[0][1] - 758.0).abs() < 2.0 && (hits[0][2] - 111.2).abs() < 0.5,
            "{hits:?}"
        );
        assert!((hits[1][1] - 2629.0).abs() < 5.0, "{hits:?}");
        assert!(along(&[], &places, 300.0).is_empty());
    }

    #[test]
    fn orte_am_weg_fehlen_auch_am_rand_nicht() {
        // Ein Raster rund um den Weg, verglichen mit jedem Stück einzeln
        let line = [8.588, 46.666, 8.594, 46.650, 8.590, 46.636];
        let grid: Vec<f64> = (0..3600)
            .flat_map(|i| [8.57 + (i % 60) as f64 * 0.0007, 46.625 + (i / 60) as f64 * 0.0009])
            .collect();
        let expected = grid.as_chunks::<2>().0.iter().filter(|&&p| {
            let legs = line.as_chunks::<2>().0.windows(2);
            legs.map(|w| foot(p, w[0], w[1]).1).fold(f64::MAX, f64::min) <= 400.0
        });
        assert_eq!(along(&line, &grid, 400.0).len() / 3, expected.count());
    }

    #[test]
    fn landeskoordinaten() {
        // Rechenbeispiel aus der Anleitung von swisstopo: 46° 2' 38.87" N, 8° 43' 49.79" E
        let c = to_lv95(&[8.0 + 43.0 / 60.0 + 49.79 / 3600.0, 46.0 + 2.0 / 60.0 + 38.87 / 3600.0]);
        assert!(
            (c[0] - 2_699_999.76).abs() < 0.1 && (c[1] - 1_099_999.97).abs() < 0.1,
            "{c:?}"
        );
    }

    /// Orte auf einer Linie nach Osten, bei 47° Nord sind 0.01° rund 758 m.
    const LINE: [f64; 12] = [8.0, 47.0, 8.03, 47.0, 8.01, 47.0, 8.02, 47.0, 8.0101, 47.0, 9.0, 47.0];

    #[test]
    fn ausflug_bleibt_in_der_naehe_und_geht_der_reihe_nach() {
        let mut trip = draw_trip(
            &LINE,
            &[1.0; 6],
            &[0, 1, 2, 3, 4, 5],
            &[8.0, 47.0, 0.0, 100.0],
            3000.0,
            &[0.5; 6],
        );
        if trip[0] != 0 {
            trip.reverse();
        }
        // Ort 2 und 4 liegen 8 m auseinander, nur einer davon kommt vor. Ort 5 ist 76 km weg.
        assert!(trip == [0, 2, 3, 1] || trip == [0, 4, 3, 1], "{trip:?}");
    }

    #[test]
    fn ausflug_ohne_passenden_ort_ist_leer() {
        let kinds = [0; 6];
        assert!(draw_trip(&LINE, &[0.0; 6], &kinds, &[], 3000.0, &[0.5]).is_empty());
        assert!(draw_trip(&LINE, &[1.0; 6], &kinds, &[7.0, 46.0, 0.0, 1000.0], 3000.0, &[0.5]).is_empty());
        assert!(draw_trip(&[], &[], &[], &[], 3000.0, &[0.5]).is_empty());
    }

    #[test]
    fn auswahl_folgt_den_gewichten() {
        let options = [(7, 1.0), (8, 0.0), (9, 3.0)];
        assert_eq!(
            [0.0, 0.2, 0.3, 1.0].map(|r| pick(&options, r)),
            [Some(7), Some(7), Some(9), Some(9)]
        );
        assert_eq!(pick(&[], 0.5), None);
    }
}
