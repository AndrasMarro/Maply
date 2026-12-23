//! Holt Orte aus offenen Quellen und schreibt die Kartendateien.
//! Aufruf: `maply-data <Zielordner>`

mod osm;
mod quellen;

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

/// So viele Orte müssen es pro Art mindestens sein, rund drei Viertel des Stands vom Dezember 2026.
/// Liefert eine Quelle plötzlich weniger, stimmt etwas nicht, und die alte Version bleibt online.
const MINDESTENS: [(Art, usize); 11] = [
    (Art::Burg, 550),
    (Art::Ruine, 700),
    (Art::Denkmal, 1500),
    (Art::Aussicht, 3400),
    (Art::Huette, 650),
    (Art::Museum, 900),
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

    pruefe(&orte)?;
    fs::create_dir_all(&ziel)?;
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
            ][..],
        ),
        ("wasser", &[Art::Wasser]),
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
