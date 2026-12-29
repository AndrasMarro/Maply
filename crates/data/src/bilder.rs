//! Ein Bild pro Ort. Es steht schon in den Daten, damit die App es nicht erst suchen muss.

use crate::osm::{Art, Ort};
use maply_core::distance_m;
use std::collections::HashMap;

/// Ein Eintrag aus Wikidata mit Ort und Bild
pub struct Bild {
    pub nummer: String,
    pub lon: f64,
    pub lat: f64,
    /// Dateiname bei Wikimedia Commons
    pub datei: String,
}

/// So nah liegt ein Bild, dessen Name zum Ort passt.
const PASSEND_M: f64 = 80.0;
/// Filialen und Ämter tragen oft die Nummer ihres Hauptsitzes. Dessen Bild gilt nur dort, grosse Seen brauchen etwas Spielraum.
const EIGEN_M: f64 = 20_000.0;
/// So nah zeigt auch ein Bild mit anderem Namen, wie es dort aussieht.
const DANEBEN_M: f64 = 15.0;

/// `T%C3%BCrkenschanzpark_1.jpg` wird zu `Türkenschanzpark 1.jpg`. Zeichnungen, Wappen und Pläne fallen weg.
pub fn datei(adresse: &str) -> Option<String> {
    let mut roh = Vec::new();
    let mut rest = adresse.split(['?', '#']).next()?.bytes();
    while let Some(b) = rest.next() {
        roh.push(if b == b'%' {
            let hex = [rest.next()?, rest.next()?];
            u8::from_str_radix(std::str::from_utf8(&hex).ok()?, 16).ok()?
        } else {
            b
        });
    }
    let name = String::from_utf8(roh).ok()?.replace('_', " ");
    let endung = name.rsplit('.').next()?.to_ascii_lowercase();
    ["jpg", "jpeg", "webp", "tif", "tiff"]
        .contains(&endung.as_str())
        .then_some(name)
}

/// Wörter, die lang genug sind, um etwas auszusagen
fn worte(text: &str) -> Vec<String> {
    text.to_lowercase()
        .replace('ä', "ae")
        .replace('ö', "oe")
        .replace('ü', "ue")
        .replace('ß', "ss")
        .split(|c: char| !c.is_alphabetic())
        .filter(|w| w.chars().count() > 4)
        .map(str::to_owned)
        .collect()
}

/// Das Bild aus dem eigenen Eintrag in Wikidata
pub fn eigene(orte: &mut [Ort], bilder: &[Bild]) {
    let nummern: HashMap<&str, &Bild> = bilder.iter().rev().map(|b| (b.nummer.as_str(), b)).collect();
    for o in orte.iter_mut().filter(|o| o.bild.is_none()) {
        let b = o.wikidata.as_deref().and_then(|q| nummern.get(q));
        o.bild = b
            .filter(|b| distance_m(o.lon, o.lat, b.lon, b.lat) < EIGEN_M)
            .map(|b| b.datei.clone());
    }
}

/// Für alle ohne eigenes Bild das nächste, das zum Namen passt oder direkt daneben entstand
pub fn nahe(orte: &mut [Ort], bilder: &[Bild]) {
    let feld = |lon: f64, lat: f64| ((lon * 1000.0).floor() as i32, (lat * 1000.0).floor() as i32);
    let mut felder: HashMap<(i32, i32), Vec<&Bild>> = HashMap::new();
    for b in bilder {
        felder.entry(feld(b.lon, b.lat)).or_default().push(b);
    }
    for o in orte.iter_mut().filter(|o| o.bild.is_none() && o.art != Art::Wasser) {
        let name = worte(o.name.as_deref().unwrap_or_default());
        let (x, y) = feld(o.lon, o.lat);
        o.bild = (-2..=2)
            .flat_map(|dx| (-1..=1).map(move |dy| (x + dx, y + dy)))
            .filter_map(|f| felder.get(&f))
            .flatten()
            .filter_map(|b| {
                let meter = distance_m(o.lon, o.lat, b.lon, b.lat);
                let passt = meter <= PASSEND_M && worte(&b.datei).iter().any(|w| name.contains(w));
                // Im Haus einer Wirtschaft sind oft auch andere Dinge.
                let daneben = meter <= DANEBEN_M && !matches!(o.art, Art::Wirtschaft | Art::Unterkunft);
                (passt || daneben).then_some((!passt, meter, b))
            })
            .min_by(|a, b| a.0.cmp(&b.0).then(a.1.total_cmp(&b.1)))
            .map(|(_, _, b)| b.datei.clone());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dateinamen() {
        assert_eq!(
            datei("T%C3%BCrkenschanzpark_1.JPG?width=3").as_deref(),
            Some("Türkenschanzpark 1.JPG")
        );
        assert_eq!(datei("Wappen%20Bern.svg"), None);
        assert_eq!(datei("kaputt%ZZ.jpg"), None);
        assert_eq!(datei("ohne Endung"), None);
    }

    #[test]
    fn das_passende_bild_gewinnt() {
        let bild = |nummer: &str, meter: f64, datei: &str| Bild {
            nummer: nummer.into(),
            lon: 8.0,
            lat: 47.0 + meter / 111_200.0,
            datei: datei.into(),
        };
        let bilder = [
            bild("Q1", 5.0, "Dorfplatz.jpg"),
            bild("Q2", 60.0, "Schoenes Türmli Pestsäule.jpg"),
            bild("Q3", 5000.0, "Weit weg.jpg"),
        ];
        let ort = |art, name: Option<&str>, nummer: Option<&str>| {
            let mut o = Ort::neu("n1".into(), art, 8.0, 47.0, "x");
            o.name = name.map(str::to_owned);
            o.wikidata = nummer.map(str::to_owned);
            o
        };
        let mut orte = [
            ort(Art::Denkmal, Some("Pestsäule"), None),
            ort(Art::Denkmal, None, None),
            ort(Art::Denkmal, None, Some("Q3")),
            ort(Art::Wirtschaft, Some("Löwen"), None),
        ];
        eigene(&mut orte, &bilder);
        nahe(&mut orte, &bilder);
        let bilder: Vec<_> = orte.iter().map(|o| o.bild.as_deref().unwrap_or("-")).collect();
        assert_eq!(
            bilder,
            ["Schoenes Türmli Pestsäule.jpg", "Dorfplatz.jpg", "Weit weg.jpg", "-"]
        );
    }
}
