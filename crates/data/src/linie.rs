//! Linien verkleinern und als kurze Zeichenkette schreiben.

use maply_core::foot;

pub type Punkt = [f64; 2];

/// Lässt Punkte weg, die weniger als `meter` neben der vereinfachten Linie liegen (Douglas-Peucker).
pub fn vereinfache(linie: &[Punkt], meter: f64) -> Vec<Punkt> {
    if linie.len() < 3 {
        return linie.to_vec();
    }
    let mut bleibt = vec![false; linie.len()];
    (bleibt[0], bleibt[linie.len() - 1]) = (true, true);
    let mut offen = vec![(0, linie.len() - 1)];
    while let Some((von, bis)) = offen.pop() {
        let weiteste = (von + 1..bis)
            .map(|i| (i, foot(linie[i], linie[von], linie[bis]).1))
            .max_by(|a, b| a.1.total_cmp(&b.1));
        if let Some((i, _)) = weiteste.filter(|w| w.1 > meter) {
            bleibt[i] = true;
            offen.extend([(von, i), (i, bis)]);
        }
    }
    linie.iter().zip(bleibt).filter(|(_, b)| *b).map(|(p, _)| *p).collect()
}

/// «Encoded Polyline» mit fünf Nachkommastellen: die Schritte von Punkt zu Punkt als lesbare Zeichen.
pub fn kodiere(linie: &[Punkt]) -> String {
    let mut text = String::new();
    let mut vorher = [0i64; 2];
    for p in linie {
        let jetzt = [(p[1] * 1e5).round() as i64, (p[0] * 1e5).round() as i64];
        for i in 0..2 {
            let schritt = jetzt[i] - vorher[i];
            let mut rest = if schritt < 0 { !(schritt << 1) } else { schritt << 1 } as u64;
            while rest >= 0x20 {
                text.push(((0x20 | (rest & 0x1f)) as u8 + 63) as char);
                rest >>= 5;
            }
            text.push((rest as u8 + 63) as char);
        }
        vorher = jetzt;
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Beispiel aus der Beschreibung des Formats von Google
    #[test]
    fn kodiert_wie_die_vorlage() {
        assert_eq!(
            kodiere(&[[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]),
            "_p~iF~ps|U_ulLnnqC_mqNvxq`@"
        );
    }

    #[test]
    fn laesst_nur_unwichtige_punkte_weg() {
        // 0.0001° Breite sind 11 m, 0.001° sind 111 m.
        let linie = [[8.0, 47.0], [8.01, 47.0001], [8.02, 47.001], [8.03, 47.0]];
        assert_eq!(vereinfache(&linie, 60.0), [linie[0], linie[2], linie[3]]);
        assert_eq!(vereinfache(&linie, 500.0), [linie[0], linie[3]]);
        // Ein Rundweg darf nicht auf einen Punkt zusammenfallen.
        assert_eq!(vereinfache(&[linie[0], linie[2], linie[0]], 60.0).len(), 3);
    }
}
