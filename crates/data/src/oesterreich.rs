//! Österreich und Liechtenstein: Grenzen und Wanderungen aus OpenStreetMap, Höhen aus Geländekacheln.

use crate::{
    Land,
    kantone::{Kanton, Kantone},
    quellen::{Ergebnis, Netz},
    wanderungen::{Haltestelle, Rohling, Wanderung, Wege, stufe},
};
use maply_core::{
    distance_m,
    line::{Point as Punkt, lengths, sample},
    terrain::Terrain,
    tiles::tiles_along,
};
use serde::Deserialize;
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    io::Cursor,
    sync::Mutex,
    thread,
};

type Angaben = HashMap<String, String>;

fn gebiet(iso: &str) -> String {
    format!(r#"[out:json][timeout:180];area["ISO3166-1"="{iso}"][admin_level=2]->.land;"#)
}

/// Übliche Kürzel. Sie dürfen nicht gleich lauten wie die der Kantone.
const LAENDER: [(&str, &str); 9] = [
    ("AT-1", "Bgld"),
    ("AT-2", "Ktn"),
    ("AT-3", "NÖ"),
    ("AT-4", "OÖ"),
    ("AT-5", "Sbg"),
    ("AT-6", "Stmk"),
    ("AT-7", "Tir"),
    ("AT-8", "Vbg"),
    ("AT-9", "Wien"),
];

/// Bei dieser Stufe misst ein Pixel rund 13 m.
const STUFE: u32 = 12;
const PIXEL: usize = 512;

/// Wegstücke, die weiter auseinanderliegen, gehören nicht zusammen.
const LUECKE_M: f64 = 40.0;
/// Kürzer ist es ein Spaziergang, länger keine Tagestour.
const LAENGE_M: std::ops::RangeInclusive<f64> = 3_000.0..=30_000.0;

/// Eine Relation, bei den Routen auch ein Weg ohne `members`
#[derive(Deserialize)]
struct Relation {
    #[serde(rename = "type")]
    typ: String,
    id: u64,
    #[serde(default)]
    tags: Angaben,
    #[serde(default)]
    members: Vec<Mitglied>,
}

#[derive(Deserialize)]
struct Mitglied {
    #[serde(rename = "type")]
    typ: String,
    #[serde(rename = "ref")]
    id: u64,
    #[serde(default)]
    role: String,
    #[serde(default)]
    geometry: Vec<Stelle>,
}

#[derive(Deserialize)]
struct Stelle {
    lon: f64,
    lat: f64,
}

#[derive(Deserialize)]
struct Knoten {
    lon: f64,
    lat: f64,
    tags: Angaben,
}

impl Mitglied {
    fn linie(&self) -> Vec<Punkt> {
        self.geometry.iter().map(|s| [s.lon, s.lat]).collect()
    }
}

/// Hängt die Teile an ihren Enden zusammen. `None`, wenn eine Lücke bleibt oder sich der Weg verzweigt.
fn verbinde(teile: &[Vec<Punkt>]) -> Option<Vec<Punkt>> {
    let teile: Vec<&Vec<Punkt>> = teile.iter().filter(|t| t.len() > 1).collect();
    let enden = |t: &[Punkt]| [t[0], t[t.len() - 1]];
    let weit = |a: Punkt, b: Punkt| distance_m(a[0], a[1], b[0], b[1]);
    let ab = |start: usize, umgekehrt: bool, der_reihe_nach: bool| {
        let mut offen = teile.clone();
        let mut linie = offen.remove(start).clone();
        if umgekehrt {
            linie.reverse();
        }
        while !offen.is_empty() {
            let ende = linie[linie.len() - 1];
            let zur_wahl = if der_reihe_nach { 1 } else { offen.len() };
            let (i, seite, meter) = offen[..zur_wahl]
                .iter()
                .enumerate()
                .flat_map(|(i, t)| {
                    enden(t)
                        .map(|e| weit(ende, e))
                        .into_iter()
                        .enumerate()
                        .map(move |(s, m)| (i, s, m))
                })
                .min_by(|a, b| a.2.total_cmp(&b.2))?;
            if meter > LUECKE_M {
                return None;
            }
            let teil = offen.remove(i);
            if seite == 0 {
                linie.extend(teil);
            } else {
                linie.extend(teil.iter().rev());
            }
        }
        linie.dedup();
        Some(linie)
    };
    if teile.is_empty() {
        return None;
    }
    // Meist stehen die Teile in der richtigen Folge.
    ab(0, false, true).or_else(|| ab(0, true, true)).or_else(|| {
        // Sonst beginnt der Weg dort, wo kein anderer Teil anschliesst, bei einem Rundweg irgendwo.
        let frei = |i: usize, p: Punkt| {
            let andere = teile.iter().enumerate().filter(|(j, _)| *j != i);
            andere.flat_map(|(_, t)| enden(t)).all(|q| weit(p, q) > LUECKE_M)
        };
        let (start, umgekehrt) = (0..teile.len())
            .flat_map(|i| [(i, false), (i, true)])
            .find(|&(i, u)| frei(i, enden(teile[i])[usize::from(u)]))
            .unwrap_or((0, false));
        ab(start, umgekehrt, false)
    })
}

impl Netz {
    pub fn bundeslaender(&self) -> Ergebnis<Kantone> {
        let bereich = gebiet("AT");
        self.grenzen(
            &format!(
                r#"{bereich}rel["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"~"^AT-"](area.land);out geom;"#
            ),
            &LAENDER,
        )
    }

    /// Liechtenstein ist zu klein für Kantone und zählt als Ganzes. FL steht auch auf den Autos.
    pub fn fuerstentum(&self) -> Ergebnis<Kantone> {
        self.grenzen(
            r#"[out:json][timeout:60];rel["ISO3166-1"="LI"]["admin_level"="2"];out geom;"#,
            &[("LI", "FL")],
        )
    }

    fn grenzen(&self, abfrage: &str, regionen: &[(&str, &str)]) -> Ergebnis<Kantone> {
        let relationen = self.overpass::<Relation>(abfrage)?.elements;
        regionen
            .iter()
            .map(|(iso, kurz)| {
                let r = relationen
                    .iter()
                    .find(|r| {
                        ["ISO3166-1", "ISO3166-2"]
                            .iter()
                            .any(|k| r.tags.get(*k).is_some_and(|i| i == iso))
                    })
                    .ok_or_else(|| format!("{iso} fehlt"))?;
                let ringe = |rolle: &str| {
                    ringe(
                        r.members
                            .iter()
                            .filter(|m| m.typ == "way" && m.role == rolle)
                            .map(Mitglied::linie)
                            .collect(),
                    )
                    .ok_or_else(|| format!("{iso}: Grenze nicht geschlossen"))
                };
                // Welches Loch in welchem Teil liegt, spielt fürs Zählen der Ränder keine Rolle.
                let mut teile: Vec<Vec<Vec<Punkt>>> = ringe("outer")?.into_iter().map(|r| vec![r]).collect();
                teile.sort_by_key(|t| std::cmp::Reverse(t[0].len()));
                teile[0].extend(ringe("inner")?);
                Ok(Kanton::neu((*kurz).into(), teile))
            })
            .collect::<Ergebnis<_>>()
            .map(Kantone)
    }

    /// Alle benannten Routen, die eine Tageswanderung sein können, samt Verlauf und den Angaben zu ihren Wegen
    fn routen(&self, bereich: &str) -> Ergebnis<(Vec<Relation>, HashMap<u64, Angaben>)> {
        #[derive(Deserialize)]
        struct Umriss {
            id: u64,
            tags: Angaben,
            bounds: Rahmen,
        }
        #[derive(Deserialize)]
        struct Rahmen {
            minlat: f64,
            minlon: f64,
            maxlat: f64,
            maxlon: f64,
        }
        let abfrage =
            format!(r#"{bereich}rel["type"="route"]["route"~"^(hiking|foot)$"]["name"](area.land);out tags bb;"#);
        let nummern: Vec<String> = self
            .overpass::<Umriss>(&abfrage)?
            .elements
            .iter()
            .filter(|u| {
                let weit = distance_m(u.bounds.minlon, u.bounds.minlat, u.bounds.maxlon, u.bounds.maxlat);
                (500.0..=*LAENGE_M.end()).contains(&weit) && sagt_etwas(&route(&u.tags).0)
            })
            .map(|u| u.id.to_string())
            .collect();
        println!("{} Routen kommen in Frage", nummern.len());
        let (mut routen, mut wege) = (Vec::new(), HashMap::new());
        // Alles auf einmal wären mehrere Hundert Megabyte.
        for teil in nummern.chunks(1000) {
            let ids = teil.join(",");
            let abfrage =
                format!(r#"[out:json][timeout:180];rel(id:{ids})->.r;.r out geom;way(r.r)["highway"];out tags;"#);
            for r in self.overpass::<Relation>(&abfrage)?.elements {
                if r.typ == "way" {
                    wege.insert(r.id, r.tags);
                } else {
                    routen.push(r);
                }
            }
        }
        Ok((routen, wege))
    }

    /// Orte, Hütten und Gipfel, nach denen sich Start und Ziel benennen lassen
    fn namen(&self, bereich: &str) -> Ergebnis<Vec<Name>> {
        let abfrage = format!(
            r#"{bereich}(node["place"~"^(city|town|village|hamlet|suburb)$"]["name"](area.land);node["natural"~"^(peak|saddle)$"]["name"](area.land);node["tourism"="alpine_hut"]["name"](area.land););out;"#
        );
        Ok(self
            .overpass::<Knoten>(&abfrage)?
            .elements
            .into_iter()
            .map(|k| Name {
                // Ein Gipfel gibt nur dann den Namen, wenn der Weg wirklich dort endet.
                bis: match k.tags.get("place").map(String::as_str) {
                    None => 250.0,
                    Some("hamlet") => 1200.0,
                    Some(_) => 3000.0,
                },
                name: k.tags["name"].clone(),
                punkt: [k.lon, k.lat],
            })
            .collect())
    }

    /// Alle Kacheln, die diese Linien brauchen
    fn gelaende<'a>(&self, linien: impl Iterator<Item = &'a [Punkt]>) -> Ergebnis<Terrain> {
        let kacheln: HashSet<[u32; 2]> = linien
            .flat_map(|l| tiles_along(l.as_flattened(), STUFE, STUFE, 30.0))
            .collect::<Vec<u32>>()
            .as_chunks::<3>()
            .0
            .iter()
            .map(|t| [t[1], t[2]])
            .collect();
        println!("{} Geländekacheln", kacheln.len());
        let offen = Mutex::new(kacheln.into_iter());
        let gelaende = Mutex::new(Terrain::new(STUFE, PIXEL));
        let hole = || -> Ergebnis<()> {
            loop {
                let Some([x, y]) = offen.lock().unwrap().next() else {
                    return Ok(());
                };
                let adresse = format!("https://tiles.mapterhorn.com/{STUFE}/{x}/{y}.webp");
                let webp = self.bytes("Gelände", |a| a.get(&adresse).call())?;
                let rgba = rgba(&webp).map_err(|e| format!("{adresse}: {e}"))?;
                gelaende.lock().unwrap().add(x, y, &rgba);
            }
        };
        thread::scope(|s| {
            let arbeit: Vec<_> = (0..4).map(|_| s.spawn(hole)).collect();
            arbeit.into_iter().try_for_each(|a| a.join().unwrap())
        })?;
        Ok(gelaende.into_inner().unwrap())
    }
}

fn rgba(webp: &[u8]) -> Ergebnis<Vec<u8>> {
    let mut bild = image_webp::WebPDecoder::new(Cursor::new(webp))?;
    let mut daten = vec![0; bild.output_buffer_size().ok_or("Bild zu gross")?];
    bild.read_image(&mut daten)?;
    if bild.has_alpha() {
        return Ok(daten);
    }
    Ok(daten
        .as_chunks::<3>()
        .0
        .iter()
        .flat_map(|&[r, g, b]| [r, g, b, 255])
        .collect())
}

/// Setzt Grenzstücke zu geschlossenen Ringen zusammen. Sie teilen sich an den Enden genau denselben Punkt.
fn ringe(mut stuecke: Vec<Vec<Punkt>>) -> Option<Vec<Vec<Punkt>>> {
    let mut ringe = Vec::new();
    while let Some(mut ring) = stuecke.pop() {
        while ring.first() != ring.last() {
            let ende = *ring.last()?;
            let i = stuecke
                .iter()
                .position(|s| s.first() == Some(&ende) || s.last() == Some(&ende))?;
            let mut stueck = stuecke.swap_remove(i);
            if stueck.first() != Some(&ende) {
                stueck.reverse();
            }
            ring.extend(&stueck[1..]);
        }
        ringe.push(ring);
    }
    Some(ringe)
}

struct Name {
    name: String,
    punkt: Punkt,
    /// So weit weg in Metern darf er höchstens sein
    bis: f64,
}

/// Der nächste Name, gemessen an seiner Reichweite. Auf Wunsch ein anderer als `nicht`.
fn benenne(namen: &[Name], p: Punkt, nicht: Option<&str>) -> Option<String> {
    namen
        .iter()
        .filter(|n| (n.punkt[0] - p[0]).abs() < 0.05 && (n.punkt[1] - p[1]).abs() < 0.03)
        .filter(|n| nicht.is_none_or(|x| x != n.name))
        .map(|n| (n, distance_m(p[0], p[1], n.punkt[0], n.punkt[1]) / n.bis))
        .filter(|(_, anteil)| *anteil <= 1.0)
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .map(|(n, _)| n.name.clone())
}

fn route(tags: &Angaben) -> (String, Option<u32>) {
    etappe(tags.get("name:de").unwrap_or(&tags["name"]))
}

/// «Adlerweg Etappe 14: Haller Tal» wird zu «Adlerweg» und 14.
fn etappe(name: &str) -> (String, Option<u32>) {
    let ganz = || (name.trim().to_owned(), None);
    for wort in ["Etappe", "etappe", "Stage", "Tag"] {
        let Some((vorne, hinten)) = name.split_once(wort) else {
            continue;
        };
        let ziffern = |s: &str| s.chars().take_while(char::is_ascii_digit).collect::<String>();
        // «Etappe 14» oder «14. Etappe»
        let danach = ziffern(hinten.trim_start());
        let davor: String = ziffern(&vorne.trim_end_matches([' ', '.']).chars().rev().collect::<String>())
            .chars()
            .rev()
            .collect();
        let zahl = if danach.is_empty() { &davor } else { &danach };
        let route = vorne
            .trim_end_matches([' ', '.'])
            .trim_end_matches(if danach.is_empty() { davor.as_str() } else { "" })
            .trim_end_matches([' ', ',', ':', '-', '–', '(', '/', '|']);
        return match zahl.parse() {
            Ok(n) if route.chars().count() > 3 => (route.to_owned(), Some(n)),
            _ => ganz(),
        };
    }
    ganz()
}

/// «Wanderweg 420» oder «AV-Weg 12» sagen niemandem, wohin es geht.
fn sagt_etwas(name: &str) -> bool {
    let rest: String = name
        .to_lowercase()
        .split(|c: char| !c.is_alphabetic())
        .filter(|w| {
            ![
                "",
                "weg",
                "wanderweg",
                "rundweg",
                "rundwanderweg",
                "wander",
                "av",
                "öav",
                "alpenvereinsweg",
                "nr",
                "route",
                "runde",
                "tour",
                "a",
                "b",
                "c",
            ]
            .contains(w)
        })
        .collect();
    rest.chars().count() > 2
}

/// Wie gut eine Route beschrieben ist
fn guete(t: &Angaben, etappe: bool) -> u32 {
    let hat = |k: &str| u32::from(t.contains_key(k));
    hat("wikidata").max(hat("wikipedia")) * 4
        + hat("website") * 2
        + hat("description")
        + hat("operator")
        + hat("osmc:symbol")
        + hat("from") * hat("to")
        + 2 * u32::from(t.get("roundtrip").is_some_and(|r| r == "yes"))
        + 2 * u32::from(etappe)
}

/// Stufe 1 bis 6. Ohne Angabe auf mehr als einem Drittel der Pfade bleibt sie offen, ausser es ist schon ohne sie schwierig.
fn schwierigkeit(r: &Relation, wege: &HashMap<u64, Angaben>, linie: &[Punkt]) -> Option<u8> {
    let mut bekannt = Wege::default();
    let (mut pfade, mut offen) = (0.0, 0.0);
    for m in &r.members {
        let Some(t) = wege.get(&m.id).filter(|_| m.typ == "way") else {
            continue;
        };
        let stueck = m.linie();
        let art = t.get("highway").map(String::as_str).unwrap_or("");
        match t.get("sac_scale").and_then(|s| stufe(s)) {
            Some(s) => bekannt.dazu(&stueck, s),
            // Strassen und Feldwege sind leicht, auch wenn das niemand einträgt.
            None if !["path", "footway", "steps", "bridleway", "via_ferrata"].contains(&art) => {
                bekannt.dazu(&stueck, 1)
            }
            None => offen += lengths(&stueck).last().unwrap_or(&0.0),
        }
        pfade += lengths(&stueck).last().unwrap_or(&0.0);
    }
    bekannt.schwierigkeit(linie).filter(|s| *s >= 3 || offen <= pfade / 3.0)
}

pub fn wanderungen(netz: &Netz, land: &Land, laender: &Kantone) -> Ergebnis<Vec<Wanderung>> {
    // Nacheinander, OpenStreetMap erlaubt nur wenige Abfragen gleichzeitig.
    let bereich = gebiet(land.iso);
    let (routen, wege) = netz.routen(&bereich)?;
    let namen = netz.namen(&bereich)?;
    let halte: Vec<Haltestelle> = netz.haltestellen(&bereich)?;
    println!(
        "{} Routen, {} Haltestellen, {} Namen",
        routen.len(),
        halte.len(),
        namen.len()
    );
    let [min_routen, min_halte, min_namen] = land.routen;
    if routen.len() < min_routen || halte.len() < min_halte || namen.len() < min_namen {
        return Err("zu wenige Routen, Haltestellen oder Namen".into());
    }

    let mut lose = 0;
    let mut felder: BTreeMap<(i32, i32), Vec<_>> = BTreeMap::new();
    for r in &routen {
        let (_, nummer) = route(&r.tags);
        // Varianten und Zustiege gehören nicht zum eigentlichen Weg.
        let teile: Vec<Vec<Punkt>> = r
            .members
            .iter()
            .filter(|m| m.typ == "way" && ["", "main", "forward"].contains(&m.role.as_str()))
            .map(Mitglied::linie)
            .collect();
        let laenge: f64 = teile.iter().filter_map(|t| lengths(t).last().copied()).sum();
        if !LAENGE_M.contains(&laenge) {
            continue;
        }
        let Some(linie) = verbinde(&teile) else {
            lose += 1;
            continue;
        };
        // Der ganze Weg muss im Land liegen, sonst fehlen Karte und Orte.
        let drin = sample(&linie, 500.0).iter().all(|p| laender.bei(p[0], p[1]).is_some());
        if !drin {
            continue;
        }
        let feld = (
            (linie[0][0] / 0.135).floor() as i32,
            (linie[0][1] / 0.09).floor() as i32,
        );
        let punkte = guete(&r.tags, nummer.is_some());
        felder.entry(feld).or_default().push((punkte, r, linie));
    }
    let brauchbar: usize = felder.values().map(Vec::len).sum();
    println!(
        "{brauchbar} brauchbar, {lose} mit Lücken oder Verzweigungen, {} Felder",
        felder.len()
    );
    let mut auswahl = Vec::new();
    for (_, mut feld) in felder {
        feld.sort_by_key(|(punkte, r, _)| (std::cmp::Reverse(*punkte), r.id));
        // Wiens Stadtwanderwege liegen dicht beieinander und gehören alle dazu.
        auswahl.extend(
            feld.into_iter()
                .enumerate()
                .filter(|(i, (_, r, _))| *i < land.pro_feld || r.tags["name"].starts_with("Stadtwanderweg"))
                .map(|(_, w)| w),
        );
    }

    let gelaende = netz.gelaende(auswahl.iter().map(|(_, _, l)| l.as_slice()))?;
    let mut alle = Vec::new();
    for (_, r, linie) in &auswahl {
        let (route, nummer) = route(&r.tags);
        let (anfang, ende) = (linie[0], linie[linie.len() - 1]);
        let rund = distance_m(anfang[0], anfang[1], ende[0], ende[1]) < 300.0;
        let tag = |k: &str| r.tags.get(k).cloned().filter(|v| v.chars().count() < 40);
        let Some(von) = tag("from").or_else(|| benenne(&namen, anfang, None)) else {
            continue;
        };
        let nach = if rund {
            von.clone()
        } else {
            match tag("to")
                .filter(|n| *n != von)
                .or_else(|| benenne(&namen, ende, Some(&von)))
            {
                Some(nach) => nach,
                None => continue,
            }
        };
        let profil = gelaende.profile(linie.as_flattened(), 300);
        let (distanz, hoehe): (Vec<f64>, Vec<f64>) = profil.as_chunks::<2>().0.iter().map(|p| (p[0], p[1])).unzip();
        let schwer = schwierigkeit(r, &wege, linie);
        alle.push(
            Rohling {
                id: format!("osm{}", r.id),
                nr: None,
                etappe: nummer,
                route,
                von,
                nach,
                schwer,
                amtlich: false,
                osm: None,
                web: r.tags.get("website").and_then(|w| crate::osm::weblink(w)),
                linie,
                distanz,
                hoehe,
            }
            .fertig(laender, &halte)?,
        );
    }
    Ok(alle)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn weg(von: i32, bis: i32) -> Vec<Punkt> {
        // 0.001° Breite sind 111 m.
        vec![
            [13.0, 47.0 + f64::from(von) / 1000.0],
            [13.0, 47.0 + f64::from(bis) / 1000.0],
        ]
    }

    #[test]
    fn teile_werden_eine_linie() {
        let breiten = |teile: &[Vec<Punkt>]| {
            verbinde(teile).map(|l| {
                l.iter()
                    .map(|p| ((p[1] - 47.0) * 1000.0).round() as i32)
                    .collect::<Vec<_>>()
            })
        };
        assert_eq!(breiten(&[weg(0, 1), weg(2, 1), weg(2, 3)]), Some(vec![0, 1, 2, 3]));
        // Der erste Teil liegt verkehrt herum.
        assert_eq!(breiten(&[weg(1, 0), weg(1, 2)]), Some(vec![0, 1, 2]));
        // Durcheinander, aber lückenlos
        assert_eq!(breiten(&[weg(0, 1), weg(3, 2), weg(1, 2)]), Some(vec![0, 1, 2, 3]));
        assert_eq!(breiten(&[weg(0, 1), weg(3, 4)]), None);
        assert_eq!(breiten(&[]), None);
    }

    #[test]
    fn grenzen_schliessen_sich() {
        let (a, b, c) = ([0.0, 0.0], [1.0, 0.0], [1.0, 1.0]);
        let r = ringe(vec![vec![a, b], vec![c, b], vec![c, a]]).unwrap();
        assert_eq!((r.len(), r[0].len()), (1, 4));
        assert_eq!(r[0].first(), r[0].last());
        assert!(ringe(vec![vec![a, b], vec![b, c]]).is_none());
    }

    #[test]
    fn etappen_aus_dem_namen() {
        let e = |n: &str| {
            let (route, zahl) = etappe(n);
            (route, zahl.unwrap_or(0))
        };
        assert_eq!(e("Adlerweg Etappe 14"), ("Adlerweg".into(), 14));
        assert_eq!(e("Styrian Iron Trail, Etappe 10"), ("Styrian Iron Trail".into(), 10));
        assert_eq!(e("Jakobsweg - 3. Etappe"), ("Jakobsweg".into(), 3));
        assert_eq!(e("Kirschblütenweg"), ("Kirschblütenweg".into(), 0));
        assert_eq!(e("Etappenweg"), ("Etappenweg".into(), 0));
    }

    #[test]
    fn nummern_sind_keine_namen() {
        assert!(!sagt_etwas("Wanderweg 420") && !sagt_etwas("AV Weg 121") && !sagt_etwas("Rundweg 3a"));
        assert!(sagt_etwas("Kirschblütenweg") && sagt_etwas("Wanderweg 211 - Spitzstein"));
    }

    #[test]
    fn ort_vor_fernem_gipfel() {
        let n = |name: &str, lat, bis| Name {
            name: name.into(),
            punkt: [13.0, lat],
            bis,
        };
        let namen = [
            n("Dorf", 47.01, 3000.0),
            n("Gipfel", 47.005, 250.0),
            n("Weiler", 47.02, 1200.0),
        ];
        assert_eq!(benenne(&namen, [13.0, 47.0], None).as_deref(), Some("Dorf"));
        assert_eq!(benenne(&namen, [13.0, 47.004], None).as_deref(), Some("Dorf"));
        assert_eq!(benenne(&namen, [13.0, 47.0051], None).as_deref(), Some("Gipfel"));
        assert_eq!(benenne(&namen, [13.0, 47.0], Some("Dorf")), None);
    }
}
