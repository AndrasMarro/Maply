//! Holt Orte aus offenen Quellen und schreibt die Kartendateien.
//! Aufruf: `maply-data <Zielordner>` für die Orte, die sich laufend ändern,
//! `maply-data <Zielordner> wanderungen` für die Wanderungen, einmal im Jahr genügt.

mod kantone;
mod osm;
mod quellen;
#[cfg(test)]
mod verlaeufe;
mod wanderungen;

use maply_core::distance_m;
use osm::{Art, Ort};
use quellen::{Ergebnis, Netz};
use serde::Serialize;
use std::{
    collections::{HashMap, HashSet},
    env, fs,
    path::PathBuf,
    thread,
};

/// Seen, deren Mitte im Ausland liegt, stehen in Lausanne, Locarno, Lugano und Romanshorn am Ufer.
const GRENZSEEN: [(&str, f64, f64); 4] = [
    ("r332617", 6.62, 46.503),
    ("r11758", 8.803, 46.163),
    ("r1342576", 8.956, 46.0),
    ("r1156846", 9.386, 47.566),
];

/// So viele Orte müssen es pro Art mindestens sein, rund drei Viertel des Stands vom Dezember 2026.
/// Liefert eine Quelle plötzlich weniger, stimmt etwas nicht, und die alte Version bleibt online.
const MINDESTENS: [(Art, usize); 16] = [
    (Art::Burg, 550),
    (Art::Ruine, 700),
    (Art::Denkmal, 1500),
    (Art::Aussicht, 3400),
    (Art::Huette, 650),
    (Art::Museum, 900),
    (Art::Erlebnis, 450),
    (Art::Natur, 450),
    (Art::Ski, 200),
    (Art::Wirtschaft, 16000),
    (Art::Unterkunft, 4000),
    (Art::Wasser, 13000),
    (Art::Bunker, 1000),
    (Art::Sperre, 400),
    (Art::Kriegsdenkmal, 850),
    (Art::Schlacht, 45),
];

#[derive(Serialize)]
struct Datei<'a> {
    stand: &'a str,
    orte: Vec<&'a Ort>,
}

fn main() -> Ergebnis<()> {
    let ziel = PathBuf::from(env::args().nth(1).ok_or("Aufruf: maply-data <Zielordner>")?);
    let netz = Netz::neu();
    let kantone = netz.kantone()?;
    fs::create_dir_all(&ziel)?;
    if env::args().nth(2).is_some_and(|a| a == "wanderungen") {
        let json = wanderungen::schreibe(&netz, &kantone)?;
        println!("wanderungen.json: {} KB", json.len() / 1024);
        fs::write(ziel.join("wanderungen.json"), json)?;
        return Ok(());
    }

    let (osm, denkmaeler, schlachten) = thread::scope(|s| {
        let osm = s.spawn(|| netz.osm());
        let denkmaeler = s.spawn(|| netz.kriegsdenkmaeler());
        let schlachten = netz.schlachten();
        (osm.join().unwrap(), denkmaeler.join().unwrap(), schlachten)
    });
    let ((elemente, stand), denkmaeler, schlachten) = (osm?, denkmaeler?, schlachten?);

    let mut orte: Vec<Ort> = elemente
        .iter()
        .filter_map(osm::ort)
        .filter(|o| !doppelt(o, &denkmaeler, &schlachten))
        .collect();
    orte.extend(denkmaeler);
    orte.extend(schlachten);

    let mut nummern: Vec<String> = orte.iter().filter_map(|o| o.wikidata.clone()).collect();
    nummern.sort();
    nummern.dedup();
    let artikel = netz.artikel(&nummern)?;
    for o in &mut orte {
        if let Some(a) = o.wikidata.as_ref().and_then(|q| artikel.get(q)) {
            o.wiki = Some(a.seite.clone());
            o.rang = a.sprachen;
        }
    }

    // Ein Denkmal kann im Inventar an mehreren Standorten stehen, in der App zählt jede Kennung nur einmal.
    let mut kennungen = HashSet::new();
    orte.retain(|o| kennungen.insert(o.id.clone()));

    for o in &mut orte {
        if let Some(&(_, lon, lat)) = GRENZSEEN.iter().find(|s| s.0 == o.id) {
            (o.lon, o.lat) = (lon, lat);
        }
        o.kanton = kantone.bei(o.lon, o.lat).map(str::to_owned);
    }
    // Grosse Skigebiete reichen über die Grenze, ihr Mittelpunkt liegt dann im Ausland.
    orte.retain(|o| o.art != Art::Ski || o.kanton.is_some());

    // Ändert sich in OpenStreetMap eine Kennung, fehlt der Tipp, bis die Liste nachgeführt ist.
    for zeile in include_str!("../tipps.txt").lines().filter(|z| !z.starts_with('#')) {
        let Some((id, rest)) = zeile.split_once(' ') else {
            continue;
        };
        let (name, artikel) = rest.split_once(" | ").map_or((rest, None), |(n, a)| (n, Some(a)));
        match orte.iter_mut().find(|o| o.id == id) {
            Some(o) => {
                o.tipp = true;
                o.wiki = o.wiki.take().or_else(|| artikel.map(str::to_owned));
            }
            None => println!("Tipp nicht gefunden: {name} ({id})"),
        }
    }

    pruefe(&orte)?;
    fs::write(ziel.join("kantone.json"), kantone.datei()?)?;
    for (name, arten) in [
        (
            "orte",
            &[
                Art::Burg,
                Art::Ruine,
                Art::Denkmal,
                Art::Aussicht,
                Art::Huette,
                Art::Museum,
                Art::Erlebnis,
                Art::Natur,
                Art::Ski,
            ][..],
        ),
        ("wasser", &[Art::Wasser]),
        ("wirtschaft", &[Art::Wirtschaft]),
        ("unterkunft", &[Art::Unterkunft]),
        (
            "militaer",
            &[Art::Bunker, Art::Sperre, Art::Kriegsdenkmal, Art::Schlacht],
        ),
    ] {
        let datei = Datei {
            stand: &stand,
            orte: orte.iter().filter(|o| arten.contains(&o.art)).collect(),
        };
        let json = serde_json::to_vec(&datei)?;
        println!("{name}.json: {} Orte, {} KB", datei.orte.len(), json.len() / 1024);
        fs::write(ziel.join(format!("{name}.json")), json)?;
    }
    Ok(())
}

/// Kriegsdenkmäler und Schlachtfelder aus OpenStreetMap, die im Inventar der Armee oder in Wikidata schon vorkommen.
fn doppelt(o: &Ort, denkmaeler: &[Ort], schlachten: &[Ort]) -> bool {
    match o.art {
        Art::Kriegsdenkmal => denkmaeler.iter().any(|d| distance_m(o.lon, o.lat, d.lon, d.lat) < 50.0),
        Art::Schlacht => o.wikidata.is_some() && schlachten.iter().any(|s| s.wikidata == o.wikidata),
        _ => false,
    }
}

fn pruefe(orte: &[Ort]) -> Ergebnis<()> {
    let mut anzahl: HashMap<Art, usize> = HashMap::new();
    for o in orte {
        *anzahl.entry(o.art).or_default() += 1;
    }
    for (art, mindestens) in MINDESTENS {
        let n = anzahl.get(&art).copied().unwrap_or(0);
        println!("{art:?}: {n}");
        if n < mindestens {
            return Err(format!("{art:?}: nur {n} statt mindestens {mindestens} Orte").into());
        }
    }
    let texte = orte.iter().filter(|o| o.wiki.is_some()).count();
    println!("Mit Wikipedia-Artikel: {texte}");
    if texte < 1000 {
        return Err(format!("nur {texte} Wikipedia-Artikel").into());
    }
    Ok(())
}
