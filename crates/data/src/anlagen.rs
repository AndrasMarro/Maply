//! Das Inventar der Kampf- und Führungsbauten (ADAB) von armasuisse: Bunker, Sperren und Festungen mit Baugeschichte.
//!
//! Die Objektblätter gibt es nur als PDF, eines pro Kanton. Sie ändern sich kaum, darum liegen sie fertig gelesen im
//! Repo. Neu lesen:
//!
//! ```sh
//! while read -r ort url; do
//!   curl -sfL "$url" -o "$ort.pdf" && pdftotext -layout -enc UTF-8 "$ort.pdf" "blaetter/$ort.txt"
//! done < crates/data/anlagen.txt
//! cargo run --release -p maply-data -- web/public/daten anlagen blaetter
//! ```

use crate::{
    osm::{Art, Ort},
    quellen::Ergebnis,
};
use maply_core::{distance_m, to_wgs84};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fs, path::Path};

const BLAETTER: &str = include_str!("../anlagen.txt");
/// So nah beieinander ist ein Bunker in OpenStreetMap derselbe wie im Inventar.
const GLEICH_M: f64 = 40.0;

/// Eine Datei pro Kanton, die App lädt sie erst mit der ersten Anlage.
#[derive(Default, Deserialize, Serialize)]
struct Datei {
    pdf: String,
    anlagen: BTreeMap<String, Anlage>,
}

/// Gegenstück zu `Blatt` in `web/src/anlagen.ts`
#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Anlage {
    pub art: Option<Art>,
    pub lon: f64,
    pub lat: f64,
    pub typ: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub name: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    gemeinde: String,
    /// Weitere Namen und der Name der Sperrstelle
    #[serde(skip_serializing_if = "String::is_empty")]
    auch: String,
    /// Was die Anlage zuletzt war, wenn sie umgenutzt wurde
    #[serde(skip_serializing_if = "String::is_empty")]
    spaeter: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    text: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    material: String,
    /// Wer sie entwarf und baute
    #[serde(skip_serializing_if = "String::is_empty")]
    erbauer: String,
    /// `ganz`, `teils` oder `dokumentiert`: was das Inventar zu erhalten empfiehlt
    #[serde(skip_serializing_if = "String::is_empty")]
    pub wert: String,
    /// Bedeutung der Sperrstelle: national, regional oder lokal
    #[serde(skip_serializing_if = "String::is_empty")]
    bedeutung: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    warum: String,
    /// `verkauft` oder `zurückgebaut`
    #[serde(skip_serializing_if = "String::is_empty")]
    pub stand: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    jahr: String,
    /// Wann und was, in der Reihenfolge des Blatts
    #[serde(skip_serializing_if = "Vec::is_empty")]
    geschichte: Vec<(String, String)>,
    #[serde(skip_serializing_if = "String::is_empty")]
    besonderes: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    inschrift: String,
}

/// Was hinter jeder Überschrift folgt. Links steht sie im Blatt, rechts der Name des Felds.
const FELDER: &[(&str, &str)] = &[
    ("Gemeinde", "gemeinde"),
    ("Commune", "gemeinde"),
    ("Flurname", "name"),
    ("Toponyme", "name"),
    ("Koordinaten", "name"),
    ("Namensvarianten", "name"),
    ("Variantes", "name"),
    ("Coordonnées", "name"),
    ("Erste Nutzung", "nutzung"),
    ("Type d'ouvrage originel", "nutzung"),
    ("Aktueller Bautyp", "heute"),
    ("Type d'ouvrage actuel", "heute"),
    ("Objektbeschreibung", "text"),
    ("Description", "text"),
    ("Projektverfasser", "bau"),
    ("Projet", "bau"),
    ("Ersteller", "bau"),
    ("Constructeur", "bau"),
    ("Unternehmen", "bau"),
    ("Entreprise", "bau"),
    ("Konstruktion", "bau"),
    ("Construction", "bau"),
    ("Inventar-Einstufung ADAB", ""),
    ("Classement ADAB", ""),
    ("Objekt", "wert"),
    ("Objet", "wert"),
    ("in Sperrstelle", "bedeutung"),
    ("Barrage", "bedeutung"),
    ("Begründung", "warum"),
    ("Justification", "warum"),
    ("Inventarstatus ADAB", "stand"),
    ("État ADAB", "stand"),
    ("Inventar Denkmalschutzobjekte", ""),
    ("Beurteilung Zustand", ""),
    ("Évaluation en", ""),
    ("Baugeschichte", "geschichte"),
    ("L’histoire du batî", "geschichte"),
    ("Besondere Eigenschaften", "besonderes"),
    ("Particularités", "besonderes"),
    ("Inschriften und Raumschmuck", "inschrift"),
    ("Inscriptions et décorations", "inschrift"),
    ("Quellen", ""),
    ("Indication des sources", ""),
];
/// Diese Überschriften stehen allein. Im Fliesstext darf eine Zeile mit denselben Wörtern beginnen.
const ALLEIN: &[&str] = &["Objektbeschreibung", "Description", "Begründung", "Justification"];

/// Die Reihenfolge steht fest. So hält der Text einer Beschreibung, der mit «Konstruktion» beginnt, nichts auf.
fn lies(blatt: &str) -> Option<(String, Anlage)> {
    let mut zeilen = blatt.lines();
    // Teile einer Anlage tragen dieselbe Nummer mit einem Zusatz: «AG_T 01602 03   35472/TB».
    let nummer = zeilen.next()?.trim().split("  ").next()?;
    let kennung: String = nummer.chars().filter(char::is_ascii_alphanumeric).collect();
    let mut felder: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    let (mut feld, mut naechstes) = ("", 0);
    let mut stelle = None;
    for zeile in zeilen {
        let kurz = zeile.trim();
        if kurz.is_empty() || ist_rand(kurz) {
            continue;
        }
        // Gegen 120 Blätter gelten für mehrere gleiche Unterstände. Die Liste dazu gehört zu keinem Feld.
        if kurz.to_lowercase().starts_with("* gilt auch für") {
            feld = "";
            continue;
        }
        let mut rest = kurz;
        // Überschriften stehen immer am linken Rand.
        if !zeile.starts_with(' ') || zeile.starts_with('\u{c}') {
            let kopf = FELDER.iter().enumerate().skip(naechstes).find(|(_, (titel, _))| {
                kurz.strip_prefix(titel).is_some_and(|r| {
                    r.is_empty()
                        || !ALLEIN.contains(titel) && (r.starts_with("  ") || r.starts_with(' ') && titel.contains(' '))
                })
            });
            if let Some((i, (titel, name))) = kopf {
                (feld, naechstes) = (name, i + 1);
                rest = kurz[titel.len()..].trim();
            }
        }
        if feld == "name" && stelle.is_none() {
            stelle = koordinaten(rest);
            if stelle.is_some() {
                continue;
            }
        }
        if !rest.is_empty() {
            felder.entry(feld).or_default().push(rest.to_owned());
        }
    }
    let (lon, lat) = stelle?;
    let nimm = |feld: &str| felder.get(feld).map(Vec::as_slice).unwrap_or_default();
    let absatz = |feld: &str| fliesstext(nimm(feld));

    let nutzung = nimm("nutzung").first().map(String::as_str).unwrap_or_default();
    let heute = nimm("heute").first().map(String::as_str).unwrap_or_default();
    // Fehlt die erste Nutzung, sagt der heutige Bautyp, was es ist.
    let (art, typ) = bautyp(nutzung)
        .or_else(|| bautyp(heute))
        .unwrap_or((Art::Bunker, "Verteidigungsanlage"));
    let spaeter = bautyp(heute).map_or("", |(_, t)| t);

    let namen = nimm("name");
    let erster = namen.first().map(String::as_str).unwrap_or_default();
    let gemeinde = nimm("gemeinde").first().map(String::as_str).unwrap_or_default();
    let gemeinde = ["  ", " Localité", " Ortsteil"]
        .iter()
        .fold(gemeinde, |g, bis| g.split(bis).next().unwrap_or(g))
        .trim();
    let deutsch = !["fr", "ge", "ju", "ne", "vd", "vs", "ti"].contains(&&*kennung[..2].to_lowercase());
    let mut name = schreibweise(erster, deutsch);
    let mut auch: Vec<&str> = Vec::new();
    let alle = fliesstext(namen.get(1..).unwrap_or_default());
    for n in alle.split([';', ',']).map(str::trim) {
        // Zuerst steht der Name in Grossbuchstaben ohne Umlaute, dahinter oft richtig geschrieben.
        if n.chars().any(char::is_lowercase) && vergleichbar(n) == vergleichbar(erster) {
            name = schreibweise(n, deutsch);
            continue;
        }
        let bekannt = |a: &str| a.eq_ignore_ascii_case(n) || a.to_lowercase() == n.to_lowercase();
        if n.chars().count() > 2 && !bekannt(erster) && !bekannt(gemeinde) && !auch.iter().any(|a| bekannt(a)) {
            auch.push(n);
        }
    }

    const KEINE: &[&str] = &["entrepreneur", "impresa", "vorgefertigt)", "barri"];
    let bau = nimm("bau");
    let material = bau.last().map(|b| werkstoff(b)).unwrap_or_default();
    // Die letzte Zeile nennt den Werkstoff, ausser sie fehlt.
    let erbauer: Vec<&str> = bau[..bau.len() - usize::from(!material.is_empty())]
        .iter()
        .map(String::as_str)
        .filter(|b| b.len() > 2 && werkstoff(b).is_empty() && !KEINE.iter().any(|k| b.to_lowercase().contains(k)))
        .collect();

    let status = absatz("stand");
    let jahr = status
        .split_whitespace()
        .find(|w| w.len() == 4 && w.parse::<u16>().is_ok_and(|j| j > 1900));
    let stand = match status.split_whitespace().next().unwrap_or_default() {
        "RÜCKBAU" => "zurückgebaut",
        "VERKAUFT" => "verkauft",
        _ => "",
    };
    let wert = absatz("wert").to_lowercase();
    let wert = if wert.contains("integral") {
        "ganz"
    } else if wert.contains("teilweise") {
        "teils"
    } else if wert.contains("dokumentieren") {
        "dokumentiert"
    } else {
        ""
    };
    let bedeutung = absatz("bedeutung").to_lowercase();
    let bedeutung = ["national", "regional", "lokal"]
        .into_iter()
        .find(|b| bedeutung.starts_with(b));

    let anlage = Anlage {
        art: Some(art),
        lon,
        lat,
        typ: typ.into(),
        name,
        gemeinde: gemeinde.into(),
        auch: auch.join(", "),
        spaeter: if spaeter == typ { "" } else { spaeter }.into(),
        text: absatz("text"),
        material,
        erbauer: erbauer.join(", "),
        wert: wert.into(),
        bedeutung: bedeutung.unwrap_or_default().into(),
        warum: absatz("warum"),
        stand: stand.into(),
        jahr: if stand.is_empty() { None } else { jahr }.unwrap_or_default().into(),
        geschichte: geschichte(nimm("geschichte")),
        besonderes: absatz("besonderes"),
        inschrift: absatz("inschrift"),
    };
    Some((kennung.to_lowercase(), anlage))
}

/// Kopf- und Fusszeilen jeder Seite
fn ist_rand(zeile: &str) -> bool {
    [
        "Inventar der Kampf",
        "Inventaire des ouvrages",
        "Eidgenössisches Departement",
        "Bevölkerungsschutz und Sport",
    ]
    .iter()
    .any(|a| zeile.starts_with(a))
        || zeile == "armasuisse Immobilien"
        || (zeile.starts_with("Seite ") && zeile.contains(" von "))
        || (zeile.starts_with("page ") && zeile.contains(" de "))
}

/// Zwei Zahlen im Landesnetz. Die Romandie nutzt teils noch das alte Netz ohne die führende 2 und 1.
fn koordinaten(zeile: &str) -> Option<(f64, f64)> {
    let mut zahlen = zeile.split_whitespace().map(|w| w.parse::<f64>().ok());
    let (mut ost, mut nord) = (zahlen.next()??, zahlen.next()??);
    if ost < 1e6 {
        ost += 2e6;
    }
    if nord < 1e6 {
        nord += 1e6;
    }
    let da = (2_480_000.0..2_840_000.0).contains(&ost) && (1_070_000.0..1_300_000.0).contains(&nord);
    da.then(|| to_wgs84(ost, nord))
        .map(|(lon, lat)| ((lon * 1e5).round() / 1e5, (lat * 1e5).round() / 1e5))
}

/// Setzt umbrochene Zeilen wieder zusammen. In den Blättern stehen getrennte Wörter auch mitten in der Zeile.
fn fliesstext(zeilen: &[String]) -> String {
    const EIGEN: &[&str] = &[
        "und", "oder", "bzw.", "sowie", "resp.", "u.", "als", "et", "ou", "e", "o", "ed",
    ];
    let mut text = String::new();
    for wort in zeilen.iter().flat_map(|z| z.split_whitespace()) {
        let getrennt = text.strip_suffix('-').is_some_and(|t| t.ends_with(char::is_alphabetic));
        if getrennt && wort.starts_with(char::is_lowercase) && !EIGEN.contains(&wort) {
            text.pop();
        } else if !text.is_empty() && !(getrennt && wort.starts_with(char::is_uppercase)) {
            text.push(' ');
        }
        text.push_str(wort);
    }
    text
}

fn vergleichbar(name: &str) -> String {
    let klein = name
        .to_lowercase()
        .replace('ä', "ae")
        .replace('ö', "oe")
        .replace('ü', "ue");
    klein.chars().filter(|c| c.is_alphanumeric()).collect()
}

/// Aus «OBER CHAESEREN II» wird «Ober Chäseren II».
fn schreibweise(name: &str, deutsch: bool) -> String {
    const KLEIN: &[&str] = &[
        "di", "del", "della", "de", "des", "du", "la", "le", "les", "sur", "sous", "der", "die", "das", "am", "im",
        "an", "in", "bei", "beim", "und", "von",
    ];
    let gemischt = name.chars().any(char::is_lowercase);
    let wort = |(i, w): (usize, &str)| {
        // In «Furka KP West» bleibt die Abkürzung, wie sie ist.
        if gemischt && (w.chars().count() < 4 || w.chars().any(char::is_lowercase)) {
            return w.to_owned();
        }
        let klein = w.to_lowercase();
        if i > 0 && KLEIN.contains(&klein.as_str()) {
            return klein;
        }
        if w.chars().all(|c| "IVX".contains(c)) || w.chars().any(|c| c.is_ascii_digit()) {
            return w.to_owned();
        }
        let mut wort = String::new();
        for c in klein.chars() {
            let vorher = wort.chars().next_back();
            // «ue» nach einem Selbstlaut ist keiner: Blauen, Neuenhof, Quellen.
            let umlaut = match (vorher, c) {
                (Some('a'), 'e') => 'ä',
                (Some('o'), 'e') => 'ö',
                (Some('u'), 'e') => 'ü',
                (Some('A'), 'e') => 'Ä',
                (Some('O'), 'e') => 'Ö',
                (Some('U'), 'e') => 'Ü',
                _ => ' ',
            };
            let davor = wort.chars().rev().nth(1);
            if deutsch && !gemischt && umlaut != ' ' && !davor.is_some_and(|d| "aeiouqAEIOUQ".contains(d)) {
                wort.pop();
                wort.push(umlaut);
            } else if vorher.is_none_or(|v| !v.is_alphabetic()) {
                wort.extend(c.to_uppercase());
            } else {
                wort.push(c);
            }
        }
        wort
    };
    name.split_whitespace()
        .enumerate()
        .map(wort)
        .collect::<Vec<_>>()
        .join(" ")
}

/// Die Blätter kürzen ab und nennen alles in zwei Sprachen. Was weiter oben steht, gewinnt.
fn bautyp(text: &str) -> Option<(Art, &'static str)> {
    const TYPEN: &[(&str, Art, &str)] = &[
        ("pz bar bahn", Art::Sperre, "Bahnsperre"),
        ("pz bar", Art::Sperre, "Strassensperre"),
        ("strassensperre", Art::Sperre, "Strassensperre"),
        ("bachsperre", Art::Sperre, "Bachsperre"),
        ("minensperre", Art::Sperre, "Minensperre"),
        ("bar mi", Art::Sperre, "Minensperre"),
        ("gph", Art::Sperre, "Panzersperre"),
        ("zuckerstock", Art::Sperre, "Panzersperre"),
        ("sperre", Art::Sperre, "Panzersperre"),
        ("tb magazin", Art::Bunker, "Magazin für Barrikaden"),
        ("mun", Art::Bunker, "Munitionslager"),
        ("artilleriewerk", Art::Bunker, "Artilleriewerk"),
        ("artilleriefort", Art::Bunker, "Artilleriefort"),
        ("artilleriebunker", Art::Bunker, "Artilleriebunker"),
        ("infanteriebunker", Art::Bunker, "Infanteriebunker"),
        ("infanteriewerk", Art::Bunker, "Infanteriewerk"),
        ("kp anlage", Art::Bunker, "Kommandoposten"),
        ("art kp", Art::Bunker, "Kommandoposten"),
        ("beobachter", Art::Bunker, "Beobachtungsposten"),
        ("tankabwehr", Art::Bunker, "Panzerabwehrstellung"),
        ("tankbüchse", Art::Bunker, "Panzerabwehrstellung"),
        ("ik-stand", Art::Bunker, "Geschützstellung"),
        ("geschützstand", Art::Bunker, "Geschützstellung"),
        ("bttr", Art::Bunker, "Geschützstellung"),
        ("mw-stellung", Art::Bunker, "Minenwerferstellung"),
        ("mg-werk", Art::Bunker, "MG-Werk"),
        ("mg-stand", Art::Bunker, "MG-Stand"),
        ("lmg", Art::Bunker, "MG-Stand"),
        ("sanität", Art::Bunker, "Sanitätsposten"),
        ("san ", Art::Bunker, "Sanitätsposten"),
        ("telefon", Art::Bunker, "Telefonzentrale"),
        ("funk", Art::Bunker, "Funkstation"),
        ("uem", Art::Bunker, "Übermittlungsanlage"),
        ("flab", Art::Bunker, "Fliegerabwehr"),
        ("schild", Art::Bunker, "Schutzschild aus Beton"),
        ("schützenstellung", Art::Bunker, "Schützenstellung"),
        ("pws", Art::Bunker, "Waffenstellung"),
        ("stützpunkt", Art::Bunker, "Stützpunkt"),
        ("unterkunft", Art::Bunker, "Unterkunft"),
        ("unterstand", Art::Bunker, "Unterstand"),
        ("kaverne", Art::Bunker, "Kaverne"),
        ("stollen", Art::Bunker, "Stollen"),
        ("magazin", Art::Bunker, "Magazin"),
        ("brücke", Art::Bunker, "Brücke"),
    ];
    let text = text.to_lowercase();
    TYPEN
        .iter()
        .find(|(kurz, ..)| text.contains(kurz))
        .map(|&(_, art, typ)| (art, typ))
}

fn werkstoff(text: &str) -> String {
    const STOFFE: &[(&[&str], &str)] = &[
        (&["fels", "roche", "roccia"], "Fels"),
        (&["vorgefertigt", "préfab", "prefab"], "Fertigteile"),
        (&["beton", "béton", "calcestruzzo"], "Beton"),
        (&["holz", "bois", "legno"], "Holz"),
        (&["mauer", "maçonnerie", "bruchstein", "naturstein"], "Mauerwerk"),
        (&["stahl", "eisen", "acier", "metall", "métal", "ferro"], "Stahl"),
    ];
    let klein = text.to_lowercase();
    // Eine Baufirma heisst auch einmal «Beton AG», ein Werkstoff steht immer in zwei Sprachen da.
    if !klein.contains([',', '/']) {
        return String::new();
    }
    let da: Vec<&str> = STOFFE
        .iter()
        .filter(|(w, _)| w.iter().any(|w| klein.contains(w)))
        .map(|&(_, n)| n)
        .collect();
    match da.as_slice() {
        [] if klein.contains("gemischt") => "verschiedene Baustoffe".into(),
        [] => String::new(),
        [eins] => (*eins).into(),
        [vorn @ .., letzter] => format!("{} und {letzter}", vorn.join(", ")),
    }
}

/// Zerlegt die Baugeschichte in Einträge mit Datum. Umbrochene Zeilen gehören zum Eintrag davor.
fn geschichte(zeilen: &[String]) -> Vec<(String, String)> {
    const OFFEN: &[&str] = &[
        "bis", "vom", "am", "ab", "und", "seit", "von", "du", "au", "le", "et", "dal", "al", "il", "del", "e", "-",
        "Dat.", "dat.",
    ];
    let mut eintraege: Vec<(String, Vec<String>)> = Vec::new();
    for zeile in zeilen {
        let vorher = eintraege
            .last()
            .and_then(|(_, z)| z.last())
            .and_then(|z| z.split_whitespace().last());
        let neu = datum(zeile).filter(|_| !vorher.is_some_and(|w| OFFEN.contains(&w)));
        match (neu, eintraege.last_mut()) {
            (Some((wann, was)), _) => eintraege.push((wann, vec![was.to_owned()])),
            (None, Some((_, bisher))) => bisher.push(zeile.clone()),
            (None, None) => eintraege.push((String::new(), vec![zeile.clone()])),
        }
    }
    eintraege
        .into_iter()
        .map(|(wann, was)| (wann, ohne_archiv(&fliesstext(&was)).to_owned()))
        .filter(|(_, was)| was.chars().count() > 2)
        .collect()
}

/// Trennt das Datum am Anfang ab und schreibt das Jahr aus.
fn datum(zeile: &str) -> Option<(String, &str)> {
    const MONATE: &[&str] = &[
        "januar",
        "februar",
        "märz",
        "april",
        "mai",
        "juni",
        "juli",
        "august",
        "september",
        "oktober",
        "november",
        "dezember",
        "anfang",
        "ende",
        "mitte",
        "frühjahr",
        "frühling",
        "sommer",
        "herbst",
        "winter",
        "janvier",
        "février",
        "mars",
        "avril",
        "juin",
        "juillet",
        "août",
        "septembre",
        "octobre",
        "novembre",
        "décembre",
        "printemps",
        "été",
        "automne",
        "hiver",
        "début",
        "fin",
        "gennaio",
        "febbraio",
        "marzo",
        "aprile",
        "maggio",
        "giugno",
        "luglio",
        "agosto",
        "settembre",
        "ottobre",
        "dicembre",
        "primavera",
        "estate",
        "autunno",
        "inverno",
        "inizio",
        "fine",
    ];
    let (erstes, rest) = zeile.split_once(' ').unwrap_or((zeile, ""));
    let jahr = |w: &str| w.len() == 4 && w.parse::<u16>().is_ok_and(|j| (1800..2030).contains(&j));
    let kahl = erstes.trim_end_matches([':', ',']);
    if MONATE.contains(&erstes.to_lowercase().as_str()) {
        let (zweites, was) = rest.split_once(' ').unwrap_or((rest, ""));
        let zahl = zweites.trim_end_matches([':', ',']);
        return jahr(zahl).then(|| (format!("{erstes} {zahl}"), ohne_strich(was)));
    }
    let teile: Vec<&str> = kahl.split(['.', '-', '–']).collect();
    let ziffern = teile
        .iter()
        .all(|t| !t.is_empty() && t.len() <= 4 && t.bytes().all(|b| b.is_ascii_digit()));
    if !ziffern {
        return None;
    }
    let letzter = *teile.last()?;
    let jahre = teile.iter().all(|t| jahr(t)) || (jahr(teile[0]) && letzter.len() == 2);
    let wann = if jahre || (kahl.contains('.') && teile.len() >= 2 && jahr(letzter)) {
        kahl.to_owned()
    } else if kahl.contains('.')
        && teile.len() >= 2
        && letzter.len() == 2
        && letzter.parse::<u8>().is_ok_and(|j| j > 12)
    {
        format!("{}19{letzter}", &kahl[..kahl.len() - 2])
    } else {
        return None;
    };
    Some((wann, ohne_strich(rest)))
}

fn ohne_strich(text: &str) -> &str {
    text.trim_start_matches([':', '-', '–', ' '])
}

/// Schneidet Angaben zum Archiv am Schluss ab, etwa «(BAr E5480(A) 1973/21)». Sie stehen im PDF.
fn ohne_archiv(mut text: &str) -> &str {
    loop {
        text = text.trim_end_matches([' ', '.', ',', ';']);
        if !text.ends_with(')') {
            return text;
        }
        let mut tiefe = 0;
        let auf = text.char_indices().rev().find(|&(_, c)| {
            tiefe += i32::from(c == ')') - i32::from(c == '(');
            tiefe == 0
        });
        let Some((ab, _)) = auf else { return text };
        let innen = &text[ab + 1..text.len() - 1];
        let mut zeichen = innen.chars();
        let archiv = [
            "BAr",
            "AF ",
            "AFS",
            "Planarchiv",
            "Archiv",
            "Festungsarchiv",
            "E27",
            "Bd.",
        ]
        .iter()
        .any(|a| innen.starts_with(a))
            || matches!(
                (zeichen.next(), zeichen.next()),
                (Some('W' | 'Z'), None | Some(' ' | ','))
            )
            || innen
                .strip_prefix('E')
                .is_some_and(|r| r.trim_start().starts_with(|c: char| c.is_ascii_digit()));
        if !archiv {
            return text;
        }
        text = &text[..ab];
    }
}

/// Liest die Texte aller Kantone aus `ordner` und schreibt pro Kanton eine Datei nach `ziel`.
pub fn schreibe(ordner: &Path, ziel: &Path) -> Ergebnis<()> {
    let ziel = ziel.join("anlagen");
    fs::create_dir_all(&ziel)?;
    let (mut summe, mut ohne, mut mit_geschichte) = (0, 0, 0);
    for (kanton, pdf) in BLAETTER.lines().filter_map(|z| z.split_once(' ')) {
        let text = fs::read_to_string(ordner.join(format!("{kanton}.txt")))?;
        let mut datei = Datei {
            pdf: pdf.into(),
            ..Datei::default()
        };
        for blatt in blaetter(&text, kanton) {
            match lies(blatt) {
                Some((kennung, anlage)) => {
                    mit_geschichte += usize::from(!anlage.geschichte.is_empty());
                    // Drei Nummern tragen zwei verschiedene Anlagen.
                    let zweite = datei.anlagen.contains_key(&kennung);
                    datei.anlagen.insert(kennung + if zweite { "b" } else { "" }, anlage);
                }
                None => ohne += 1,
            }
        }
        summe += datei.anlagen.len();
        fs::write(ziel.join(format!("{kanton}.json")), serde_json::to_vec(&datei)?)?;
    }
    println!("{summe} Anlagen, {mit_geschichte} mit Baugeschichte, {ohne} ohne Koordinaten");
    if summe < 6500 {
        return Err("Zu wenige Anlagen, der Aufbau der Blätter hat sich wohl geändert".into());
    }
    Ok(())
}

/// Jedes Blatt beginnt mit seiner Nummer, etwa «UR_A 08613».
fn blaetter<'a>(text: &'a str, kanton: &str) -> Vec<&'a str> {
    let marke = format!("{kanton}_");
    let mut anfaenge: Vec<usize> = text
        .match_indices(&marke)
        .map(|(i, _)| i)
        .filter(|&i| {
            text[..i].ends_with(['\n', '\u{c}', ' '])
                && text[..i].rsplit('\n').next().is_some_and(|z| z.trim().is_empty())
        })
        .collect();
    anfaenge.push(text.len());
    anfaenge.windows(2).map(|w| &text[w[0]..w[1]]).collect()
}

/// Legt das Inventar über die Bunker und Sperren aus OpenStreetMap: Bekanntes wird ergänzt, der Rest kommt dazu.
pub fn ergaenze(orte: &mut Vec<Ort>, ziel: &Path) -> Ergebnis<()> {
    let mut anlagen: Vec<(String, Anlage)> = Vec::new();
    for (kanton, _) in BLAETTER.lines().filter_map(|z| z.split_once(' ')) {
        let datei: Datei = serde_json::from_slice(&fs::read(ziel.join(format!("anlagen/{kanton}.json")))?)?;
        anlagen.extend(datei.anlagen);
    }
    let vorher = orte.len();
    lege_an(orte, anlagen);
    println!("{} Anlagen aus dem Inventar neu auf der Karte", orte.len() - vorher);
    Ok(())
}

fn lege_an(orte: &mut Vec<Ort>, anlagen: Vec<(String, Anlage)>) {
    // Wer am nächsten steht, gehört zusammen. Jede Anlage und jeder Ort kommen nur einmal vor.
    let mut paare: Vec<(f64, usize, usize)> = Vec::new();
    for (i, o) in orte
        .iter()
        .enumerate()
        .filter(|(_, o)| matches!(o.art, Art::Bunker | Art::Sperre))
    {
        for (j, (_, a)) in anlagen.iter().enumerate() {
            if a.art == Some(o.art) && (a.lat - o.lat).abs() < 0.0005 && (a.lon - o.lon).abs() < 0.0008 {
                let meter = distance_m(o.lon, o.lat, a.lon, a.lat);
                if meter < GLEICH_M {
                    paare.push((meter, i, j));
                }
            }
        }
    }
    paare.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut gehoert: Vec<Option<usize>> = vec![None; anlagen.len()];
    let mut vergeben = vec![false; orte.len()];
    for (_, i, j) in paare {
        if !vergeben[i] && gehoert[j].is_none() {
            (vergeben[i], gehoert[j]) = (true, Some(i));
        }
    }
    for ((kennung, a), i) in anlagen.into_iter().zip(gehoert) {
        let i = i.unwrap_or_else(|| {
            orte.push(Ort::neu(
                format!("adab-{kennung}"),
                a.art.unwrap_or(Art::Bunker),
                a.lon,
                a.lat,
                &a.typ,
            ));
            orte.len() - 1
        });
        let o = &mut orte[i];
        o.typ = a.typ;
        // In OpenStreetMap heissen viele nur nach ihrer Nummer, etwa «A 4806».
        let nur_nummer = o
            .name
            .as_deref()
            .is_none_or(|n| n.starts_with("A ") && n[2..].starts_with(|c: char| c.is_ascii_digit()));
        if nur_nummer && !a.name.is_empty() {
            o.name = Some(a.name);
        }
        o.zugang = match (a.stand.as_str(), o.zugang) {
            ("zurückgebaut", _) => Some("zurückgebaut"),
            // Aus manchem verkauften Werk wurde ein Museum.
            ("verkauft", None | Some("unbekannt")) => Some("privat"),
            (_, None) if o.art == Art::Bunker => Some("unbekannt"),
            (_, z) => z,
        };
        o.anlage = Some(kennung);
        o.erhalten = a.wert == "ganz" && a.stand != "zurückgebaut";
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BLATT: &str = "UR_A 08613                                   32054/AA

Gemeinde          Realp               Ortsteil       Realp
Flurname
Koordinaten       OBER CHAESEREN II
Namensvarianten
                  2675710 1159410

                  OBER CHAESEREN II ; Furka KP West, Käserli ; Realp

Erste Nutzung     KP Anlage, ouvrage PC
Aktueller Bautyp  Unterstand, abri

Objektbeschreibung

Kleiner unterirdischer Kommando-
posten, Bau- und Mu- nitionslager. Konstruktion mit abgewinkeltem Korridor.

Projektverfasser  9. Div
Ersteller         Bauunternehmer, entrepreneur
Unternehmen       Andr. Quaderer, Altdorf
Konstruktion      Fels + Betonwerk, sous roche + béton

Inventar-Einstufung ADAB

Objekt            Integral erhalten, conserver intégralement

in Sperrstelle    National

Begründung

Sehr seltenes Beispiel.

Inventarstatus ADAB VERKAUFT 2015

Beurteilung Zustand 1995

Bauqualität     gering, limité               Eigenwert Bau      mittel, moyen

                                                                Seite 1 von 199
Inventar der Kampf- und Führungsbauten ADAB                           08.05.2023

Baugeschichte
29.9.41 Vertrag betr. Erdarbeiten (24'653.50 Fr., Fertigstellung bis
15.11.41) (W A 8611/46)
Frühjahr 1942: soweit beendet (BAr E5480(A)
1973/21 9. Div.)
1960-1962 Umbau

Besondere Eigenschaften
Plan ungenau

Inschriften und Raumschmuck

Quellen     Planarchiv FWK Andermatt
";

    #[test]
    fn liest_ein_blatt() {
        let (kennung, a) = lies(BLATT).unwrap();
        assert_eq!(kennung, "ura08613");
        assert_eq!(
            (a.art, a.typ.as_str(), a.spaeter.as_str()),
            (Some(Art::Bunker), "Kommandoposten", "Unterstand")
        );
        assert_eq!(
            (a.name.as_str(), a.auch.as_str()),
            ("Ober Chäseren II", "Furka KP West, Käserli")
        );
        assert_eq!(
            a.text,
            "Kleiner unterirdischer Kommandoposten, Bau- und Munitionslager. Konstruktion mit abgewinkeltem Korridor."
        );
        assert_eq!(
            (a.material.as_str(), a.erbauer.as_str()),
            ("Fels und Beton", "9. Div, Andr. Quaderer, Altdorf")
        );
        assert_eq!(
            (a.wert.as_str(), a.bedeutung.as_str(), a.stand.as_str(), a.jahr.as_str()),
            ("ganz", "national", "verkauft", "2015")
        );
        assert_eq!((a.besonderes.as_str(), a.gemeinde.as_str()), ("Plan ungenau", "Realp"));
        // Realp liegt bei 8,50 Grad Ost und 46,60 Grad Nord.
        assert!(
            (a.lon - 8.42).abs() < 0.03 && (a.lat - 46.58).abs() < 0.03,
            "{} {}",
            a.lon,
            a.lat
        );
        let wie = |i: usize| (a.geschichte[i].0.as_str(), a.geschichte[i].1.as_str());
        assert_eq!(
            wie(0),
            (
                "29.9.1941",
                "Vertrag betr. Erdarbeiten (24'653.50 Fr., Fertigstellung bis 15.11.41)"
            )
        );
        assert_eq!(wie(1), ("Frühjahr 1942", "soweit beendet"));
        assert_eq!(wie(2), ("1960-1962", "Umbau"));
        assert_eq!(a.geschichte.len(), 3);
    }

    #[test]
    fn liest_ein_franzoesisches_blatt() {
        let blatt = "FR_A 01160 02                 35184/AA\nCommune        Muntelier                    Localité Muntelier\n\
            Toponyme       LOEWENBERG-SEEUFER\nVariantes      LOEWENBERG-SEEUFER ; Löwenberg - Seeufer ; Muntelier\n\
            Coordonnées    576840 199412\nType d'ouvrage originel     fortin d'infanterie, Infanteriebunker\n\
            Type d'ouvrage actuel       position d'arme permanente, PWS\nDescription\nAu bord du lac.\n";
        let (kennung, a) = lies(blatt).unwrap();
        assert_eq!(
            (kennung.as_str(), a.typ.as_str(), a.spaeter.as_str()),
            ("fra0116002", "Infanteriebunker", "Waffenstellung")
        );
        assert_eq!(
            (a.name.as_str(), a.auch.as_str(), a.gemeinde.as_str()),
            ("Löwenberg - Seeufer", "", "Muntelier")
        );
        assert_eq!(a.text, "Au bord du lac.");
        // Muntelier liegt am Murtensee.
        assert!(
            (a.lon - 7.13).abs() < 0.03 && (a.lat - 46.94).abs() < 0.03,
            "{} {}",
            a.lon,
            a.lat
        );
    }

    #[test]
    fn schreibt_namen_lesbar() {
        for (roh, soll) in [
            ("MANEGG ZUERICH 2", "Manegg Zürich 2"),
            ("BLAUEN-QUELLEN", "Blauen-Quellen"),
            ("Furka KP West", "Furka KP West"),
            ("Gütsch - GROSSBODEN", "Gütsch - Grossboden"),
        ] {
            assert_eq!(schreibweise(roh, true), soll);
        }
        assert_eq!(schreibweise("RUE DU LAC", false), "Rue du Lac");
    }

    #[test]
    fn altes_landesnetz() {
        assert_eq!(koordinaten("576840 199412"), koordinaten("2576840 1199412"));
        assert_eq!(koordinaten("KP West 12"), None);
    }

    #[test]
    fn verbindet_mit_openstreetmap() {
        let (kennung, a) = lies(BLATT).unwrap();
        let (lon, lat) = (a.lon, a.lat);
        let mut orte = vec![
            Ort::neu("n1".into(), Art::Bunker, lon + 0.0004, lat, "Bunker"),
            Ort::neu("n2".into(), Art::Bunker, lon + 0.0001, lat, "Bunker"),
            Ort::neu("n3".into(), Art::Sperre, lon, lat, "Panzersperre"),
        ];
        orte[1].name = Some("A 8613".into());
        lege_an(&mut orte, vec![(kennung.clone(), a)]);
        assert_eq!(orte.len(), 3);
        assert_eq!(
            (orte[1].name.as_deref(), orte[1].zugang),
            (Some("Ober Chäseren II"), Some("privat"))
        );
        assert_eq!(orte[1].anlage.as_deref(), Some(kennung.as_str()));
        assert!(orte[0].anlage.is_none() && orte[2].anlage.is_none());

        lege_an(
            &mut orte,
            vec![lies(&BLATT.replace("VERKAUFT", "RÜCKBAU").replace("1159410", "1160410")).unwrap()],
        );
        assert_eq!(
            (orte.len(), orte[3].id.as_str(), orte[3].zugang),
            (4, "adab-ura08613", Some("zurückgebaut"))
        );
    }
}
