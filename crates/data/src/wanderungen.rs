//! Wanderland-Etappen vom Bund und ein paar feste Strecken, mit allem, was die Tourenseite braucht.

use crate::{
    kantone::Kantone,
    quellen::{Ergebnis, Netz},
};
use maply_core::{
    distance_m, foot,
    line::{Point as Punkt, encode, evenly, sample, simplify},
    paths::{hardest, official_path},
    stats, to_lv95,
};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, io::Cursor, thread};

const ETAPPEN: &str = "https://api3.geo.admin.ch/rest/services/api/MapServer/identify\
    ?geometryType=esriGeometryEnvelope&geometry=5.9,45.8,10.6,47.9&sr=4326&imageDisplay=500,500,96\
    &mapExtent=5.9,45.8,10.6,47.9&tolerance=0&layers=all:ch.astra.wanderland\
    &geometryFormat=geojson&lang=de&limit=200";
const PROFIL: &str = "https://api3.geo.admin.ch/rest/services/profile.json";
const WEGKARTE: &str = "https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap\
    &LAYERS=ch.swisstopo.swisstlm3d-wanderwege&STYLES=&CRS=EPSG:2056&FORMAT=image/png&TRANSPARENT=true";
const LAND: &str = r#"[out:json][timeout:120];area["ISO3166-1"~"^(CH|LI)$"][admin_level=2]->.land;"#;

/// Strecken, die es im Wanderland nicht gibt
const FEST: [&str; 2] = [
    include_str!("../strecken/murtenlauf.json"),
    include_str!("../strecken/suworow-denkmal.json"),
];

/// So viele Höhen kommen in die Datei, gleichmässig über die Strecke verteilt.
const HOEHEN: usize = 90;

#[derive(Deserialize)]
struct Strecke {
    id: String,
    route: String,
    von: String,
    nach: String,
    /// Offizielle Länge, falls sie von der gezeichneten Linie abweicht
    laenge_m: Option<f64>,
    /// Von Hand, wo OpenStreetMap nichts weiss
    schwer: Option<u8>,
    web: Option<String>,
    linie: Vec<Punkt>,
}

/// Eine Wanderung, wie sie die Web-App liest (`web/src/wanderungen.ts`).
#[derive(Serialize)]
pub struct Wanderung {
    id: String,
    /// Nummer auf den grünen Wegweisern
    #[serde(skip_serializing_if = "Option::is_none")]
    nr: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    etappe: Option<u32>,
    route: String,
    von: String,
    nach: String,
    meter: u32,
    auf: u32,
    ab: u32,
    minuten: u32,
    tief: i32,
    hoch: i32,
    /// SAC-Skala 1 bis 6. Fehlt, wenn niemand etwas dazu weiss
    #[serde(skip_serializing_if = "Option::is_none")]
    schwer: Option<u8>,
    /// Die Wegkategorie steht so in der amtlichen Wegkarte
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    amtlich: bool,
    /// Die Stufe laut OpenStreetMap, sie kann der amtlichen Karte widersprechen
    #[serde(skip_serializing_if = "Option::is_none")]
    osm: Option<u8>,
    kantone: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    start: Option<Halt>,
    #[serde(skip_serializing_if = "Option::is_none")]
    ziel: Option<Halt>,
    #[serde(skip_serializing_if = "Option::is_none")]
    web: Option<String>,
    linie: String,
    profil: Vec<i32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
struct Halt {
    art: &'static str,
    name: String,
    meter: u32,
}

pub fn schreibe(netz: &Netz, kantone: &Kantone) -> Ergebnis<Vec<u8>> {
    let (etappen, wege, halte) = thread::scope(|s| {
        let etappen = s.spawn(|| netz.etappen());
        // Nacheinander, OpenStreetMap erlaubt nur wenige Abfragen gleichzeitig.
        let wege = netz.schwierige_wege();
        let halte = netz.haltestellen(LAND);
        (etappen.join().unwrap(), wege, halte)
    });
    let (mut strecken, wege, halte) = (etappen?, wege?, halte?);
    println!("{} Etappen, {} Haltestellen", strecken.len(), halte.len());
    if strecken.len() < 900 || halte.len() < 30_000 {
        return Err("zu wenige Etappen oder Haltestellen".into());
    }
    for text in FEST {
        strecken.push(serde_json::from_str(text)?);
    }

    // Drei gleichzeitige Anfragen, damit swisstopo nicht überrannt wird.
    let teile: Vec<Ergebnis<Vec<Wanderung>>> = thread::scope(|s| {
        let arbeit: Vec<_> = strecken
            .chunks(strecken.len().div_ceil(3))
            .map(|teil| {
                let (wege, halte) = (&wege, &halte);
                s.spawn(move || {
                    teil.iter()
                        .map(|strecke| wanderung(netz, strecke, kantone, wege, halte))
                        .collect()
                })
            })
            .collect();
        arbeit.into_iter().map(|a| a.join().unwrap()).collect()
    });
    let mut alle = Vec::new();
    for teil in teile {
        alle.extend(teil?);
    }
    datei(&alle)
}

/// Der Inhalt der Datei, dazu ein Überblick zum Prüfen
pub fn datei(alle: &[Wanderung]) -> Ergebnis<Vec<u8>> {
    println!("{} Wanderungen", alle.len());
    for t in 1..=6 {
        println!("T{t}: {}", alle.iter().filter(|w| w.schwer == Some(t)).count());
    }
    let ohne = |f: fn(&Wanderung) -> bool| alle.iter().filter(|w| f(w)).count();
    println!(
        "ohne Schwierigkeit: {}, ohne Haltestelle am Start: {}, ohne Kanton: {}",
        ohne(|w| w.schwer.is_none()),
        ohne(|w| w.start.is_none()),
        ohne(|w| w.kantone.is_empty())
    );
    Ok(serde_json::to_vec(alle)?)
}

fn wanderung(netz: &Netz, s: &Strecke, kantone: &Kantone, wege: &Wege, halte: &[Haltestelle]) -> Ergebnis<Wanderung> {
    let (mut distanz, hoehe) = netz.profil(&simplify(&s.linie, 4.0))?;
    if let (Some(offiziell), Some(&gezeichnet)) = (s.laenge_m, distanz.last()) {
        distanz.iter_mut().for_each(|d| *d *= offiziell / gezeichnet);
    }
    let osm = wege.schwierigkeit(&s.linie);
    let amtlich = match s.schwer {
        Some(_) => None,
        None => netz.wegkategorie(&s.linie)?,
    };
    let zahl: Vec<u32> = s.id.split('.').filter_map(|z| z.parse().ok()).collect();
    Rohling {
        id: s.id.clone(),
        nr: zahl.first().copied(),
        etappe: zahl.get(1).copied().filter(|e| *e > 0),
        route: s.route.clone(),
        von: s.von.clone(),
        nach: s.nach.clone(),
        schwer: s.schwer.or(eingestuft(osm, amtlich)),
        amtlich: amtlich.is_some(),
        osm,
        web: s.web.clone(),
        linie: &s.linie,
        distanz,
        hoehe,
    }
    .fertig(kantone, halte)
}

/// Eine Strecke mit ihren Höhen, aus der sich alles Weitere berechnen lässt
pub struct Rohling<'a> {
    pub id: String,
    pub nr: Option<u32>,
    pub etappe: Option<u32>,
    pub route: String,
    pub von: String,
    pub nach: String,
    pub schwer: Option<u8>,
    pub amtlich: bool,
    pub osm: Option<u8>,
    pub web: Option<String>,
    pub linie: &'a [Punkt],
    /// Meter ab Start und Höhe an denselben Stellen
    pub distanz: Vec<f64>,
    pub hoehe: Vec<f64>,
}

impl Rohling<'_> {
    pub fn fertig(self, kantone: &Kantone, halte: &[Haltestelle]) -> Ergebnis<Wanderung> {
        let (Some(&anfang), Some(&ende)) = (self.linie.first(), self.linie.last()) else {
            return Err(format!("{}: leere Linie", self.id).into());
        };
        let werte = stats(&self.distanz, &self.hoehe).map_err(|e| format!("{}: {e}", self.id))?;
        // Alle 100 m nachsehen, durch welche Kantone es geht. Reihenfolge wie unterwegs.
        let mut durch: Vec<String> = Vec::new();
        for p in sample(self.linie, 100.0) {
            if let Some(k) = kantone.bei(p[0], p[1]).filter(|k| !durch.iter().any(|d| d == k)) {
                durch.push(k.to_owned());
            }
        }
        let ganz = |h: f64| h.round() as i32;
        let hoehen = || self.hoehe.iter().copied();
        Ok(Wanderung {
            meter: werte.distance_m.round() as u32,
            auf: werte.ascent_m.round() as u32,
            ab: werte.descent_m.round() as u32,
            minuten: werte.minutes,
            tief: ganz(hoehen().fold(f64::MAX, f64::min)),
            hoch: ganz(hoehen().fold(f64::MIN, f64::max)),
            kantone: durch,
            start: haltestelle(halte, anfang),
            ziel: haltestelle(halte, ende),
            linie: encode(&simplify(self.linie, 12.0)),
            profil: evenly(&self.distanz, &self.hoehe, HOEHEN)
                .into_iter()
                .map(ganz)
                .collect(),
            id: self.id,
            nr: self.nr,
            etappe: self.etappe,
            route: self.route,
            von: self.von,
            nach: self.nach,
            schwer: self.schwer,
            amtlich: self.amtlich,
            osm: self.osm,
            web: self.web,
        })
    }
}

/// «ViaSuworow (Andermatt - Wassen)» wird zu Route, Start und Ziel.
fn titel(text: &str) -> Option<(String, String, String)> {
    let (route, rest) = text.trim().split_once(" (")?;
    let strecke = rest.strip_suffix(')')?;
    // Bindestriche mit Abstand gibt es nur zwischen den Orten.
    let von = strecke.split(" - ").next()?;
    let nach = strecke.rsplit(" - ").next()?;
    Some((route.into(), von.trim().into(), nach.trim().into()))
}

pub struct Haltestelle {
    art: &'static str,
    name: String,
    punkt: Punkt,
}

/// Ein Bahnhof bis 800 m zählt vor allem anderen, sonst die nächste Haltestelle bis 2 km.
fn haltestelle(halte: &[Haltestelle], p: Punkt) -> Option<Halt> {
    let naechste = |nur_zug: bool, grenze: f64| {
        halte
            .iter()
            // Grob vorsortieren: 0.03° sind überall mehr als 2 km.
            .filter(|h| (h.punkt[0] - p[0]).abs() < 0.03 && (h.punkt[1] - p[1]).abs() < 0.03)
            .filter(|h| !nur_zug || h.art == "zug")
            .map(|h| (h, distance_m(p[0], p[1], h.punkt[0], h.punkt[1])))
            .filter(|(_, m)| *m <= grenze)
            .min_by(|a, b| a.1.total_cmp(&b.1))
    };
    naechste(true, 800.0)
        .or_else(|| naechste(false, 2000.0))
        .map(|(h, m)| Halt {
            art: h.art,
            name: h.name.clone(),
            meter: m.round() as u32,
        })
}

/// Wegstücke mit ihrer Schwierigkeit, nach kleinen Kartenfeldern sortiert.
#[derive(Default)]
pub struct Wege(HashMap<(i32, i32), Vec<Wegstueck>>);

/// Anfang, Ende und Stufe
type Wegstueck = (Punkt, Punkt, u8);

impl Wege {
    /// Rund 200 m gross
    fn feld(p: Punkt) -> (i32, i32) {
        ((p[0] / 0.003).floor() as i32, (p[1] / 0.002).floor() as i32)
    }

    pub fn dazu(&mut self, linie: &[Punkt], t: u8) {
        for w in linie.windows(2) {
            let (a, b) = (Self::feld(w[0]), Self::feld(w[1]));
            for x in a.0.min(b.0) - 1..=a.0.max(b.0) + 1 {
                for y in a.1.min(b.1) - 1..=a.1.max(b.1) + 1 {
                    self.0.entry((x, y)).or_default().push((w[0], w[1], t));
                }
            }
        }
    }

    /// Die schwierigste Stelle von mindestens 100 m Länge
    pub fn schwierigkeit(&self, linie: &[Punkt]) -> Option<u8> {
        let stufen: Vec<u8> = sample(linie, 25.0)
            .into_iter()
            .map(|p| {
                self.0
                    .get(&Self::feld(p))
                    .into_iter()
                    .flatten()
                    .map(|&(a, b, t)| (foot(p, a, b).1, t))
                    .filter(|(m, _)| *m <= 15.0)
                    .min_by(|a, b| a.0.total_cmp(&b.0))
                    .map_or(0, |(_, t)| t)
            })
            .collect();
        hardest(&stufen)
    }
}

/// Die amtliche Kategorie (1, 2 oder 4) gibt den Rahmen vor, OpenStreetMap die genaue Stufe darin.
fn eingestuft(osm: Option<u8>, amtlich: Option<u8>) -> Option<u8> {
    match amtlich {
        None => osm,
        Some(1) => amtlich,
        Some(2) => osm.map(|o| o.clamp(2, 3)).or(amtlich),
        Some(_) => osm.map(|o| o.max(4)).or(amtlich),
    }
}

pub fn stufe(sac_scale: &str) -> Option<u8> {
    let stufen = [
        "hiking",
        "mountain_hiking",
        "demanding_mountain_hiking",
        "alpine_hiking",
        "demanding_alpine_hiking",
        "difficult_alpine_hiking",
    ];
    stufen.iter().position(|s| *s == sac_scale).map(|i| i as u8 + 1)
}

impl Netz {
    fn etappen(&self) -> Ergebnis<Vec<Strecke>> {
        #[derive(Deserialize)]
        struct Antwort {
            results: Vec<Eintrag>,
        }
        #[derive(Deserialize)]
        struct Eintrag {
            id: String,
            geometry: Linien,
            properties: Angaben,
        }
        #[derive(Deserialize)]
        struct Linien {
            coordinates: Vec<Vec<Punkt>>,
        }
        #[derive(Deserialize)]
        struct Angaben {
            chmobil_title: String,
        }
        let mut strecken: Vec<Strecke> = Vec::new();
        loop {
            let adresse = format!("{ETAPPEN}&offset={}", strecken.len());
            let seite: Antwort = self.hole("Wanderland", |a, _| a.get(&adresse).call())?;
            if seite.results.is_empty() {
                return Ok(strecken);
            }
            for e in seite.results {
                let (route, von, nach) =
                    titel(&e.properties.chmobil_title).ok_or_else(|| e.properties.chmobil_title.clone())?;
                strecken.push(Strecke {
                    id: e.id,
                    route,
                    von,
                    nach,
                    laenge_m: None,
                    schwer: None,
                    web: None,
                    linie: e.geometry.coordinates.concat(),
                });
            }
        }
    }

    /// Distanzen und Höhen aus dem Geländemodell von swisstopo.
    fn profil(&self, linie: &[Punkt]) -> Ergebnis<(Vec<f64>, Vec<f64>)> {
        #[derive(Deserialize)]
        struct Stelle {
            dist: f64,
            alts: Hoehen,
        }
        #[derive(Deserialize)]
        struct Hoehen {
            #[serde(rename = "COMB")]
            comb: f64,
        }
        let lv95 = to_lv95(linie.as_flattened());
        let geom = serde_json::json!({ "type": "LineString", "coordinates": lv95.as_chunks::<2>().0 }).to_string();
        let stellen: Vec<Stelle> = self.hole("Höhenprofil", |a, _| {
            a.post(PROFIL)
                .send_form([("geom", geom.as_str()), ("sr", "2056"), ("nb_points", "300")])
        })?;
        Ok(stellen.into_iter().map(|s| (s.dist, s.alts.comb)).unzip())
    }

    /// Die Farbe in der amtlichen Wanderwegkarte: 1 für gelb, 2 für rot und 4 für blau
    fn wegkategorie(&self, linie: &[Punkt]) -> Ergebnis<Option<u8>> {
        let lv95 = to_lv95(linie.as_flattened());
        let punkte = lv95.as_chunks::<2>().0;
        let rand = |i: usize| {
            let werte = punkte.iter().map(|p| p[i]);
            let (tief, hoch) = werte.fold((f64::MAX, f64::MIN), |(a, b), v| (a.min(v), b.max(v)));
            ((tief - 100.0).floor(), (hoch + 100.0).ceil())
        };
        let ((west, ost), (sued, nord)) = (rand(0), rand(1));
        // 4 m pro Bildpunkt, bei langen Strecken gröber
        let meter = ((ost - west).max(nord - sued) / 2500.0).max(4.0);
        let (breite, hoehe) = (((ost - west) / meter).ceil(), ((nord - sued) / meter).ceil());
        let rahmen = [west, nord - hoehe * meter, west + breite * meter, nord];
        let adresse = format!(
            "{WEGKARTE}&BBOX={}&WIDTH={breite}&HEIGHT={hoehe}",
            rahmen.map(|v| v.to_string()).join(",")
        );
        let png = self.bytes("Wegkarte", |a| a.get(&adresse).call())?;
        let mut bild = png::Decoder::new(Cursor::new(png)).read_info()?;
        let mut rgba = vec![0; bild.output_buffer_size().ok_or("Wegkarte: Bild zu gross")?];
        let info = bild.next_frame(&mut rgba)?;
        if (info.color_type, info.bit_depth) != (png::ColorType::Rgba, png::BitDepth::Eight) {
            return Err(format!("Wegkarte: unerwartetes Bild {:?}", info.color_type).into());
        }
        let weg = official_path(&rgba, info.width as usize, &rahmen, linie.as_flattened());
        Ok(Some(weg.level).filter(|l| *l > 0))
    }

    fn schwierige_wege(&self) -> Ergebnis<Wege> {
        #[derive(Deserialize)]
        struct Weg {
            tags: HashMap<String, String>,
            geometry: Vec<Stelle>,
        }
        #[derive(Deserialize)]
        struct Stelle {
            lon: f64,
            lat: f64,
        }
        let mut wege = Wege::default();
        for filter in [r#"["sac_scale"="hiking"]"#, r#"["sac_scale"]["sac_scale"!="hiking"]"#] {
            let abfrage = format!("{LAND}way{filter}(area.land);out tags geom;");
            for w in self.overpass::<Weg>(&abfrage)?.elements {
                if let Some(t) = w.tags.get("sac_scale").and_then(|s| stufe(s)) {
                    let linie: Vec<Punkt> = w.geometry.iter().map(|s| [s.lon, s.lat]).collect();
                    wege.dazu(&linie, t);
                }
            }
        }
        Ok(wege)
    }

    /// `gebiet` legt die Fläche `.land` fest.
    pub fn haltestellen(&self, gebiet: &str) -> Ergebnis<Vec<Haltestelle>> {
        #[derive(Deserialize)]
        struct Knoten {
            lon: f64,
            lat: f64,
            tags: HashMap<String, String>,
        }
        let abfrage = format!(
            r#"{gebiet}(node["railway"~"^(station|halt|tram_stop)$"]["name"](area.land);node["highway"="bus_stop"]["name"](area.land);node["aerialway"="station"]["name"](area.land);node["amenity"="ferry_terminal"]["name"](area.land););out;"#
        );
        Ok(self
            .overpass::<Knoten>(&abfrage)?
            .elements
            .into_iter()
            .map(|k| Haltestelle {
                art: verkehrsmittel(&k.tags),
                name: k.tags["name"].clone(),
                punkt: [k.lon, k.lat],
            })
            .collect())
    }
}

fn verkehrsmittel(t: &HashMap<String, String>) -> &'static str {
    let ist = |k: &str, w: &str| t.get(k).is_some_and(|v| v == w);
    if ist("station", "funicular") || ist("funicular", "yes") || t.contains_key("aerialway") {
        "seilbahn"
    } else if ist("railway", "tram_stop") {
        "tram"
    } else if t.contains_key("railway") {
        "zug"
    } else if ist("amenity", "ferry_terminal") {
        "schiff"
    } else {
        "bus"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn titel_mit_klammern() {
        let t = |s: &str| titel(s).map(|(r, v, n)| [r, v, n].join("|"));
        assert_eq!(
            t("ViaSuworow (Andermatt - Wassen)").as_deref(),
            Some("ViaSuworow|Andermatt|Wassen")
        );
        assert_eq!(
            t("Chemin des Bisses (Martigny (Col des Planches) - La Tzoumaz)").as_deref(),
            Some("Chemin des Bisses|Martigny (Col des Planches)|La Tzoumaz")
        );
        assert_eq!(
            t("Kärpfbrugg-Rundweg (Schwanden (Mettmen) - Schwanden (Mettmen))").as_deref(),
            Some("Kärpfbrugg-Rundweg|Schwanden (Mettmen)|Schwanden (Mettmen)")
        );
    }

    #[test]
    fn schwierigkeit_zaehlt_nur_begangene_wege() {
        let mut wege = Wege::default();
        // Der eigene Weg nach Osten: 758 m T1, dann 758 m T3. Bei 47° sind 0.01° Länge 758 m.
        wege.dazu(&[[8.0, 47.0], [8.01, 47.0]], 1);
        wege.dazu(&[[8.01, 47.00005], [8.02, 47.00005]], 3);
        // Ein T5 quert, ein T6 läuft 55 m daneben.
        wege.dazu(&[[8.005, 46.99], [8.005, 47.01]], 5);
        wege.dazu(&[[8.0, 47.0005], [8.02, 47.0005]], 6);
        assert_eq!(wege.schwierigkeit(&[[8.0, 47.0], [8.02, 47.0]]), Some(3));
        assert_eq!(wege.schwierigkeit(&[[8.0, 47.0], [8.008, 47.0]]), Some(1));
        assert_eq!(wege.schwierigkeit(&[[9.0, 47.0], [9.02, 47.0]]), None);
    }

    #[test]
    fn amtliche_kategorie_geht_vor() {
        assert_eq!(eingestuft(Some(4), None), Some(4));
        assert_eq!(eingestuft(Some(4), Some(1)), Some(1));
        assert_eq!(
            [None, Some(1), Some(3), Some(4)].map(|o| eingestuft(o, Some(2))),
            [2, 2, 3, 3].map(Some)
        );
        assert_eq!(
            [None, Some(2), Some(5)].map(|o| eingestuft(o, Some(4))),
            [4, 4, 5].map(Some)
        );
        assert_eq!(eingestuft(None, None), None);
    }

    #[test]
    fn bahnhof_vor_naeherem_bus() {
        let halt = |art, name: &str, lat| Haltestelle {
            art,
            name: name.into(),
            punkt: [8.0, lat],
        };
        // 0.001° Breite sind 111 m.
        let halte = [halt("bus", "Post", 47.001), halt("zug", "Bahnhof", 47.006)];
        let art = |lat| haltestelle(&halte, [8.0, lat]).map(|h| (h.art, h.meter));
        assert_eq!(art(47.0), Some(("zug", 667)));
        assert_eq!(art(46.995), Some(("bus", 667)));
        assert_eq!(art(46.9), None);
    }

    #[test]
    fn feste_strecken_sind_lesbar() {
        for text in FEST {
            let s: Strecke = serde_json::from_str(text).unwrap();
            assert!(s.linie.len() > 100 && !s.von.is_empty(), "{}", s.id);
        }
    }
}
