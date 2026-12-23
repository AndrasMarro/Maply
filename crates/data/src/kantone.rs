//! Kantonsgrenzen von swisstopo: Zuordnung der Orte und eine verkleinerte Datei für die Karte.

use crate::quellen::{Ergebnis, Netz};
use maply_core::line::{Point as Punkt, encode, simplify};
use serde::{Deserialize, Serialize};

pub struct Kanton {
    kurz: String,
    /// Teile mit Löchern: Der erste Ring ist jeweils aussen.
    teile: Vec<Vec<Vec<Punkt>>>,
    /// Kleinste und grösste Länge und Breite
    rahmen: [f64; 4],
}

pub struct Kantone(pub Vec<Kanton>);

impl Kanton {
    pub fn neu(kurz: String, teile: Vec<Vec<Vec<Punkt>>>) -> Self {
        let mut rahmen = [f64::MAX, f64::MAX, f64::MIN, f64::MIN];
        for [lon, lat] in teile.iter().flatten().flatten() {
            rahmen = [
                rahmen[0].min(*lon),
                rahmen[1].min(*lat),
                rahmen[2].max(*lon),
                rahmen[3].max(*lat),
            ];
        }
        Kanton { kurz, teile, rahmen }
    }

    /// Zählt, wie oft ein Strahl nach Osten die Ränder schneidet. Löcher ergeben sich dabei von selbst.
    fn enthaelt(&self, lon: f64, lat: f64) -> bool {
        let [west, sued, ost, nord] = self.rahmen;
        if !(west..=ost).contains(&lon) || !(sued..=nord).contains(&lat) {
            return false;
        }
        self.teile
            .iter()
            .flatten()
            .flat_map(|ring| ring.windows(2))
            .filter(|k| {
                let ([x1, y1], [x2, y2]) = (k[0], k[1]);
                (y1 > lat) != (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1
            })
            .count()
            % 2
            == 1
    }
}

impl Kantone {
    pub fn bei(&self, lon: f64, lat: f64) -> Option<&str> {
        self.0.iter().find(|k| k.enthaelt(lon, lat)).map(|k| k.kurz.as_str())
    }

    pub fn datei(&self) -> Ergebnis<Vec<u8>> {
        #[derive(Serialize)]
        struct Umriss<'a> {
            kurz: &'a str,
            teile: Vec<Vec<String>>,
        }
        let umrisse: Vec<Umriss> = self
            .0
            .iter()
            .map(|k| Umriss {
                kurz: &k.kurz,
                teile: k
                    .teile
                    .iter()
                    .map(|t| t.iter().map(|ring| encode(&simplify(ring, 25.0))).collect())
                    .collect(),
            })
            .collect();
        Ok(serde_json::to_vec(&umrisse)?)
    }
}

impl Netz {
    pub fn kantone(&self) -> Ergebnis<Kantone> {
        #[derive(Deserialize)]
        struct Antwort {
            feature: Flaeche,
        }
        #[derive(Deserialize)]
        struct Flaeche {
            geometry: Teile,
            properties: Angaben,
        }
        #[derive(Deserialize)]
        struct Teile {
            coordinates: Vec<Vec<Vec<Punkt>>>,
        }
        #[derive(Deserialize)]
        struct Angaben {
            ak: String,
        }
        (1..=26)
            .map(|nummer| {
                let adresse = format!(
                    "https://api3.geo.admin.ch/rest/services/api/MapServer/\
                     ch.swisstopo.swissboundaries3d-kanton-flaeche.fill/{nummer}?geometryFormat=geojson&sr=4326"
                );
                let a: Antwort = self.hole("Kantone", |a, _| a.get(&adresse).call())?;
                Ok(Kanton::neu(a.feature.properties.ak, a.feature.geometry.coordinates))
            })
            .collect::<Ergebnis<_>>()
            .map(Kantone)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn quadrat(von: f64, bis: f64) -> Vec<Punkt> {
        vec![[von, von], [bis, von], [bis, bis], [von, bis], [von, von]]
    }

    #[test]
    fn exklaven_und_loecher() {
        // Aussen ein Kanton mit Loch, im Loch ein zweiter, dazu eine Exklave des ersten.
        let k = Kantone(vec![
            Kanton::neu(
                "FR".into(),
                vec![vec![quadrat(0.0, 10.0), quadrat(4.0, 6.0)], vec![quadrat(20.0, 21.0)]],
            ),
            Kanton::neu("VD".into(), vec![vec![quadrat(4.0, 6.0)]]),
        ]);
        assert_eq!(k.bei(1.0, 1.0), Some("FR"));
        assert_eq!(k.bei(5.0, 5.0), Some("VD"));
        assert_eq!(k.bei(20.5, 20.5), Some("FR"));
        assert_eq!(k.bei(15.0, 5.0), None);
    }
}
