//! Macht aus Elementen von OpenStreetMap Orte für die Karte.

use crate::bilder;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub type Tags = HashMap<String, String>;

#[derive(Deserialize)]
pub struct Element {
    #[serde(rename = "type")]
    typ: String,
    id: u64,
    lon: Option<f64>,
    lat: Option<f64>,
    center: Option<Punkt>,
    #[serde(default)]
    pub tags: Tags,
}

#[derive(Deserialize)]
struct Punkt {
    lon: f64,
    lat: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Art {
    Burg,
    Ruine,
    Denkmal,
    Aussicht,
    Huette,
    Museum,
    Erlebnis,
    Natur,
    Ski,
    Kirche,
    Staat,
    Lost,
    Wasser,
    Wirtschaft,
    Unterkunft,
    Bunker,
    Sperre,
    Kriegsdenkmal,
    Schlacht,
}

/// Ein Ort, wie ihn die Web-App liest (`web/src/orte.ts`).
#[derive(Debug, Serialize)]
pub struct Ort {
    /// Bleibt über alle Aktualisierungen gleich, damit besuchte Orte wiedergefunden werden
    pub id: String,
    pub art: Art,
    pub lon: f64,
    pub lat: f64,
    /// Genauere Bezeichnung, etwa «Gedenktafel»
    pub typ: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Kürzel wie «FR»
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kanton: Option<String>,
    /// Von Hand gewählter Höhepunkt des Kantons
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub tipp: bool,
    /// Artikel als `sprache:Titel`
    #[serde(skip_serializing_if = "Option::is_none")]
    pub wiki: Option<String>,
    /// In wie vielen Sprachen es Artikel gibt, ein Mass für die Bekanntheit
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rang: Option<u32>,
    /// Dateiname bei Wikimedia Commons
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bild: Option<String>,
    #[serde(skip)]
    pub wikidata: Option<String>,
    /// Inschrift
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// Worum es geht, etwa «Truppendenkmal: Festungstruppen»
    #[serde(skip_serializing_if = "Option::is_none")]
    pub info: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub web: Option<String>,
    /// Objektblatt aus dem Inventar der Armee
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pdf: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zugang: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offen: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hoehe: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub jahr: Option<String>,
    /// `wien`, wenn Angaben der Stadt Wien drinstecken
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quelle: Option<&'static str>,
    /// Nummer im Inventar der Kampf- und Führungsbauten, etwa `ura08613`
    #[serde(skip_serializing_if = "Option::is_none")]
    pub anlage: Option<String>,
    /// Das Inventar empfiehlt, die Anlage ganz zu erhalten.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub erhalten: bool,
}

impl Ort {
    pub fn neu(id: String, art: Art, lon: f64, lat: f64, typ: &str) -> Self {
        Ort {
            id,
            art,
            lon: runden(lon),
            lat: runden(lat),
            typ: typ.to_owned(),
            name: None,
            kanton: None,
            tipp: false,
            wiki: None,
            rang: None,
            bild: None,
            wikidata: None,
            text: None,
            info: None,
            web: None,
            pdf: None,
            zugang: None,
            offen: None,
            hoehe: None,
            jahr: None,
            quelle: None,
            anlage: None,
            erhalten: false,
        }
    }
}

/// Fünf Stellen sind rund ein Meter, mehr macht nur die Dateien grösser.
fn runden(grad: f64) -> f64 {
    (grad * 1e5).round() / 1e5
}

/// Nur Webadressen durchlassen: Die Angaben kann jeder in OpenStreetMap ändern.
pub fn weblink(adresse: &str) -> Option<String> {
    let adresse = adresse.split(';').next()?.trim();
    let klein = adresse.to_ascii_lowercase();
    if klein.starts_with("https://") || klein.starts_with("http://") {
        Some(adresse.to_owned())
    } else if klein.starts_with("www.") {
        Some(format!("https://{adresse}"))
    } else {
        None
    }
}

/// `de:Titel#Abschnitt` wird zu `de:Titel`, Einträge ohne Sprache fallen weg.
fn artikel(wert: &str) -> Option<String> {
    let (sprache, titel) = wert.split_once(':')?;
    let titel = titel.split('#').next()?.trim();
    let sprache_ok = (2..=3).contains(&sprache.len()) && sprache.bytes().all(|b| b.is_ascii_lowercase());
    (sprache_ok && !titel.is_empty()).then(|| format!("{sprache}:{titel}"))
}

fn bestimme(t: &Tags) -> Option<(Art, &'static str)> {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");

    let sperre = ["tank_trap", "dragons_teeth"];
    if [tag("barrier"), tag("military"), tag("historic")]
        .iter()
        .any(|w| sperre.contains(w))
    {
        return Some((Art::Sperre, "Panzersperre"));
    }
    if tag("military") == "bunker" || tag("historic") == "bunker" || tag("building") == "bunker" {
        return Some((
            Art::Bunker,
            match tag("bunker_type") {
                "mg_nest" => "MG-Stand",
                "pillbox" | "blockhouse" => "Infanteriebunker",
                "gun_emplacement" => "Geschützstellung",
                "personnel_shelter" | "shelter" => "Unterstand",
                "observation" => "Beobachtungsposten",
                "command" => "Kommandoposten",
                "bomb_shelter" | "aerial_shelter" => "Schutzraum",
                "munitions" => "Munitionslager",
                "hardened_aircraft_shelter" => "Flugzeugunterstand",
                _ => "Bunker",
            },
        ));
    }

    let verfallen = !matches!(tag("ruins"), "" | "no");
    match tag("historic") {
        "castle" | "fort" | "tower" if verfallen => return Some((Art::Ruine, "Burgruine")),
        "castle" => {
            return Some((
                Art::Burg,
                match tag("castle_type") {
                    "stately" | "palace" | "chateau" => "Schloss",
                    "manor" | "maison" => "Herrenhaus",
                    "fortress" => "Festung",
                    "hillfort" | "castrum" => return Some((Art::Ruine, "Befestigung aus alter Zeit")),
                    "defensive" => "Burg",
                    _ => "Burg oder Schloss",
                },
            ));
        }
        "fort" => return Some((Art::Burg, "Festung")),
        "tower" => return Some((Art::Burg, "Historischer Turm")),
        "city_gate" => return Some((Art::Burg, "Stadttor")),
        "ruins" => return Some((Art::Ruine, "Ruine")),
        "archaeological_site" => return Some((Art::Ruine, "Archäologische Fundstelle")),
        "battlefield" => return Some((Art::Schlacht, "Schlachtfeld")),
        _ => {}
    }
    if tag("tourism") == "museum" {
        return Some((Art::Museum, "Museum"));
    }
    if let Some(gefunden) = gotteshaus(t).or_else(|| staat(t)) {
        return Some(gefunden);
    }
    match tag("historic") {
        "monument" => return Some((Art::Denkmal, "Denkmal")),
        "memorial" => {
            return Some(match tag("memorial") {
                "war_memorial" => (Art::Kriegsdenkmal, "Kriegsdenkmal"),
                "plaque" => (Art::Denkmal, "Gedenktafel"),
                "stone" => (Art::Denkmal, "Gedenkstein"),
                "stele" => (Art::Denkmal, "Stele"),
                "statue" => (Art::Denkmal, "Statue"),
                "bust" => (Art::Denkmal, "Büste"),
                "obelisk" => (Art::Denkmal, "Obelisk"),
                "sculpture" => (Art::Denkmal, "Skulptur"),
                "stolperstein" => (Art::Denkmal, "Stolperstein"),
                "cross" => (Art::Denkmal, "Gedenkkreuz"),
                _ => (Art::Denkmal, "Denkmal"),
            });
        }
        _ => {}
    }
    // Schaubergwerke und Aussichtspunkte in Ruinen sind nicht verlassen.
    if !["attraction", "theme_park", "viewpoint"].contains(&tag("tourism"))
        && let Some(gefunden) = verlassen(t)
    {
        return Some(gefunden);
    }
    match tag("tourism") {
        "viewpoint" => return Some((Art::Aussicht, "Aussichtspunkt")),
        "alpine_hut" => return Some((Art::Huette, "Berghütte")),
        "wilderness_hut" => return Some((Art::Huette, "Unbewartete Hütte")),
        "theme_park" => return Some((Art::Erlebnis, "Freizeitpark")),
        "zoo" => return Some((Art::Erlebnis, "Zoo oder Tierpark")),
        "aquarium" => return Some((Art::Erlebnis, "Aquarium")),
        "attraction" => match tag("attraction") {
            "summer_toboggan" | "alpine_coaster" => return Some((Art::Erlebnis, "Rodelbahn")),
            "maze" => return Some((Art::Erlebnis, "Labyrinth")),
            // Einzelne Gehege im Zoo
            "animal" => {}
            // Ohne Artikel und Website sind es meist Kleinigkeiten wie «Blumendeko».
            _ if ["wikidata", "wikipedia", "website", "contact:website"]
                .iter()
                .any(|k| t.contains_key(*k)) =>
            {
                return Some((Art::Erlebnis, "Sehenswürdigkeit"));
            }
            _ => {}
        },
        "hotel" => return Some((Art::Unterkunft, "Hotel")),
        "guest_house" => return Some((Art::Unterkunft, "Pension")),
        "hostel" => return Some((Art::Unterkunft, "Hostel")),
        "motel" => return Some((Art::Unterkunft, "Motel")),
        "camp_site" => return Some((Art::Unterkunft, "Campingplatz")),
        _ => {}
    }
    if ["heurige", "buschenschank"].iter().any(|k| tag("cuisine").contains(k)) {
        return Some((Art::Wirtschaft, "Heuriger"));
    }
    match tag("amenity") {
        "fast_food" if tag("cuisine").contains("sausage") => return Some((Art::Wirtschaft, "Würstelstand")),
        "restaurant" => return Some((Art::Wirtschaft, "Restaurant")),
        "cafe" => return Some((Art::Wirtschaft, "Café")),
        "biergarten" => return Some((Art::Wirtschaft, "Gartenwirtschaft")),
        _ => {}
    }
    if tag("waterway") == "waterfall" {
        return Some((Art::Natur, "Wasserfall"));
    }
    if tag("natural") == "water" {
        return match tag("water") {
            "" | "lake" => Some((Art::Natur, "See")),
            "reservoir" => Some((Art::Natur, "Stausee")),
            "pond" => Some((Art::Natur, "Weiher")),
            _ => None,
        };
    }
    if tag("landuse") == "winter_sports" {
        return Some((Art::Ski, "Skigebiet"));
    }
    if tag("natural") == "spring" {
        return Some((Art::Wasser, "Quelle mit Trinkwasser"));
    }
    if tag("amenity") == "drinking_water" || tag("amenity") == "fountain" && tag("drinking_water") == "yes" {
        return Some((Art::Wasser, "Trinkwasser"));
    }
    if verfallen {
        return Some((
            Art::Ruine,
            match tag("building") {
                "church" | "chapel" | "cathedral" => "Kirchenruine",
                "monastery" => "Klosterruine",
                _ => "Ruine",
            },
        ));
    }
    stadt(t)
}

/// Kirchen und Klöster mit einem Eintrag in Wikidata, sonst kämen Tausende Hauskapellen dazu.
fn gotteshaus(t: &Tags) -> Option<(Art, &'static str)> {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");
    if !t.contains_key("wikidata") {
        return None;
    }
    let typ = match (tag("amenity"), tag("historic")) {
        ("monastery", _) | (_, "monastery") => "Kloster",
        ("place_of_worship", _) => match (tag("religion"), tag("building")) {
            ("christian" | "", "chapel") => "Kapelle",
            ("christian" | "", "cathedral") => "Kathedrale",
            ("christian" | "", _) => "Kirche",
            ("muslim", _) => "Moschee",
            ("jewish", _) => "Synagoge",
            ("buddhist" | "hindu" | "sikh", _) => "Tempel",
            _ => "Gotteshaus",
        },
        _ => return None,
    };
    Some((Art::Kirche, typ))
}

/// Wo ein Land, ein Kanton oder eine Stadt regiert wird. Es zählt der Name, denn als Behörden sind auch Passbüros und
/// Feuerwehren eingetragen.
fn staat(t: &Tags) -> Option<(Art, &'static str)> {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");
    let name = tag("name").to_lowercase();
    let heisst = |worte: &[&str]| worte.iter().any(|w| name.contains(w));
    if heisst(&["nationalbank", "liechtensteinische landesbank"]) && tag("amenity") != "fast_food" {
        return Some((Art::Staat, "Staatsbank"));
    }
    let amt = ["townhall", "courthouse"].contains(&tag("amenity"))
        || tag("amenity") == "parliament"
        || ["government", "parliament"].contains(&tag("building"))
        || tag("office") == "government"
        || t.contains_key("government");
    if !amt || heisst(&["bezirksgericht", "regionalgericht", "schlichtung", "justizanstalt"]) {
        return None;
    }
    let typen: [(&str, &[&str]); 6] = [
        (
            "Parlament",
            &[
                "bundeshaus",
                "parlament",
                "landtag",
                "parlement",
                "grossrats",
                "grand conseil",
            ],
        ),
        (
            "Regierungsgebäude",
            &[
                "regierung",
                "kanzleramt",
                "präsidentschaft",
                "landhaus",
                "gouvernement",
                "governo",
            ],
        ),
        ("Ministerium", &["bundesministerium"]),
        ("Gericht", &["gericht", "tribunal", "justiz", "justice"]),
        (
            "Rathaus",
            &[
                "rathaus",
                "stadthaus",
                "hôtel de ville",
                "maison de ville",
                "municipio",
                "palazzo civico",
            ],
        ),
        (
            "Internationale Organisation",
            &[
                "united nations",
                "nations unies",
                "vereinte nationen",
                "palais des nations",
            ],
        ),
    ];
    typen
        .iter()
        .find(|(_, worte)| heisst(worte))
        .map(|(typ, _)| (Art::Staat, *typ))
}

/// Verlassene Gebäude, Bahnen und Bergwerke. Ehemalige Lager sind Gedenkorte und gehören nicht dazu.
fn verlassen(t: &Tags) -> Option<(Art, &'static str)> {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");
    let ist = |k: &str| !matches!(tag(k), "" | "no");
    let bergwerk = tag("historic") == "mine";
    let etwas = |wort: &str| t.keys().any(|k| k.contains(wort));
    if tag("abandoned:amenity") == "prison_camp"
        // Davon steht nichts mehr, und verlassene Weiler ohne Gebäude sind nur ein Name auf der Karte.
        || etwas("demolished:")
        || tag("place") == "locality"
        || !(bergwerk || ist("abandoned") || ist("abandoned:building") || ist("abandoned:tourism"))
    {
        return None;
    }
    Some((
        Art::Lost,
        if bergwerk {
            "Stillgelegtes Bergwerk"
        } else if etwas("aerialway") {
            "Stillgelegte Seilbahn"
        } else if [tag("tourism"), tag("building"), tag("abandoned:tourism")].contains(&"hotel") {
            "Verlassenes Hotel"
        } else if etwas("railway")
            || tag("historic") == "railway"
            || tag("route") == "tracks"
            || [tag("building"), tag("abandoned:building")].contains(&"train_station")
        {
            "Stillgelegte Bahn"
        } else if ["church", "chapel"].contains(&tag("abandoned:building")) {
            "Verlassene Kirche"
        } else {
            "Verlassener Ort"
        },
    ))
}

/// Dateiname bei Wikimedia Commons, wenn jemand das Bild direkt beim Ort eingetragen hat
fn bild(t: &Tags) -> Option<String> {
    ["wikimedia_commons", "image"].iter().find_map(|k| {
        let wert = t.get(*k)?.split(';').next()?.trim();
        match wert.split_once("File:") {
            Some((davor, name)) if davor.is_empty() || davor.contains("//commons.wikimedia.org/") => {
                bilder::datei(name)
            }
            None if wert.contains("//upload.wikimedia.org/wikipedia/commons/") && !wert.contains("/thumb/") => {
                bilder::datei(wert.rsplit('/').next()?)
            }
            _ => None,
        }
    })
}

/// Was Maply nur in Städten holt, siehe `WIEN` in main.rs
fn stadt(t: &Tags) -> Option<(Art, &'static str)> {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");
    match (tag("amenity"), tag("leisure")) {
        ("theatre", _) if tag("theatre:genre").contains("opera") || tag("name").to_lowercase().contains("oper") => {
            return Some((Art::Erlebnis, "Oper"));
        }
        ("theatre", _) => return Some((Art::Erlebnis, "Theater")),
        ("marketplace", _) => return Some((Art::Erlebnis, "Markt")),
        ("planetarium", _) => return Some((Art::Erlebnis, "Planetarium")),
        (_, "water_park") => return Some((Art::Erlebnis, "Bad")),
        _ => {}
    }
    // Der Rest braucht einen Eintrag in Wikidata, sonst kämen Hunderte Grünflächen und Hauskapellen dazu.
    if !t.contains_key("wikidata") {
        return None;
    }
    Some(match (tag("amenity"), tag("leisure")) {
        ("fountain", _) => (Art::Denkmal, "Brunnen"),
        ("public_bath", _) => (Art::Erlebnis, "Bad"),
        (_, "park" | "garden") => (Art::Natur, "Park"),
        (_, "nature_reserve") => (Art::Natur, "Naturschutzgebiet"),
        _ if tag("landuse") == "cemetery" => (Art::Denkmal, "Friedhof"),
        _ if tag("tourism") == "gallery" => (Art::Museum, "Galerie"),
        _ if tag("man_made") == "observatory" => (Art::Erlebnis, "Sternwarte"),
        _ if ["tower", "water_tower"].contains(&tag("man_made")) => (Art::Erlebnis, "Turm"),
        _ if t.contains_key("building") => (Art::Erlebnis, "Bekanntes Gebäude"),
        _ => return None,
    })
}

fn zugang(t: &Tags) -> &'static str {
    let tag = |k: &str| t.get(k).map(String::as_str).unwrap_or("");
    match tag("access") {
        "yes" | "public" | "permissive" => "öffentlich",
        "permit" => "mit Bewilligung",
        "no" | "private" => "nur von aussen",
        _ if tag("tourism") == "museum" => "öffentlich",
        _ => "unbekannt",
    }
}

pub fn ort(e: &Element) -> Option<Ort> {
    let t = &e.tags;
    let punkt = e.center.as_ref();
    let lon = e.lon.or(punkt.map(|p| p.lon))?;
    let lat = e.lat.or(punkt.map(|p| p.lat))?;
    let (art, typ) = bestimme(t)?;
    let text = |k: &str| t.get(k).map(|w| w.trim().to_owned()).filter(|w| !w.is_empty());

    // «n» für Punkte, «w» für Wege, «r» für Relationen, wie in OpenStreetMap üblich
    let mut o = Ort::neu(format!("{}{}", &e.typ[..1], e.id), art, lon, lat, typ);
    o.name = text("name:de").or_else(|| text("name"));
    o.wiki = text("wikipedia").and_then(|w| artikel(&w));
    // Mehrere Einträge sind mit Strichpunkt getrennt, der erste genügt.
    o.wikidata = text("wikidata")
        .and_then(|w| w.split(';').next().map(|q| q.trim().to_owned()))
        .filter(|q| q.len() > 1 && q.starts_with('Q') && q[1..].bytes().all(|b| b.is_ascii_digit()));

    // Einzelne Filialen der Staatsbanken haben keinen eigenen Eintrag.
    if typ == "Staatsbank" && o.wikidata.is_none() {
        o.wikidata = o.name.as_deref().map(|n| {
            let nummer = match n.chars().next() {
                Some('S') => "Q597394",
                Some('L') => "Q615886",
                _ => "Q670723",
            };
            nummer.to_owned()
        });
    }

    let nur_mit_name = [
        Art::Erlebnis,
        Art::Natur,
        Art::Ski,
        Art::Kirche,
        Art::Staat,
        Art::Lost,
        Art::Wirtschaft,
        Art::Unterkunft,
    ];
    if nur_mit_name.contains(&art) && (o.name.is_none() || t.get("access").is_some_and(|a| a == "private")) {
        return None;
    }
    if art == Art::Ruine
        && t.get("historic").is_some_and(|h| h == "ruins")
        && o.name.is_none()
        && o.wiki.is_none()
        && o.wikidata.is_none()
    {
        return None;
    }
    if art == Art::Wasser {
        return Some(o);
    }
    o.bild = bild(t);
    o.text = text("inscription");
    o.web = text("website")
        .or_else(|| text("contact:website"))
        .and_then(|w| weblink(&w));
    o.offen = text("opening_hours");
    o.hoehe = text("ele")
        .and_then(|h| h.trim_end_matches('m').trim().parse::<f64>().ok())
        .map(|h| h.round() as i32);
    if art == Art::Bunker {
        o.zugang = Some(zugang(t));
    }
    Some(o)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn aus(tags: &[(&str, &str)]) -> Option<Ort> {
        ort(&Element {
            typ: "way".into(),
            id: 42,
            lon: Some(8.590_312_345),
            lat: Some(46.647_3),
            center: None,
            tags: tags.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect(),
        })
    }

    #[test]
    fn suworow_denkmal() {
        let o = aus(&[
            ("historic", "monument"),
            ("name", "Suworowdenkmal"),
            ("wikipedia", "de:Suworow-Denkmal"),
            ("wikidata", "Q655895"),
        ])
        .unwrap();
        assert_eq!((o.art, o.lon), (Art::Denkmal, 8.59031));
        assert_eq!(o.wiki.as_deref(), Some("de:Suworow-Denkmal"));
        assert_eq!(o.wikidata.as_deref(), Some("Q655895"));
        assert_eq!((o.zugang, o.id.as_str()), (None, "w42"));
    }

    #[test]
    fn burg_schloss_ruine() {
        assert_eq!(
            aus(&[("historic", "castle"), ("castle_type", "stately")]).unwrap().typ,
            "Schloss"
        );
        assert_eq!(aus(&[("historic", "castle"), ("ruins", "no")]).unwrap().art, Art::Burg);
        assert_eq!(
            aus(&[("historic", "castle"), ("ruins", "yes")]).unwrap().art,
            Art::Ruine
        );
        assert!(aus(&[("historic", "ruins"), ("ruins", "building")]).is_none());
        assert!(aus(&[("historic", "ruins"), ("name", "Alt Falkenstein")]).is_some());
    }

    #[test]
    fn militaer_ist_getrennt() {
        assert_eq!(
            aus(&[("historic", "memorial"), ("memorial", "war_memorial")])
                .unwrap()
                .art,
            Art::Kriegsdenkmal
        );
        assert_eq!(
            aus(&[("barrier", "tank_trap"), ("military", "bunker")]).unwrap().art,
            Art::Sperre
        );
        // Als Museum erschlossene Bunker bleiben Bunker, aber öffentlich.
        let museum = aus(&[("military", "bunker"), ("tourism", "museum")]).unwrap();
        assert_eq!((museum.art, museum.zugang), (Art::Bunker, Some("öffentlich")));
    }

    #[test]
    fn zugang_von_bunkern() {
        let z = |a: &str| aus(&[("military", "bunker"), ("access", a)]).unwrap().zugang.unwrap();
        assert_eq!(
            [z("yes"), z("private"), z("permit"), z("unknown")],
            ["öffentlich", "nur von aussen", "mit Bewilligung", "unbekannt"]
        );
    }

    #[test]
    fn nur_echte_weblinks() {
        assert_eq!(weblink("www.burg.ch").as_deref(), Some("https://www.burg.ch"));
        assert_eq!(weblink("https://a.ch; https://b.ch").as_deref(), Some("https://a.ch"));
        assert_eq!(weblink("javascript:alert(1)"), None);
        assert_eq!(weblink("info@burg.ch"), None);
    }

    #[test]
    fn artikel_mit_sprache() {
        assert_eq!(
            artikel("fr:Château de Chillon#Histoire").as_deref(),
            Some("fr:Château de Chillon")
        );
        assert_eq!(artikel("Capanna Alpe di Prou"), None);
        assert_eq!(artikel("https://de.wikipedia.org/wiki/Burg"), None);
    }

    #[test]
    fn stadt_wien() {
        let typ = |tags: &[(&str, &str)]| {
            aus(&[tags, &[("name", "Wiener Beispiel"), ("wikidata", "Q1")]].concat()).map(|o| (o.art, o.typ))
        };
        let ist = |art, typ: &str| Some((art, typ.to_owned()));
        assert_eq!(
            typ(&[("amenity", "place_of_worship"), ("religion", "jewish")]),
            ist(Art::Kirche, "Synagoge")
        );
        assert_eq!(typ(&[("amenity", "fountain")]), ist(Art::Denkmal, "Brunnen"));
        assert_eq!(
            typ(&[("amenity", "fountain"), ("drinking_water", "yes")]),
            ist(Art::Wasser, "Trinkwasser")
        );
        assert_eq!(
            typ(&[("amenity", "restaurant"), ("cuisine", "heuriger")]),
            ist(Art::Wirtschaft, "Heuriger")
        );
        assert!(aus(&[("leisure", "park"), ("name", "Grünfläche")]).is_none());
    }

    #[test]
    fn staat_und_verlassenes() {
        let q = ("wikidata", "Q1");
        let typ = |tags: &[(&str, &str)]| aus(tags).map(|o| (o.art, o.typ));
        let ist = |art, typ: &str| Some((art, typ.to_owned()));
        assert_eq!(
            typ(&[
                ("building", "government"),
                ("name", "Bundeshaus – Parlamentsgebäude"),
                q
            ]),
            ist(Art::Staat, "Parlament")
        );
        assert_eq!(
            typ(&[("amenity", "bank"), ("name", "Schweizerische Nationalbank")]),
            ist(Art::Staat, "Staatsbank")
        );
        assert_eq!(typ(&[("office", "government"), ("name", "Passbüro"), q]), None);
        assert_eq!(
            typ(&[("amenity", "courthouse"), ("name", "Bezirksgericht Uster"), q]),
            None
        );
        // Ein Schloss mit Rathaus bleibt ein Schloss.
        let schloss = [("historic", "castle"), ("amenity", "townhall"), ("name", "Rathaus"), q];
        assert_eq!(typ(&schloss).unwrap().0, Art::Burg);

        let n = ("name", "X");
        assert_eq!(
            typ(&[("abandoned", "yes"), ("tourism", "hotel"), n]),
            ist(Art::Lost, "Verlassenes Hotel")
        );
        assert_eq!(
            typ(&[("historic", "mine"), n]),
            ist(Art::Lost, "Stillgelegtes Bergwerk")
        );
        assert_eq!(
            typ(&[("historic", "mine"), ("tourism", "museum"), n]).unwrap().0,
            Art::Museum
        );
        assert_eq!(
            typ(&[("abandoned", "yes"), ("abandoned:amenity", "prison_camp"), n]),
            None
        );
        for weg in [("demolished:bridge", "yes"), ("place", "locality")] {
            assert_eq!(typ(&[("abandoned", "yes"), weg, n]), None);
        }
        assert_eq!(
            typ(&[("amenity", "fast_food"), ("name", "Würstelstand bei der Nationalbank")]),
            None
        );
        assert_eq!(
            typ(&[("ruins", "yes"), ("building", "church"), n]),
            ist(Art::Ruine, "Kirchenruine")
        );
    }

    #[test]
    fn eingetragene_bilder() {
        let bild = |k: &str, w: &str| aus(&[("historic", "castle"), (k, w)]).unwrap().bild;
        assert_eq!(
            bild("wikimedia_commons", "File:Burg_A.jpg").as_deref(),
            Some("Burg A.jpg")
        );
        assert_eq!(
            bild(
                "image",
                "https://commons.wikimedia.org/wiki/File:Bundeshaus_Bern_2009,_Flooffy.jpg"
            )
            .as_deref(),
            Some("Bundeshaus Bern 2009, Flooffy.jpg")
        );
        assert_eq!(
            bild(
                "image",
                "https://upload.wikimedia.org/wikipedia/commons/8/81/Tarasptrinkhalle.jpg"
            )
            .as_deref(),
            Some("Tarasptrinkhalle.jpg")
        );
        assert_eq!(bild("wikimedia_commons", "Category:Burg"), None);
        assert_eq!(bild("image", "https://example.org/File:Burg.jpg"), None);
    }

    #[test]
    fn ausflugsziele() {
        let art = |tags: &[(&str, &str)]| aus(tags).map(|o| (o.art, o.typ));
        let n = ("name", "X");
        assert_eq!(
            art(&[("tourism", "attraction"), ("wikidata", "Q27479921"), n]),
            Some((Art::Erlebnis, "Sehenswürdigkeit".into()))
        );
        assert_eq!(art(&[("tourism", "attraction"), n]), None);
        let gehege = [
            ("tourism", "attraction"),
            ("attraction", "animal"),
            ("website", "https://a.ch"),
            n,
        ];
        assert_eq!(art(&gehege), None);
        // Eine Burg bleibt eine Burg, ein Hotel mit Restaurant ein Hotel.
        assert_eq!(
            art(&[("historic", "castle"), ("tourism", "attraction"), n]).unwrap().0,
            Art::Burg
        );
        assert_eq!(
            art(&[("tourism", "hotel"), ("amenity", "restaurant"), n]).unwrap().0,
            Art::Unterkunft
        );
        assert_eq!(art(&[("amenity", "cafe")]), None);
        assert_eq!(art(&[("natural", "water"), ("water", "river"), n]), None);
        assert_eq!(art(&[("natural", "water"), n]), Some((Art::Natur, "See".into())));
        assert_eq!(art(&[("landuse", "winter_sports"), n]).unwrap().0, Art::Ski);
    }

    #[test]
    fn hoehe_und_kaputte_angaben() {
        let o = aus(&[("tourism", "alpine_hut"), ("ele", "2570.5 m"), ("wikidata", "kaputt")]).unwrap();
        assert_eq!((o.hoehe, o.wikidata), (Some(2571), None));
        assert!(aus(&[("highway", "path")]).is_none());
    }
}
