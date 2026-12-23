//! Offene Daten der Stadt Wien: U-Bahn, S-Bahn und Strassenbahn, dazu Denkmäler und Gedenktafeln mit Inschrift.
//! Quelle: Stadt Wien – data.wien.gv.at, CC BY 4.0

use crate::{
    osm::{Art, Ort},
    quellen::{Ergebnis, Netz},
};
use maply_core::{
    distance_m, foot,
    line::{Point as Punkt, encode, lengths, simplify},
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use std::collections::BTreeSet;

const DIENST: &str = "https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0\
    &srsName=EPSG:4326&outputFormat=json&typeName=ogdwien:";
/// So lang werden die Linien einer Haltestelle höchstens, der Rest fehlt dann in den Daten.
const ABGESCHNITTEN: usize = 195;

#[derive(Deserialize)]
struct Sammlung<P> {
    features: Vec<Objekt<P>>,
}

#[derive(Deserialize)]
struct Objekt<P> {
    geometry: Option<Geometrie>,
    properties: P,
}

#[derive(Deserialize)]
#[serde(tag = "type", content = "coordinates")]
enum Geometrie {
    Point(Punkt),
    LineString(Vec<Punkt>),
    #[serde(other)]
    Andere,
}

#[derive(Deserialize)]
#[serde(rename_all = "UPPERCASE")]
struct Strecke {
    lbezeichnung: Option<String>,
    ltyp: String,
    ltyptxt: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "UPPERCASE")]
struct Halt {
    htxt: Option<String>,
    hlinien: Option<String>,
    ltyp: u32,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "UPPERCASE")]
struct Werk {
    id: i64,
    typ: Option<String>,
    objekttitel: Option<String>,
    inschrift: Option<String>,
    beschreibung: Option<String>,
    geschichte: Option<String>,
    biogr_angaben: Option<String>,
    kuenstler: Option<String>,
    entstehung: Option<String>,
}

#[derive(Serialize)]
struct Linie {
    name: String,
    /// `u`, `s`, `tram` oder `wlb` für die Badner Bahn
    typ: &'static str,
    linie: String,
}

#[derive(Serialize)]
struct Haltestelle {
    name: String,
    lon: f64,
    lat: f64,
    typ: &'static str,
    linien: Vec<String>,
}

#[derive(Serialize)]
struct Liniennetz {
    linien: Vec<Linie>,
    haltestellen: Vec<Haltestelle>,
}

type Zug = (String, &'static str, Vec<Punkt>);

fn hole<P: DeserializeOwned>(netz: &Netz, name: &str) -> Ergebnis<Vec<Objekt<P>>> {
    let s: Sammlung<P> = netz.hole(&format!("Stadt Wien, {name}"), |a, _| {
        a.get(format!("{DIENST}{name}")).call()
    })?;
    Ok(s.features)
}

/// Schienennetz und Haltestellen als Datei für die Karte
pub fn schienen(netz: &Netz) -> Ergebnis<Vec<u8>> {
    let zuege = zuege(hole(netz, "OEFFLINIENOGD")?);
    let haltestellen = haltestellen(hole(netz, "OEFFHALTESTOGD")?, &zuege);
    let linien: Vec<Linie> = zuege
        .iter()
        .map(|(name, typ, linie)| Linie {
            name: name.clone(),
            typ,
            linie: encode(&simplify(linie, if *typ == "s" { 8.0 } else { 3.0 })),
        })
        .collect();
    for (typ, strecken, halte) in [("u", 5, 90), ("s", 60, 50), ("tram", 150, 300), ("wlb", 5, 10)] {
        let n = linien.iter().filter(|l| l.typ == typ).count();
        let h = haltestellen.iter().filter(|h| h.typ == typ).count();
        println!("Wien {typ}: {n} Strecken, {h} Haltestellen");
        if n < strecken || h < halte {
            return Err(format!("Wien {typ}: nur {n} Strecken und {h} Haltestellen").into());
        }
    }
    Ok(serde_json::to_vec(&Liniennetz { linien, haltestellen })?)
}

/// Liegt der Punkt höchstens `meter` neben der Linie?
fn daneben(p: Punkt, linie: &[Punkt], meter: f64) -> bool {
    linie.windows(2).any(|w| foot(p, w[0], w[1]).1 <= meter)
}

/// Alles auf Schienen. Die Gegenrichtung im selben Tunnel oder auf dem Nachbargleis fällt weg.
fn zuege(strecken: Vec<Objekt<Strecke>>) -> Vec<Zug> {
    let mut alle: Vec<Zug> = strecken
        .into_iter()
        .filter_map(|o| {
            let Some(Geometrie::LineString(linie)) = o.geometry else {
                return None;
            };
            let typ = match (o.properties.ltyp.as_str(), o.properties.ltyptxt.as_deref()) {
                ("1", _) => "tram",
                ("4", _) => "u",
                ("5", Some("S-Bahn")) => "s",
                ("6", _) => "wlb",
                _ => return None,
            };
            (linie.len() > 1).then_some((o.properties.lbezeichnung?, typ, linie))
        })
        .collect();
    let laenge = |z: &Zug| lengths(&z.2).last().copied().unwrap_or(0.0);
    alle.sort_by(|a, b| laenge(b).total_cmp(&laenge(a)));
    let mut behalten: Vec<Zug> = Vec::new();
    for zug in alle {
        let schon = |p: &Punkt| behalten.iter().any(|b| b.0 == zug.0 && daneben(*p, &b.2, 45.0));
        if !zug.2.iter().all(schon) {
            behalten.push(zug);
        }
    }
    behalten.sort_by(|a, b| (a.1, &a.0).cmp(&(b.1, &b.0)));
    behalten
}

/// Welche Schienen eine Linie braucht, und `bus` für die Busse in der Stadt. Nachtbusse und Fernzüge bleiben weg.
fn art_der_linie(name: &str) -> Option<&'static str> {
    let zahl = |s: &str| !s.is_empty() && s.len() <= 2 && s.bytes().all(|b| b.is_ascii_digit());
    match name {
        "D" | "O" => Some("tram"),
        "WLB" => Some("wlb"),
        _ if zahl(name) => Some("tram"),
        _ if name.strip_prefix('U').is_some_and(zahl) => Some("u"),
        _ if name.strip_prefix('S').is_some_and(zahl) => Some("s"),
        _ if name.strip_suffix(['A', 'B']).is_some_and(zahl) => Some("bus"),
        _ => None,
    }
}

const REIHENFOLGE: [&str; 5] = ["u", "s", "wlb", "tram", "bus"];
fn rang(linie: &str) -> usize {
    let art = art_der_linie(linie);
    REIHENFOLGE
        .iter()
        .position(|a| Some(*a) == art)
        .unwrap_or(REIHENFOLGE.len())
}

/// Jede Haltestelle einmal, auch wenn sie in den Daten pro Bahnsteig oder pro Verkehrsmittel vorkommt
fn haltestellen(halte: Vec<Objekt<Halt>>, zuege: &[Zug]) -> Vec<Haltestelle> {
    let mut alle: Vec<Haltestelle> = Vec::new();
    let mut roh: Vec<(&'static str, String, Punkt, String)> = halte
        .into_iter()
        .filter_map(|o| {
            let Some(Geometrie::Point(p)) = o.geometry else {
                return None;
            };
            let typ = match o.properties.ltyp {
                4 => "u",
                5 => "s",
                9 => "wlb",
                1 => "tram",
                _ => return None,
            };
            Some((typ, o.properties.htxt?, p, o.properties.hlinien.unwrap_or_default()))
        })
        .collect();
    roh.sort_by_key(|h| REIHENFOLGE.iter().position(|a| *a == h.0));
    for (typ, name, p, text) in roh {
        let mut linien: BTreeSet<String> = text
            .split(',')
            .map(str::trim)
            .filter(|l| art_der_linie(l).is_some())
            .map(str::to_owned)
            .collect();
        if text.chars().count() >= ABGESCHNITTEN {
            for z in zuege.iter().filter(|z| daneben(p, &z.2, 150.0)) {
                linien.extend(z.0.split(", ").map(str::to_owned));
            }
        }
        // Busbahnhöfe und Halte, an denen nur Fernzüge stehen bleiben
        if !linien.iter().any(|l| art_der_linie(l) == Some(typ)) {
            continue;
        }
        let name = ["Bahnhof", "Bhf.", "Bf"]
            .iter()
            .find_map(|b| name.strip_suffix(b))
            .map_or(name.as_str(), str::trim)
            .to_owned();
        match alle
            .iter_mut()
            .find(|h| h.name == name && distance_m(h.lon, h.lat, p[0], p[1]) < 400.0)
        {
            Some(h) => linien.extend(h.linien.drain(..)),
            None => alle.push(Haltestelle {
                name: name.clone(),
                lon: (p[0] * 1e5).round() / 1e5,
                lat: (p[1] * 1e5).round() / 1e5,
                typ,
                linien: Vec::new(),
            }),
        }
        let h = alle
            .iter_mut()
            .find(|h| h.name == name && distance_m(h.lon, h.lat, p[0], p[1]) < 401.0)
            .unwrap();
        h.linien = linien.into_iter().collect();
        h.linien.sort_by_key(|l| {
            let zahl: u32 = l
                .chars()
                .filter(char::is_ascii_digit)
                .collect::<String>()
                .parse()
                .unwrap_or(0);
            (rang(l), zahl, l.clone())
        });
    }
    alle
}

/// Ergänzt Denkmäler, Gedenktafeln und Kunst im öffentlichen Raum. Was OpenStreetMap schon kennt, bekommt nur den Text dazu.
pub fn denkmaeler(netz: &Netz, orte: &mut Vec<Ort>) -> Ergebnis<()> {
    let werke = hole::<Werk>(netz, "KUNSTWERKOGD")?;
    let mut neu = Vec::new();
    let mut ergaenzt = 0;
    for o in werke {
        let Some(Geometrie::Point(p)) = o.geometry else {
            continue;
        };
        let Some(werk) = werk(&o.properties, p) else {
            continue;
        };
        match orte.iter_mut().find(|o| dasselbe(o, &werk)) {
            Some(ort) => {
                ergaenzt += 1;
                ort.name = ort.name.take().or(werk.name);
                ort.text = ort.text.take().or(werk.text);
                ort.info = ort.info.take().or(werk.info);
                ort.jahr = ort.jahr.take().or(werk.jahr);
                ort.quelle = werk.quelle;
            }
            None => neu.push(werk),
        }
    }
    println!("Stadt Wien: {} Denkmäler neu, {ergaenzt} ergänzt", neu.len());
    if neu.len() + ergaenzt < 1500 {
        return Err("Stadt Wien: zu wenige Denkmäler".into());
    }
    orte.extend(neu);
    Ok(())
}

fn werk(w: &Werk, p: Punkt) -> Option<Ort> {
    let (name, zusatz) = titel(w.objekttitel.as_deref()?);
    let krieg = ["Krieger", "Gefallene"].iter().any(|k| name.starts_with(k));
    let typ = match (zusatz, w.typ.as_deref()?.split('/').next()?) {
        _ if krieg => "Kriegerdenkmal",
        (Some(z), _) => z,
        (_, "Gedenktafeln") => "Gedenktafel",
        (_, "Denkmäler") => "Denkmal",
        (_, "Sakrale Kleindenkmäler") => "Bildstock, Kreuz oder Heiligenfigur",
        (_, "Brunnen") => "Brunnen",
        (_, "Grabmäler") => "Grabmal",
        _ => "Skulptur",
    };
    let art = if krieg { Art::Kriegsdenkmal } else { Art::Denkmal };
    let mut ort = Ort::neu(format!("wien{}", w.id), art, p[0], p[1], typ);
    ort.text = w.inschrift.as_deref().map(inschrift).filter(|t| t.chars().count() > 3);
    ort.info = info(w);
    ort.jahr = w.entstehung.as_deref().and_then(jahr);
    ort.quelle = Some("wien");
    // Skulpturen im Gemeindebau und Wegkreuze ohne ein Wort dazu erzählen nichts.
    (typ == "Denkmal" || ort.text.is_some() || ort.info.is_some()).then(|| {
        ort.name = Some(name);
        ort
    })
}

/// «Franz Schubert - Gedenktafel» heisst in der Liste nur «Franz Schubert», die Gedenktafel steht darunter.
fn titel(text: &str) -> (String, Option<&'static str>) {
    let text = zitate(&text.split_whitespace().collect::<Vec<_>>().join(" ")).replace(" (Wienkl)", "");
    let mut teile: Vec<&str> = text.split(" - ").map(str::trim).filter(|t| !t.is_empty()).collect();
    let letzter = teile.last().copied().unwrap_or_default();
    let art = [
        "Gedenktafel",
        "Denkmal",
        "Gedenkstein",
        "Gedenkstele",
        "Mahnmal",
        "Bildstock",
    ]
    .into_iter()
    .find(|a| *a == letzter)
    .filter(|_| teile.len() > 1);
    if art.is_some() {
        teile.pop();
    } else if teile.len() > 1 && ["Brunnen", "Ruhe", "Kapelle", "Kreuz"].contains(&letzter) {
        return (teile.join("-").replace(' ', "-"), None);
    }
    (teile.join(" – "), art)
}

/// Gerade Anführungszeichen werden zu «» wie überall in Maply.
fn zitate(text: &str) -> String {
    if text.matches('"').count() % 2 == 1 {
        return text.replace('"', "");
    }
    let mut offen = false;
    text.chars()
        .map(|z| {
            if z != '"' {
                return z;
            }
            offen = !offen;
            if offen { '«' } else { '»' }
        })
        .collect()
}

/// Die Stadt trennt Zeilen mal mit Umbruch, mal mit Schrägstrich.
fn inschrift(text: &str) -> String {
    let text = zitate(text).replace(" / ", "\n");
    let zeilen: Vec<&str> = text
        .lines()
        .map(|z| z.trim().trim_matches('/').trim())
        .filter(|z| !z.is_empty() && *z != "-")
        .collect();
    let ganz = zeilen.join("\n");
    match ganz.strip_prefix('«').and_then(|t| t.strip_suffix('»')) {
        Some(innen) if !innen.contains(['«', '»']) => innen.trim().to_owned(),
        _ => ganz,
    }
}

/// Wer oder was es ist, wie es aussieht und wer es gemacht hat
fn info(w: &Werk) -> Option<String> {
    let mut teile: Vec<String> = [&w.biogr_angaben, &w.beschreibung, &w.geschichte]
        .into_iter()
        .flatten()
        .map(|t| zitate(&t.split_whitespace().collect::<Vec<_>>().join(" ")))
        .filter(|t| t.chars().count() > 3)
        .map(|t| kuerze(&t, 700))
        .collect();
    if let Some(t) = teile.first_mut().filter(|_| w.biogr_angaben.is_some()) {
        *t = t.replace("+ ", "† ").replace("+1", "† 1");
    }
    if let Some(k) = w
        .kuenstler
        .as_deref()
        .map(str::trim)
        .filter(|k| k.len() > 3 && !teile.is_empty())
    {
        teile.push(format!("Von {}", namen(k)));
    }
    (!teile.is_empty()).then(|| teile.join("\n"))
}

/// Hört nach dem letzten Satz auf, der noch Platz hat.
fn kuerze(text: &str, zeichen: usize) -> String {
    let Some((ende, _)) = text.char_indices().nth(zeichen) else {
        return text.to_owned();
    };
    let anfang = &text[..ende];
    match anfang.rfind(". ") {
        Some(i) if i > ende / 2 => anfang[..=i].to_owned(),
        _ => format!("{} …", anfang.rsplit_once(' ').map_or(anfang, |(a, _)| a)),
    }
}

/// «Theophil HANSEN; Karl KUNDMANN» wird zu «Theophil Hansen, Karl Kundmann».
fn namen(text: &str) -> String {
    let wort = |w: &str| match w {
        "VON" | "VAN" | "DE" | "DER" | "UND" | "ZU" => w.to_lowercase(),
        _ if w.chars().filter(|z| z.is_alphabetic()).count() > 2 && !w.chars().any(char::is_lowercase) => {
            let mut anfang = true;
            w.chars()
                .map(|z| {
                    let klein = if anfang {
                        z
                    } else {
                        z.to_lowercase().next().unwrap_or(z)
                    };
                    anfang = !z.is_alphabetic();
                    klein
                })
                .collect()
        }
        _ => w.to_owned(),
    };
    text.replace(';', ",")
        .split_whitespace()
        .map(wort)
        .collect::<Vec<_>>()
        .join(" ")
}

/// Die erste Jahreszahl, sonst eine kurze Angabe wie «Ende 18. Jahrhundert»
fn jahr(text: &str) -> Option<String> {
    let text = text.trim();
    text.split(|z: char| !z.is_ascii_digit())
        .find(|t| t.len() == 4 && matches!(t.as_bytes()[0], b'1' | b'2'))
        .map(str::to_owned)
        .or_else(|| (text.contains("Jahrhundert") && text.chars().count() <= 32).then(|| text.to_owned()))
}

/// Die Wörter, die ein Denkmal von anderen unterscheiden
fn woerter(name: &str) -> BTreeSet<String> {
    const ALLGEMEIN: [&str; 10] = [
        "denkmal",
        "gedenktafel",
        "gedenkstein",
        "brunnen",
        "statue",
        "büste",
        "skulptur",
        "wien",
        "wiener",
        "heilige",
    ];
    name.to_lowercase()
        .replace('ß', "ss")
        .split(|z: char| !z.is_alphanumeric())
        .map(|w| {
            w.strip_suffix("denkmal")
                .or(w.strip_suffix("brunnen"))
                .unwrap_or(w)
                .to_owned()
        })
        .filter(|w| w.chars().count() > 3 && !ALLGEMEIN.contains(&w.as_str()))
        .collect()
}

/// Kennt OpenStreetMap das Denkmal schon? Es steht am selben Fleck und heisst gleich, oder es hat dort noch keinen Namen.
fn dasselbe(ort: &Ort, werk: &Ort) -> bool {
    if ![Art::Denkmal, Art::Kriegsdenkmal, Art::Erlebnis].contains(&ort.art) {
        return false;
    }
    let meter = distance_m(ort.lon, ort.lat, werk.lon, werk.lat);
    if meter > 40.0 {
        return false;
    }
    if werk.art == Art::Kriegsdenkmal || ort.art == Art::Kriegsdenkmal {
        return werk.art == ort.art;
    }
    let (Some(a), Some(b)) = (&ort.name, &werk.name) else {
        return meter < 10.0 && ort.art == Art::Denkmal;
    };
    let (a, b) = (woerter(a), woerter(b));
    !a.is_empty() && !b.is_empty() && (a.is_subset(&b) || b.is_subset(&a))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strecke(name: &str, ltyp: &str, linie: Vec<Punkt>) -> Objekt<Strecke> {
        Objekt {
            geometry: Some(Geometrie::LineString(linie)),
            properties: Strecke {
                lbezeichnung: Some(name.into()),
                ltyp: ltyp.into(),
                ltyptxt: None,
            },
        }
    }

    fn halt(name: &str, ltyp: u32, p: Punkt, linien: &str) -> Objekt<Halt> {
        Objekt {
            geometry: Some(Geometrie::Point(p)),
            properties: Halt {
                htxt: Some(name.into()),
                hlinien: Some(linien.into()),
                ltyp,
            },
        }
    }

    #[test]
    fn netz_ohne_doppelte() {
        let hin = vec![[16.30, 48.2], [16.32, 48.2], [16.34, 48.21]];
        let zurueck = vec![[16.34, 48.2101], [16.32, 48.2001], [16.30, 48.2001]];
        let zuege = zuege(vec![
            strecke("U4", "4", hin.clone()),
            strecke("U4", "4", zurueck),
            strecke("U6", "4", hin.clone()),
            strecke("13A", "2", hin),
        ]);
        assert_eq!(zuege.iter().map(|z| z.0.as_str()).collect::<Vec<_>>(), ["U4", "U6"]);

        let lang = format!("62,WLB,{}", "IC 1110,".repeat(25));
        let h = haltestellen(
            vec![
                halt("Meidling", 1, [16.3201, 48.2001], "62"),
                halt("Meidling", 4, [16.32, 48.2], &lang),
                halt("Karlsplatz", 4, [16.4, 48.3], "4A,N66,U4,1,D"),
                halt("Flughafen Wien Busterminal", 5, [16.5, 48.1], "IC 1110,VAL 1"),
                halt("Mödling Bahnhof", 5, [16.29, 48.08], "S3,REX3"),
            ],
            &zuege,
        );
        let kurz: Vec<_> = h.iter().map(|h| (h.name.as_str(), h.typ, h.linien.join(" "))).collect();
        assert_eq!(
            kurz,
            [
                ("Meidling", "u", "U4 U6 WLB 62".into()),
                ("Karlsplatz", "u", "U4 D 1 4A".into()),
                ("Mödling", "s", "S3".into()),
            ]
        );
    }

    #[test]
    fn texte_lesbar() {
        assert_eq!(
            titel("Franz Schubert - Gedenktafel"),
            ("Franz Schubert".into(), Some("Gedenktafel"))
        );
        assert_eq!(titel("Richard - Kralik - Brunnen").0, "Richard-Kralik-Brunnen");
        assert_eq!(titel("Kaiserin Elisabeth - Ruhe").0, "Kaiserin-Elisabeth-Ruhe");
        assert_eq!(titel("Plastik \"Maurer\"").0, "Plastik «Maurer»");
        assert_eq!(
            inschrift("\"KAISERIN - / - ELISABETH\r\nRVHE\""),
            "KAISERIN -\n- ELISABETH\nRVHE"
        );
        assert_eq!(
            inschrift("Vorne: \"A / B\"\r\nHinten: \"C\""),
            "Vorne: «A\nB»\nHinten: «C»"
        );
        assert_eq!(
            namen("Theophil HANSEN; Oskar RITTER VON FARNHOLZ"),
            "Theophil Hansen, Oskar Ritter von Farnholz"
        );
        assert_eq!(jahr("um 1872 / Enthüllung: 15.5.1873").as_deref(), Some("1872"));
        assert_eq!(jahr("Ende 18. Jahrhundert").as_deref(), Some("Ende 18. Jahrhundert"));
        assert_eq!(jahr("unbekannt"), None);
        assert_eq!(kuerze("Eins zwei. Drei vier fünf.", 14), "Eins zwei.");
    }

    #[test]
    fn doppelte_denkmaeler() {
        let ort = |name: Option<&str>, lon: f64| {
            let mut o = Ort::neu("n1".into(), Art::Denkmal, lon, 48.2, "Statue");
            o.name = name.map(str::to_owned);
            o
        };
        let schubert = ort(Some("Franz Schubert"), 16.3);
        assert!(dasselbe(&ort(Some("Schubert-Denkmal"), 16.3002), &schubert));
        assert!(!dasselbe(&ort(Some("Franz Grillparzer"), 16.3002), &schubert));
        assert!(!dasselbe(&ort(Some("Schubert-Denkmal"), 16.31), &schubert));
        assert!(dasselbe(&ort(None, 16.30005), &schubert));
        assert!(!dasselbe(&ort(None, 16.3003), &schubert));
    }
}
