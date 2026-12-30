//! Holt Orte aus offenen Quellen und schreibt die Kartendateien.
//! Aufruf: `maply-data <Zielordner>` für die Orte, die sich laufend ändern,
//! `maply-data <Zielordner> wanderungen` für die Wanderungen, einmal im Jahr genügt.
//! `maply-data <Zielordner> anlagen <Ordner>` liest die Objektblätter von armasuisse neu ein (`anlagen.rs`).
//! Mit `at` oder `li` nach dem Zielordner geht es um Österreich oder Liechtenstein, die Dateien liegen dann im
//! gleichnamigen Unterordner.

mod anlagen;
mod bilder;
mod kantone;
mod oesterreich;
mod osm;
mod quellen;
#[cfg(test)]
mod verlaeufe;
mod wanderungen;
mod wien;

use maply_core::distance_m;
use osm::{Art, Ort};
use quellen::{Ergebnis, Netz};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    env, fs,
    path::PathBuf,
    thread,
};

/// Was sich von Land zu Land unterscheidet
struct Land {
    iso: &'static str,
    wikidata: &'static str,
    /// West, Süd, Ost, Nord
    rahmen: [f64; 4],
    /// Seen, deren Mitte im Ausland liegt, stehen an einem Ort am eigenen Ufer.
    grenzseen: &'static [(&'static str, f64, f64)],
    /// Weitere Bedingungen für OpenStreetMap
    zusatz: &'static str,
    /// So viele Orte müssen es pro Art mindestens sein, rund drei Viertel des Stands vom Dezember 2026.
    /// Liefert eine Quelle plötzlich weniger, stimmt etwas nicht, und die alte Version bleibt online.
    mindestens: &'static [(Art, usize)],
    artikel: usize,
    tipps: &'static str,
    /// So viele Wanderungen aus OpenStreetMap höchstens pro Kartenfeld von rund 10 km Seitenlänge
    pro_feld: usize,
    /// So viele Routen, Haltestellen und Namen müssen es dafür mindestens sein.
    routen: [usize; 3],
}

/// Von Hand gepflegte Orte: Sie fehlen in OpenStreetMap oder stehen dort nicht so, dass man sie erkennt.
#[derive(Deserialize)]
struct Hand {
    land: String,
    id: String,
    art: Art,
    typ: String,
    name: String,
    lon: f64,
    lat: f64,
    wikidata: Option<String>,
    web: Option<String>,
    info: Option<String>,
    zugang: Option<&'static str>,
    hoehe: Option<i32>,
}

const HAND: &str = include_str!("../hand.json");

const SCHWEIZ: Land = Land {
    iso: "CH",
    wikidata: "Q39",
    rahmen: [5.9, 45.8, 10.55, 47.85],
    // Lausanne, Locarno, Lugano und Romanshorn
    grenzseen: &[
        ("r332617", 6.62, 46.503),
        ("r11758", 8.803, 46.163),
        ("r1342576", 8.956, 46.0),
        ("r1156846", 9.386, 47.566),
    ],
    zusatz: "",
    mindestens: &[
        (Art::Burg, 550),
        (Art::Ruine, 700),
        (Art::Denkmal, 1500),
        (Art::Aussicht, 3400),
        (Art::Huette, 650),
        (Art::Museum, 900),
        (Art::Erlebnis, 450),
        (Art::Natur, 450),
        (Art::Ski, 200),
        (Art::Kirche, 2000),
        (Art::Staat, 50),
        (Art::Lost, 14),
        (Art::Wirtschaft, 16000),
        (Art::Unterkunft, 4000),
        (Art::Wasser, 13000),
        (Art::Bunker, 4000),
        (Art::Sperre, 1500),
        (Art::Kriegsdenkmal, 850),
        (Art::Schlacht, 45),
    ],
    artikel: 1000,
    tipps: include_str!("../tipps.txt"),
    // Die Wanderungen kommen hier vom Bund.
    pro_feld: 0,
    routen: [0; 3],
};

/// In einer Grossstadt sind auch Kirchen, Theater, Parks und Märkte ein Ausflugsziel.
/// 3600109166 ist die Fläche von Wien in OpenStreetMap.
const WIEN: &str = r#"
  nwr["amenity"~"^(place_of_worship|fountain|public_bath)$"]["name"]["wikidata"](area:3600109166);
  nwr["amenity"~"^(theatre|marketplace|planetarium)$"]["name"](area:3600109166);
  nwr["leisure"~"^(park|garden|nature_reserve)$"]["name"]["wikidata"](area:3600109166);
  nwr["leisure"="water_park"]["name"](area:3600109166);
  nwr["landuse"="cemetery"]["name"]["wikidata"](area:3600109166);
  nwr["building"]["historic"]["name"]["wikidata"](area:3600109166);
  nwr["building"~"^(palace|government|university|civic|public|tower)$"]["name"]["wikidata"](area:3600109166);
  nwr["tourism"="gallery"]["name"]["wikidata"](area:3600109166);
  nwr["man_made"~"^(tower|observatory|water_tower)$"]["name"]["wikidata"](area:3600109166);
  nwr["amenity"~"^(pub|bar|fast_food)$"]["cuisine"~"heurige|buschenschank|sausage"]["name"](area:3600109166);
"#;

const OESTERREICH: Land = Land {
    iso: "AT",
    wikidata: "Q40",
    rahmen: [9.53, 46.37, 17.17, 49.03],
    // Bregenz
    grenzseen: &[("r1156846", 9.74, 47.507)],
    zusatz: WIEN,
    mindestens: &[
        (Art::Burg, 1050),
        (Art::Ruine, 1200),
        (Art::Denkmal, 7200),
        (Art::Aussicht, 4000),
        (Art::Huette, 1150),
        (Art::Museum, 1200),
        (Art::Erlebnis, 750),
        (Art::Natur, 800),
        (Art::Ski, 200),
        (Art::Kirche, 4500),
        (Art::Staat, 70),
        (Art::Lost, 15),
        (Art::Wirtschaft, 18000),
        (Art::Unterkunft, 10000),
        (Art::Wasser, 6800),
        (Art::Bunker, 400),
        (Art::Sperre, 12),
        (Art::Kriegsdenkmal, 1000),
        (Art::Schlacht, 50),
    ],
    artikel: 1000,
    tipps: include_str!("../tipps-at.txt"),
    pro_feld: 3,
    routen: [3_000, 20_000, 15_000],
};

const LIECHTENSTEIN: Land = Land {
    iso: "LI",
    wikidata: "Q347",
    rahmen: [9.47, 47.04, 9.64, 47.28],
    grenzseen: &[],
    zusatz: "",
    mindestens: &[
        (Art::Burg, 2),
        (Art::Denkmal, 10),
        (Art::Museum, 5),
        (Art::Kirche, 5),
        (Art::Staat, 1),
        (Art::Wirtschaft, 50),
        (Art::Wasser, 5),
    ],
    artikel: 20,
    tipps: include_str!("../tipps-li.txt"),
    pro_feld: 12,
    routen: [20, 50, 30],
};

#[derive(Serialize)]
struct Datei<'a> {
    stand: &'a str,
    orte: Vec<&'a Ort>,
}

fn main() -> Ergebnis<()> {
    let mut ziel = PathBuf::from(
        env::args()
            .nth(1)
            .ok_or("Aufruf: maply-data <Zielordner> [at|li] [wanderungen]")?,
    );
    let gewuenscht = |was: &str| env::args().any(|a| a == was);
    if gewuenscht("anlagen") {
        let ordner = env::args()
            .nth(3)
            .ok_or("Aufruf: maply-data <Zielordner> anlagen <Ordner>")?;
        return anlagen::schreibe(ordner.as_ref(), &ziel);
    }
    let netz = Netz::neu();
    let (land, kantone) = if gewuenscht("at") {
        ziel.push("at");
        (OESTERREICH, netz.bundeslaender()?)
    } else if gewuenscht("li") {
        ziel.push("li");
        (LIECHTENSTEIN, netz.fuerstentum()?)
    } else {
        (SCHWEIZ, netz.kantone()?)
    };
    let (schweiz, oesterreich) = (land.iso == "CH", land.iso == "AT");
    fs::create_dir_all(&ziel)?;
    if gewuenscht("wanderungen") {
        let json = if schweiz {
            wanderungen::schreibe(&netz, &kantone)?
        } else {
            wanderungen::datei(&oesterreich::wanderungen(&netz, &land, &kantone)?)?
        };
        println!("wanderungen.json: {} KB", json.len() / 1024);
        fs::write(ziel.join("wanderungen.json"), json)?;
        return Ok(());
    }

    let (osm, denkmaeler, schlachten) = thread::scope(|s| {
        let osm = s.spawn(|| netz.osm(land.iso, land.zusatz));
        // Ein Inventar wie das der Schweizer Armee gibt es anderswo nicht.
        let denkmaeler = s.spawn(|| {
            if schweiz {
                netz.kriegsdenkmaeler()
            } else {
                Ok(Vec::new())
            }
        });
        let schlachten = netz.schlachten(land.wikidata, land.rahmen);
        (osm.join().unwrap(), denkmaeler.join().unwrap(), schlachten)
    });
    let ((elemente, stand), denkmaeler, schlachten) = (osm?, denkmaeler?, schlachten?);
    let schienen = oesterreich.then(|| wien::schienen(&netz)).transpose()?;

    let mut orte: Vec<Ort> = elemente
        .iter()
        .filter_map(osm::ort)
        .filter(|o| !doppelt(o, &denkmaeler, &schlachten))
        .collect();
    orte.extend(denkmaeler);
    orte.extend(schlachten);
    if oesterreich {
        wien::denkmaeler(&netz, &mut orte)?;
    }
    if schweiz {
        anlagen::ergaenze(&mut orte, &ziel)?;
    }

    von_hand(&mut orte, land.iso)?;

    let mut nummern: Vec<String> = orte.iter().filter_map(|o| o.wikidata.clone()).collect();
    nummern.sort();
    nummern.dedup();
    let artikel = netz.artikel(&nummern)?;
    for o in &mut orte {
        if let Some(a) = o.wikidata.as_ref().and_then(|q| artikel.get(q)) {
            // «Rathaus Güssing» mit dem Artikel über Güssing sagt nichts über das Haus.
            let titel = a
                .seite
                .split_once(':')
                .map_or("", |(_, t)| t)
                .split(" (")
                .next()
                .unwrap_or("");
            if o.typ == "Rathaus" && o.name.as_deref().is_some_and(|n| n != titel && n.ends_with(titel)) {
                o.wikidata = None;
                continue;
            }
            o.wiki = Some(a.seite.clone());
            // Bei Behörden und Banken ist das Amt bekannt und nicht das Haus.
            if o.art != Art::Staat || ["Parlament", "Regierungsgebäude", "Rathaus"].contains(&o.typ.as_ref()) {
                o.rang = a.sprachen;
            }
        }
    }

    let fotos = netz.bilder(land.rahmen)?;
    println!("{} Bilder in Wikidata", fotos.len());
    bilder::eigene(&mut orte, &fotos);
    // Tausende Kirchen und Amtshäuser hätten sonst weder Text noch Bild. Was von Hand dazukam, bleibt immer.
    let von_hand: HashSet<String> = hand(land.iso)?.into_iter().map(|h| h.id).collect();
    orte.retain(|o| {
        !matches!(o.art, Art::Kirche | Art::Staat | Art::Lost)
            || o.wiki.is_some()
            || o.bild.is_some()
            || von_hand.contains(&o.id)
    });
    bilder::nahe(&mut orte, &fotos);

    // Ein Denkmal kann im Inventar an mehreren Standorten stehen, in der App zählt jede Kennung nur einmal.
    let mut kennungen = HashSet::new();
    orte.retain(|o| kennungen.insert(o.id.clone()));
    // Haus und Amt darin sind oft einzeln eingetragen.
    let mut aemter: Vec<(Option<String>, f64, f64)> = Vec::new();
    orte.retain(|o| {
        let neu = o.art != Art::Staat
            || !aemter
                .iter()
                .any(|(name, lon, lat)| *name == o.name && distance_m(o.lon, o.lat, *lon, *lat) < 100.0);
        if neu && o.art == Art::Staat {
            aemter.push((o.name.clone(), o.lon, o.lat));
        }
        neu
    });

    for o in &mut orte {
        if let Some(&(_, lon, lat)) = land.grenzseen.iter().find(|s| s.0 == o.id) {
            (o.lon, o.lat) = (lon, lat);
        }
        o.kanton = kantone.bei(o.lon, o.lat).map(str::to_owned);
    }
    // Grosse Skigebiete reichen über die Grenze, ihr Mittelpunkt liegt dann im Ausland.
    // Bei den Schlachten in Österreich betrifft das vor allem das heutige Südtirol.
    orte.retain(|o| o.kanton.is_some() || !(o.art == Art::Ski || oesterreich && o.art == Art::Schlacht));

    // Ändert sich in OpenStreetMap eine Kennung, fehlt der Tipp, bis die Liste nachgeführt ist.
    for zeile in land.tipps.lines().filter(|z| !z.starts_with('#')) {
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

    pruefe(&orte, &land)?;
    fs::write(ziel.join("kantone.json"), kantone.datei()?)?;
    if let Some(json) = schienen {
        println!("netz.json: {} KB", json.len() / 1024);
        fs::write(ziel.join("netz.json"), json)?;
    }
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
                Art::Kirche,
                Art::Staat,
                Art::Lost,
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

fn hand(iso: &str) -> Ergebnis<Vec<Hand>> {
    let mut alle: Vec<Hand> = serde_json::from_str(HAND)?;
    alle.retain(|h| h.land == iso);
    Ok(alle)
}

/// Ergänzt, was fehlt, und verbessert, was unter derselben Kennung schon da ist.
fn von_hand(orte: &mut Vec<Ort>, iso: &str) -> Ergebnis<()> {
    for h in hand(iso)? {
        let i = orte.iter().position(|o| o.id == h.id).unwrap_or_else(|| {
            orte.push(Ort::neu(h.id.clone(), h.art, h.lon, h.lat, &h.typ));
            orte.len() - 1
        });
        let o = &mut orte[i];
        (o.art, o.typ, o.name) = (h.art, h.typ, Some(h.name));
        // Leer heisst: In OpenStreetMap ist der Artikel der ganzen Gemeinde eingetragen, und der passt nicht zum Haus.
        if h.wikidata.as_deref() == Some("") {
            (o.wiki, o.rang) = (None, None);
        }
        o.wikidata = h.wikidata.or(o.wikidata.take());
        o.web = h.web.or(o.web.take());
        o.info = h.info.or(o.info.take());
        o.zugang = h.zugang;
        o.hoehe = h.hoehe.or(o.hoehe);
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

fn pruefe(orte: &[Ort], land: &Land) -> Ergebnis<()> {
    let mut anzahl: HashMap<Art, usize> = HashMap::new();
    for o in orte {
        *anzahl.entry(o.art).or_default() += 1;
    }
    println!("{anzahl:?}");
    for &(art, mindestens) in land.mindestens {
        let n = anzahl.get(&art).copied().unwrap_or(0);
        if n < mindestens {
            return Err(format!("{art:?}: nur {n} statt mindestens {mindestens} Orte").into());
        }
    }
    let texte = orte.iter().filter(|o| o.wiki.is_some()).count();
    let bilder = orte.iter().filter(|o| o.bild.is_some()).count();
    println!("Mit Wikipedia-Artikel: {texte}, mit Bild: {bilder}");
    if texte < land.artikel {
        return Err(format!("nur {texte} Wikipedia-Artikel").into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn handliste() {
        let zahl = |iso: &str| hand(iso).unwrap().len();
        let alle: Vec<Hand> = serde_json::from_str(HAND).unwrap();
        assert_eq!(zahl("CH") + zahl("AT") + zahl("LI"), alle.len());
        for h in &alle {
            let zugang = ["öffentlich", "nur von aussen", "mit Bewilligung"];
            assert!(h.zugang.is_none_or(|z| zugang.contains(&z)), "{}", h.name);
        }

        // Bekanntes wird ergänzt und nicht verdoppelt.
        let mut orte = vec![Ort::neu("w61557805".into(), Art::Unterkunft, 8.0, 46.0, "Hotel")];
        von_hand(&mut orte, "CH").unwrap();
        assert_eq!(orte.len(), zahl("CH"));
        assert_eq!((orte[0].art, orte[0].lon), (Art::Lost, 8.0));
    }
}
