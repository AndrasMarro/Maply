//! Prüft die von Hand geschriebenen Verläufe in `web/src/verlaeufe`: Zeit, Quellen, Wege und Tempo.

use maply_core::distance_m;
use serde::Deserialize;
use std::{
    collections::{BTreeMap, HashMap},
    fs,
};

type Punkt = (f64, f64);

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Verlauf {
    spruch: String,
    ergebnis: Ergebnis,
    einleitung: String,
    ausgang: String,
    seiten: [String; 2],
    quellen: HashMap<String, Quelle>,
    heere: Heere,
    #[serde(default)]
    anlagen: Vec<Anlage>,
    /// Die Figur für das Fussvolk jeder Seite, eine Datei aus `models/`
    fussvolk: [String; 2],
    einheiten: HashMap<String, Einheit>,
    schritte: Vec<Schritt>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Ergebnis {
    text: String,
    seite: Option<usize>,
}

/// Wie viele Menschen auf beiden Seiten standen
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Heere {
    mann: [u32; 2],
    /// So viele Menschen steht ein gezeichneter Block, sonst rechnet es die Webseite aus
    block: Option<u32>,
    text: String,
    quellen: Vec<String>,
}

/// Stadtmauer, Laufgraben, Palisade, Brücke oder nur ein Ortsname, sichtbar ab dem Schritt `ab`
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Anlage {
    art: String,
    name: Option<String>,
    punkte: Vec<Punkt>,
    #[serde(default)]
    ab: usize,
}

/// Ein Eintrag in `web/src/verlaeufe.json`
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Eintrag {
    land: String,
    id: String,
    titel: String,
    jahr: String,
    ort: String,
    /// Kennungen der Schlachtorte, die auf diesen Verlauf zeigen
    schlachten: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Quelle {
    name: String,
    url: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Einheit {
    name: String,
    seite: usize,
    mann: Option<u32>,
    /// Statt der Mannschaft, etwa «112 Geschütze», gezeichnet mit so vielen `bloecke`
    zahl: Option<String>,
    bloecke: Option<u32>,
    staerke: Option<String>,
    #[serde(default)]
    reiter: bool,
    zeichen: Option<String>,
    /// Eine andere Figur als das Fussvolk der Seite, eine Datei aus `models/`
    figur: Option<String>,
    /// Ein Banner aus `web/src/banner.ts`
    fahne: Option<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Schritt {
    zeit: String,
    von: String,
    bis: String,
    titel: String,
    text: String,
    ungefaehr: Option<String>,
    quellen: Vec<String>,
    wanderung: Option<String>,
    /// Stärken, die nur in diesem Schritt gelten
    #[serde(default)]
    mann: BTreeMap<String, u32>,
    wege: BTreeMap<String, Vec<Stueck>>,
    #[serde(default)]
    kaempfe: Vec<Kampf>,
    /// Von wann bis wann eine Einheit unterwegs ist, als Anteil des Schritts
    #[serde(default)]
    takt: BTreeMap<String, (f64, f64)>,
    #[serde(default)]
    geschlagen: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Kampf {
    name: String,
    punkt: Punkt,
}

/// Ein von Hand gesetzter Punkt oder ein Teil einer Wanderung, rückwärts mit `[1, 0]`
#[derive(Deserialize)]
#[serde(untagged)]
enum Stueck {
    Punkt(f64, f64),
    Teil {
        wanderung: String,
        teil: Option<(f64, f64)>,
    },
}

#[derive(Deserialize)]
struct Wanderung {
    id: String,
    linie: String,
}

/// Gegenstück zu `dekodiere` in `web/src/laden.ts`
fn dekodiere(text: &str) -> Vec<Punkt> {
    let mut zahlen = Vec::new();
    let (mut wert, mut bit) = (0i64, 0);
    for z in text.bytes().map(|z| i64::from(z) - 63) {
        wert |= (z & 31) << bit;
        bit += 5;
        if z < 32 {
            zahlen.push(if wert & 1 == 1 { !(wert >> 1) } else { wert >> 1 });
            (wert, bit) = (0, 0);
        }
    }
    let (mut lon, mut lat) = (0, 0);
    zahlen
        .chunks(2)
        .map(|z| {
            lat += z[0];
            lon += z[1];
            (lon as f64 / 1e5, lat as f64 / 1e5)
        })
        .collect()
}

fn meter(a: Punkt, b: Punkt) -> f64 {
    distance_m(a.0, a.1, b.0, b.1)
}

fn laenge(linie: &[Punkt]) -> f64 {
    linie.windows(2).map(|p| meter(p[0], p[1])).sum()
}

/// Der Punkt nach einem Anteil der Linie
fn stelle(linie: &[Punkt], anteil: f64) -> Punkt {
    let mut rest = anteil * laenge(linie);
    for p in linie.windows(2) {
        let l = meter(p[0], p[1]);
        if rest <= l {
            let t = if l > 0.0 { rest / l } else { 0.0 };
            return (p[0].0 + t * (p[1].0 - p[0].0), p[0].1 + t * (p[1].1 - p[0].1));
        }
        rest -= l;
    }
    linie[linie.len() - 1]
}

/// Minuten seit einem festen Tag, für «1799-09-24T14:00». Jeder Verlauf bleibt in einem Jahr.
fn minuten(zeit: &str) -> i64 {
    let zahl = |von: usize, bis: usize| zeit[von..bis].parse::<i64>().expect(zeit);
    assert_eq!(zeit.len(), 16, "{zeit}");
    let (monat, tag) = (zahl(5, 7), zahl(8, 10));
    let vorher: i64 = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        .iter()
        .take(monat as usize - 1)
        .sum();
    ((vorher + tag) * 24 + zahl(11, 13)) * 60 + zahl(14, 16)
}

/// Tag und Monat, wie sie in der lesbaren Zeit stehen: «24.» und «September»
fn nennt_tag(text: &str, zeit: &str) -> bool {
    const MONATE: [&str; 12] = [
        "Januar",
        "Februar",
        "März",
        "April",
        "Mai",
        "Juni",
        "Juli",
        "August",
        "September",
        "Oktober",
        "November",
        "Dezember",
    ];
    let tag: u32 = zeit[8..10].parse().unwrap();
    let monat: usize = zeit[5..7].parse().unwrap();
    text.split_whitespace().any(|w| w == format!("{tag}.")) && text.contains(MONATE[monat - 1])
}

fn pruefe(wo: &str, land: &str, v: &Verlauf, linien: &HashMap<String, Vec<Punkt>>, banner: &str) {
    assert!(!v.spruch.is_empty() && !v.ergebnis.text.is_empty(), "{wo}");
    assert!(v.ergebnis.seite.is_none_or(|s| s < 2), "{wo}");
    assert!(!v.einleitung.is_empty() && !v.ausgang.is_empty(), "{wo}");
    assert!(v.seiten.iter().all(|s| !s.is_empty()), "{wo}");
    for q in v.quellen.values() {
        // Zeno.org gibt es nur ohne Verschlüsselung.
        let sicher = q.url.starts_with("https://") || q.url.starts_with("http://www.zeno.org/");
        assert!(sicher && !q.name.is_empty(), "{wo}: {}", q.url);
    }
    for e in v.einheiten.values() {
        assert!(e.seite < 2 && !e.name.is_empty(), "{wo}: {}", e.name);
        let zeichen = e.zeichen.as_deref().unwrap_or("schiff");
        assert!(
            ["festung", "geschuetz", "schiff", "stab"].contains(&zeichen),
            "{wo}: {zeichen}"
        );
        assert!(e.staerke.as_ref().is_none_or(|s| !s.is_empty()), "{wo}: {}", e.name);
        assert!(e.zahl.is_some() == e.bloecke.is_some(), "{wo}: {}", e.name);
        assert!(e.mann.is_none() || e.zahl.is_none(), "{wo}: {}", e.name);
        if let Some(f) = &e.fahne {
            assert!(banner.contains(&format!("\n  {f}: ")), "{wo}: Banner {f}");
        }
    }
    let heere = &v.heere;
    assert!(
        heere.mann.iter().chain(&heere.block).all(|&m| m > 0) && !heere.text.is_empty(),
        "{wo}"
    );
    for figur in v
        .fussvolk
        .iter()
        .chain(v.einheiten.values().filter_map(|e| e.figur.as_ref()))
    {
        let modell = format!("{}/../../models/{figur}.glb", env!("CARGO_MANIFEST_DIR"));
        assert!(fs::exists(&modell).unwrap(), "{wo}: {modell} fehlt");
    }
    assert!(!heere.quellen.is_empty(), "{wo}");
    assert!(
        heere.quellen.iter().all(|q| v.quellen.contains_key(q)),
        "{wo}: Quelle der Heere"
    );
    for a in &v.anlagen {
        assert!(
            ["mauer", "letzi", "graben", "hag", "bruecke", "ort"].contains(&a.art.as_str()),
            "{wo}: {}",
            a.art
        );
        assert!(
            a.name.as_ref().is_none_or(|n| !n.is_empty()) && a.ab < v.schritte.len(),
            "{wo}"
        );
        let ort = a.art == "ort";
        assert!(
            (a.punkte.len() == 1) == ort && (!ort || a.name.is_some()),
            "{wo}: {}",
            a.art
        );
        assert!(
            a.punkte.windows(2).all(|p| meter(p[0], p[1]) < 4000.0),
            "{wo}: {} springt",
            a.art
        );
    }
    // Bei Marignano in Italien kennt Maply keine Wanderungen.
    assert!(
        v.schritte.iter().any(|s| s.wanderung.is_some()) || wo == "Schlacht bei Marignano",
        "{wo}: keine Wanderung dazu"
    );
    let mut vorher = 0;
    let mut zuletzt: HashMap<&str, Punkt> = HashMap::new();
    for s in &v.schritte {
        let wo = format!("{wo}, {}", s.titel);
        let (von, bis) = (minuten(&s.von), minuten(&s.bis));
        assert!(von >= vorher && bis > von, "{wo}: Zeit läuft rückwärts");
        vorher = von;
        assert!(
            nennt_tag(&s.zeit, &s.von) || nennt_tag(&s.zeit, &s.bis),
            "{wo}: «{}» passt nicht zu {}",
            s.zeit,
            s.von
        );
        assert!(
            !s.text.is_empty() && !s.quellen.is_empty(),
            "{wo}: Text oder Quelle fehlt"
        );
        for q in &s.quellen {
            assert!(v.quellen.contains_key(q), "{wo}: Quelle {q}");
        }
        if let Some(w) = &s.wanderung {
            assert!(linien.contains_key(w), "{wo}: Wanderung {w}");
        }
        let (lon, lat) = match land {
            // Marignano liegt südlich von Mailand.
            "ch" => (5.7..=10.6, 45.3..=47.9),
            "at" => (9.5..=17.2, 46.3..=49.1),
            _ => panic!("{wo}: Land {land}"),
        };
        let in_der_naehe = |p: Punkt| lon.contains(&p.0) && lat.contains(&p.1);
        for wer in s.takt.keys().chain(&s.geschlagen).chain(s.mann.keys()) {
            assert!(s.wege.contains_key(wer), "{wo}: {wer} ist nicht dabei");
        }
        for (a, b) in s.takt.values() {
            assert!(0.0 <= *a && a < b && *b <= 1.0, "{wo}: Takt {a} bis {b}");
        }
        for k in &s.kaempfe {
            assert!(in_der_naehe(k.punkt) && !k.name.is_empty(), "{wo}: {}", k.name);
        }

        let mut enden = HashMap::new();
        for (wer, weg) in &s.wege {
            let einheit = v.einheiten.get(wer).unwrap_or_else(|| panic!("{wo}: {wer}"));
            let mut strecke = 0.0;
            let mut punkte: Vec<Punkt> = Vec::new();
            let mut von_hand = false;
            for stueck in weg {
                let (anfang, ende, l) = match stueck {
                    Stueck::Punkt(lon, lat) => {
                        von_hand = true;
                        let p = (*lon, *lat);
                        (p, p, 0.0)
                    }
                    Stueck::Teil { wanderung, teil } => {
                        let linie = linien.get(wanderung).unwrap_or_else(|| panic!("{wo}: {wanderung}"));
                        let (a, b) = teil.unwrap_or((0.0, 1.0));
                        assert!((0.0..=1.0).contains(&a) && (0.0..=1.0).contains(&b), "{wo}: Teil");
                        // Zwei Wanderungen müssen aneinander anschliessen.
                        if let Some(&letzter) = punkte.last() {
                            let luecke = meter(letzter, stelle(linie, a));
                            assert!(luecke < 5000.0, "{wo}: {wer} springt {luecke:.0} m");
                        }
                        (stelle(linie, a), stelle(linie, b), (b - a).abs() * laenge(linie))
                    }
                };
                if let Some(&letzter) = punkte.last() {
                    strecke += meter(letzter, anfang);
                }
                strecke += l;
                punkte.extend([anfang, ende]);
            }
            assert!(
                !punkte.is_empty() && punkte.iter().all(|&p| in_der_naehe(p)),
                "{wo}: {wer}"
            );
            assert!(
                !(von_hand && strecke > 0.0) || s.ungefaehr.is_some(),
                "{wo}: Der Weg von {wer} ist von Hand gesetzt, aber nicht als ungefähr markiert"
            );
            if let Some(&letzter) = zuletzt.get(wer.as_str()) {
                let sprung = meter(letzter, punkte[0]);
                assert!(
                    sprung < 400.0,
                    "{wo}: {wer} beginnt {sprung:.0} m neben dem letzten Halt"
                );
            }
            let (a, b) = s.takt.get(wer).copied().unwrap_or((0.0, 1.0));
            let tempo = strecke / 1000.0 / ((bis - von) as f64 / 60.0 * (b - a));
            let hoechstens = if einheit.reiter { 20.0 } else { 8.0 };
            assert!(tempo <= hoechstens, "{wo}: {wer} wäre {tempo:.1} km/h schnell");
            enden.insert(wer.as_str(), punkte[punkte.len() - 1]);
        }
        // Wer einen Schritt lang fehlt, darf anderswo wieder auftauchen.
        zuletzt = enden;
    }
}

#[test]
fn verlaeufe_stimmen() {
    let web = concat!(env!("CARGO_MANIFEST_DIR"), "/../../web");
    let lies = |datei: &str| fs::read_to_string(format!("{web}/{datei}")).unwrap();
    let lade = |ordner: &str| {
        let linien: HashMap<_, _> =
            serde_json::from_str::<Vec<Wanderung>>(&lies(&format!("public/daten/{ordner}wanderungen.json")))
                .unwrap()
                .into_iter()
                .map(|w| (w.id, dekodiere(&w.linie)))
                .collect();
        let orte = ["militaer", "orte"].map(|d| lies(&format!("public/daten/{ordner}{d}.json")));
        (linien, orte.concat())
    };
    let laender = HashMap::from([("ch", lade("")), ("at", lade("at/"))]);
    let banner = lies("src/banner.ts").replace('\r', "");
    let verzeichnis: Vec<Eintrag> = serde_json::from_str(&lies("src/verlaeufe.json")).unwrap();
    for e in &verzeichnis {
        let (linien, orte) = &laender[e.land.as_str()];
        assert!(
            !e.titel.is_empty() && !e.jahr.is_empty() && !e.ort.is_empty(),
            "{}",
            e.id
        );
        for q in &e.schlachten {
            assert!(orte.contains(&format!("\"{q}\"")), "{}: {q} fehlt auf der Karte", e.id);
        }
        let v = serde_json::from_str(&lies(&format!("src/verlaeufe/{}.json", e.id)))
            .unwrap_or_else(|f| panic!("{}: {f}", e.id));
        pruefe(&e.titel, &e.land, &v, linien, &banner);
    }
    let dateien = fs::read_dir(format!("{web}/src/verlaeufe")).unwrap().count();
    assert_eq!(dateien, verzeichnis.len(), "Datei ohne Eintrag im Verzeichnis");
}
