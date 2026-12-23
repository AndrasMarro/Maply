//! Abfragen bei OpenStreetMap, Wikidata und dem Geoportal des Bundes.

use crate::{
    bilder::{self, Bild},
    osm::{Art, Element, Ort, weblink},
};
use serde::{Deserialize, de::DeserializeOwned};
use std::{collections::HashMap, error::Error, thread::sleep, time::Duration};
use ureq::Agent;

pub type Ergebnis<T> = Result<T, Box<dyn Error + Send + Sync>>;

const WIKIDATA: &str = "https://query.wikidata.org/sparql";
const OVERPASS: [&str; 2] = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
];
const DENKMAELER: &str = "https://api3.geo.admin.ch/rest/services/api/MapServer/identify\
    ?geometryType=esriGeometryEnvelope&geometry=5.9,45.8,10.6,47.9&sr=4326&imageDisplay=500,500,96\
    &mapExtent=5.9,45.8,10.6,47.9&tolerance=0&layers=all:ch.vbs.armee-kriegsdenkmaeler\
    &geometryFormat=geojson&lang=de&limit=200";

/// `LAND` ist das Länderkürzel, `ZUSATZ` holt mehr für einzelne Städte.
const ABFRAGE_ORTE: &str = r#"[out:json][timeout:140];
area["ISO3166-1"="LAND"][admin_level=2]->.land;
(
  nwr["historic"~"^(castle|ruins|monument|memorial|fort|tower|city_gate|battlefield|archaeological_site|tank_trap|bunker)$"](area.land);
  nwr["tourism"~"^(viewpoint|alpine_hut|wilderness_hut|museum)$"](area.land);
  nwr["tourism"~"^(attraction|theme_park|zoo|aquarium|hotel|guest_house|hostel|motel|camp_site)$"]["name"](area.land);
  nwr["amenity"~"^(restaurant|cafe|biergarten)$"]["name"](area.land);
  nwr["natural"="water"]["name"]["wikidata"](area.land);
  nwr["waterway"="waterfall"]["name"](area.land);
  nwr["landuse"="winter_sports"]["name"](area.land);
  nwr["military"~"^(bunker|tank_trap)$"](area.land);
  nwr["barrier"~"^(tank_trap|dragons_teeth)$"](area.land);
  nwr["building"="bunker"](area.land);
  node["amenity"="drinking_water"](area.land);
  nwr["amenity"="fountain"]["drinking_water"="yes"](area.land);
  nwr["natural"="spring"]["drinking_water"="yes"](area.land);
  nwr["amenity"~"^(place_of_worship|monastery)$"]["name"]["wikidata"](area.land);
  nwr["historic"="monastery"]["name"]["wikidata"](area.land);
  nwr["amenity"~"^(townhall|courthouse)$"]["name"]["wikidata"](area.land);
  nwr["office"="government"]["name"]["wikidata"](area.land);
  nwr["building"~"^(government|parliament)$"]["name"]["wikidata"](area.land);
  nwr["name"~"^(Schweizerische|Österreichische|Oesterreichische) Nationalbank$|^Liechtensteinische Landesbank$"](area.land);
  nwr["ruins"="yes"]["name"]["wikidata"](area.land);
  nwr["historic"="mine"]["name"](area.land);
  nwr["abandoned"="yes"]["name"](area.land);
  nwr["abandoned:building"]["name"](area.land);
  nwr["abandoned:tourism"]["name"](area.land);
  ZUSATZ
);
out tags center;"#;

/// `LAND` ist die Nummer des Landes in Wikidata.
const ABFRAGE_SCHLACHTEN: &str = r#"SELECT ?b ?bLabel (MIN(?d) AS ?datum) (SAMPLE(?p) AS ?punkt)
  (SAMPLE(?o) AS ?ort) (SAMPLE(?g) AS ?gemeinde) WHERE {
  { ?b wdt:P17 wd:LAND } UNION { ?b wdt:P276/wdt:P17 wd:LAND } UNION { ?b wdt:P131/wdt:P17 wd:LAND }
  ?b wdt:P31/wdt:P279* wd:Q178561.
  OPTIONAL { ?b wdt:P585|wdt:P580 ?d }
  OPTIONAL { ?b wdt:P625 ?p }
  OPTIONAL { ?b wdt:P276/wdt:P625 ?o }
  OPTIONAL { ?b wdt:P131/wdt:P625 ?g }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,fr,it,en" }
} GROUP BY ?b ?bLabel"#;

const ABFRAGE_BILDER: &str = r#"SELECT ?i ?p ?b WHERE {
  SERVICE wikibase:box {
    ?i wdt:P625 ?p.
    bd:serviceParam wikibase:cornerSouthWest "Point(SUEDWEST)"^^geo:wktLiteral;
      wikibase:cornerNorthEast "Point(NORDOST)"^^geo:wktLiteral.
  }
  ?i wdt:P18 ?b.
}"#;

pub struct Netz(Agent);

type Antwortet = ureq::http::Response<ureq::Body>;

/// Antwort von OpenStreetMap
#[derive(Deserialize)]
pub struct Antwort<T> {
    osm3s: Info,
    pub elements: Vec<T>,
    /// Bricht die Abfrage ab, steht hier der Grund, und die Liste ist unvollständig.
    remark: Option<String>,
}

#[derive(Deserialize)]
struct Info {
    timestamp_osm_base: String,
}

/// Artikel als `sprache:Titel` und in wie vielen Sprachen es einen gibt
pub struct Artikel {
    pub seite: String,
    pub sprachen: Option<u32>,
}

impl Netz {
    pub fn neu() -> Self {
        let agent = Agent::config_builder()
            .user_agent("wanderkarten-daten/0.1")
            .timeout_global(Some(Duration::from_secs(150)))
            .build();
        Netz(agent.into())
    }

    pub fn hole<T: DeserializeOwned>(
        &self,
        was: &str,
        anfrage: impl Fn(&Agent, usize) -> Result<Antwortet, ureq::Error>,
    ) -> Ergebnis<T> {
        self.versuche(was, |versuch| {
            let mut a = anfrage(&self.0, versuch)?;
            a.body_mut().with_config().limit(250 << 20).read_json()
        })
    }

    pub fn bytes(&self, was: &str, anfrage: impl Fn(&Agent) -> Result<Antwortet, ureq::Error>) -> Ergebnis<Vec<u8>> {
        self.versuche(was, |_| anfrage(&self.0)?.body_mut().read_to_vec())
    }

    /// Fünf Versuche mit wachsender Pause, weil die offenen Server zeitweise überlastet sind.
    fn versuche<T>(&self, was: &str, frage: impl Fn(usize) -> Result<T, ureq::Error>) -> Ergebnis<T> {
        let mut versuch = 0;
        loop {
            match frage(versuch) {
                Ok(wert) => return Ok(wert),
                Err(e) if versuch == 4 => return Err(format!("{was}: {e}").into()),
                Err(e) => eprintln!("{was}: {e}, neuer Versuch"),
            }
            versuch += 1;
            sleep(Duration::from_secs(20 * versuch as u64));
        }
    }

    fn sparql(&self, was: &str, abfrage: &str) -> Ergebnis<Vec<Zeile>> {
        let antwort: Sparql = self.hole(was, |a, _| {
            a.post(WIKIDATA).send_form([("format", "json"), ("query", abfrage)])
        })?;
        Ok(antwort.results.bindings)
    }

    /// Alle Elemente und der Stand der Daten (`JJJJ-MM-TT`).
    pub fn osm(&self, land: &str, zusatz: &str) -> Ergebnis<(Vec<Element>, String)> {
        let a: Antwort<Element> = self.overpass(&ABFRAGE_ORTE.replace("LAND", land).replace("ZUSATZ", zusatz))?;
        Ok((a.elements, a.osm3s.timestamp_osm_base.chars().take(10).collect()))
    }

    pub fn overpass<T: DeserializeOwned>(&self, abfrage: &str) -> Ergebnis<Antwort<T>> {
        let a: Antwort<T> = self.hole("OpenStreetMap", |a, versuch| {
            a.post(OVERPASS[versuch % OVERPASS.len()])
                .send_form([("data", abfrage)])
        })?;
        match a.remark {
            Some(grund) => Err(format!("OpenStreetMap unvollständig: {grund}").into()),
            None => Ok(a),
        }
    }

    /// Wikipedia-Artikel und Bekanntheit zu Wikidata-Nummern, Deutsch vor Französisch, Italienisch und Englisch.
    pub fn artikel(&self, nummern: &[String]) -> Ergebnis<HashMap<String, Artikel>> {
        const SPRACHEN: [&str; 4] = ["de", "fr", "it", "en"];
        let seiten = SPRACHEN.map(|s| format!("<https://{s}.wikipedia.org/>")).join(" ");
        let mut beste: HashMap<String, (usize, Artikel)> = HashMap::new();
        for teil in nummern.chunks(800) {
            let werte = teil.iter().map(|q| format!("wd:{q}")).collect::<Vec<_>>().join(" ");
            let zeilen = self.sparql(
                "Wikipedia-Artikel",
                &format!("SELECT ?i ?seite ?titel ?rang WHERE {{ VALUES ?i {{ {werte} }} VALUES ?seite {{ {seiten} }} ?a schema:about ?i; schema:isPartOf ?seite; schema:name ?titel. ?i wikibase:sitelinks ?rang }}"),
            )?;
            for z in zeilen {
                let (Some(i), Some(seite), Some(titel)) = (z.wert("i"), z.wert("seite"), z.wert("titel")) else {
                    continue;
                };
                let Some(folge) = SPRACHEN
                    .iter()
                    .position(|s| seite.starts_with(&format!("https://{s}.")))
                else {
                    continue;
                };
                let neu = Artikel {
                    seite: format!("{}:{titel}", SPRACHEN[folge]),
                    sprachen: z.wert("rang").and_then(|r| r.parse().ok()),
                };
                let nummer = letzter_teil(i).to_owned();
                if beste.get(&nummer).is_none_or(|alt| folge < alt.0) {
                    beste.insert(nummer, (folge, neu));
                }
            }
        }
        Ok(beste.into_iter().map(|(q, (_, artikel))| (q, artikel)).collect())
    }

    /// Alles mit Bild und Ort in Wikidata. Das ganze Land auf einmal wäre für den Dienst zu viel.
    pub fn bilder(&self, [west, sued, ost, nord]: [f64; 4]) -> Ergebnis<Vec<Bild>> {
        let mut alle = Vec::new();
        for x in 0..(ost - west).ceil() as u32 {
            for y in 0..((nord - sued) * 2.0).ceil() as u32 {
                let (w, s) = (west + f64::from(x), sued + f64::from(y) / 2.0);
                let abfrage = ABFRAGE_BILDER
                    .replace("SUEDWEST", &format!("{w:.4} {s:.4}"))
                    .replace("NORDOST", &format!("{:.4} {:.4}", w + 1.0, s + 0.5));
                alle.extend(self.sparql("Bilder", &abfrage)?.iter().filter_map(|z| {
                    let (lon, lat) = z.wert("p").and_then(punkt)?;
                    Some(Bild {
                        nummer: letzter_teil(z.wert("i")?).to_owned(),
                        lon,
                        lat,
                        datei: bilder::datei(letzter_teil(z.wert("b")?))?,
                    })
                }));
            }
        }
        Ok(alle)
    }

    /// `rahmen` ist West, Süd, Ost, Nord. Manche Einträge nennen das Land nur als Beteiligtes, gekämpft wurde anderswo.
    pub fn schlachten(&self, land: &str, rahmen: [f64; 4]) -> Ergebnis<Vec<Ort>> {
        let [west, sued, ost, nord] = rahmen;
        Ok(self
            .sparql("Schlachten", &ABFRAGE_SCHLACHTEN.replace("LAND", land))?
            .iter()
            .filter_map(schlacht)
            .filter(|o| (west..=ost).contains(&o.lon) && (sued..=nord).contains(&o.lat))
            .collect())
    }

    pub fn kriegsdenkmaeler(&self) -> Ergebnis<Vec<Ort>> {
        #[derive(Deserialize)]
        struct Antwort {
            results: Vec<Eintrag>,
        }
        #[derive(Deserialize)]
        struct Eintrag {
            geometry: Punkte,
            properties: Angaben,
        }
        #[derive(Deserialize)]
        struct Punkte {
            coordinates: Vec<[f64; 2]>,
        }
        #[derive(Deserialize)]
        struct Angaben {
            inventar_nr: String,
            bezeichnung: Option<String>,
            kategorie: Option<String>,
            thema: Option<String>,
            form: Option<String>,
            baujahr: Option<String>,
            link_zum_objekt: Option<String>,
        }
        let mut orte = Vec::new();
        loop {
            let adresse = format!("{DENKMAELER}&offset={}", orte.len());
            let seite: Antwort = self.hole("Kriegsdenkmäler", |a, _| a.get(&adresse).call())?;
            if seite.results.is_empty() {
                return Ok(orte);
            }
            for Eintrag {
                geometry,
                properties: p,
            } in seite.results
            {
                let [lon, lat] = *geometry.coordinates.first().ok_or("Kriegsdenkmal ohne Koordinate")?;
                let mut o = Ort::neu(
                    p.inventar_nr,
                    Art::Kriegsdenkmal,
                    lon,
                    lat,
                    p.form.as_deref().unwrap_or("Kriegsdenkmal"),
                );
                o.name = p.bezeichnung;
                o.info = Some(
                    [p.kategorie, p.thema]
                        .into_iter()
                        .flatten()
                        .collect::<Vec<_>>()
                        .join(": "),
                )
                .filter(|i| !i.is_empty());
                o.jahr = p.baujahr;
                o.pdf = p.link_zum_objekt.and_then(|l| weblink(&l));
                orte.push(o);
            }
        }
    }
}

#[derive(Deserialize)]
struct Sparql {
    results: Bindings,
}

#[derive(Deserialize)]
struct Bindings {
    bindings: Vec<Zeile>,
}

#[derive(Deserialize)]
struct Zeile(HashMap<String, Wert>);

#[derive(Deserialize)]
struct Wert {
    value: String,
}

impl Zeile {
    fn wert(&self, name: &str) -> Option<&str> {
        self.0.get(name).map(|w| w.value.as_str())
    }
}

fn letzter_teil(adresse: &str) -> &str {
    adresse.rsplit('/').next().unwrap_or(adresse)
}

/// `Point(8.59 46.64)`
fn punkt(wkt: &str) -> Option<(f64, f64)> {
    let (lon, lat) = wkt.strip_prefix("Point(")?.strip_suffix(')')?.split_once(' ')?;
    Some((lon.parse().ok()?, lat.parse().ok()?))
}

/// Nur das Jahr: Die Tage vor 1582 sind in Wikidata teils julianisch, teils gregorianisch.
fn jahr(datum: &str) -> Option<String> {
    let (vor_christus, rest) = match datum.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, datum),
    };
    let zahl: i32 = rest.split('-').next()?.parse().ok()?;
    // Astronomische Zählung mit einem Jahr null: -0056 ist 57 v. Chr.
    Some(if vor_christus {
        format!("{} v. Chr.", zahl + 1)
    } else {
        zahl.to_string()
    })
}

/// Schlachten, die Wikidata nur in einer anderen Sprache benennt
const DEUTSCHE_NAMEN: [(&str, &str); 34] = [
    ("Q2888041", "Schlacht bei Ulrichen"),
    ("Q3636446", "Schlacht bei Genf"),
    ("Q16964596", "Gefecht bei Fraubrunnen"),
    ("Q16964597", "Gefecht bei Lengnau"),
    ("Q18712791", "Gefecht bei Oberwald"),
    ("Q18712792", "Gefecht bei Schwyz"),
    ("Q38250784", "Zweite Schlacht bei Ulrichen"),
    ("Q55165167", "Gefecht bei Amsteg"),
    ("Q55605028", "Gefecht am Gotthard"),
    ("Q55605034", "Schlacht an der Linth"),
    ("Q107261477", "Schlacht am Bodensee"),
    ("Q108032209", "Gefecht am Col de la Croix"),
    ("Q120269321", "Gefecht an der Teufelsbrücke"),
    ("Q368207", "Schlacht bei Leobersdorf"),
    ("Q1001663", "Schlacht an der Fischa"),
    ("Q2887986", "Kampf um Innsbruck"),
    ("Q2888045", "Gefecht bei Unken"),
    ("Q2890357", "Gefecht bei Waidring"),
    ("Q4871010", "Schlacht bei Feistritz"),
    ("Q5035984", "Kapitulation von Dornbirn"),
    ("Q5150714", "Gefecht bei Schöngrabern"),
    ("Q11154688", "Schlacht bei Waidhofen"),
    ("Q30693769", "Schlacht bei Wels"),
    ("Q124981340", "Gefecht bei Jennersdorf"),
    ("Q125030839", "Gefecht bei Markt Allhau"),
    ("Q125030977", "Gefecht bei Kaisersteinbruch"),
    ("Q125116962", "Gefecht bei Pilgersdorf"),
    ("Q125117239", "Gefecht bei Kirchschlag"),
    ("Q125117625", "Gefecht bei Apetlon"),
    ("Q125117905", "Gefecht bei Hagensdorf"),
    ("Q125122668", "Gefecht bei Pinkafeld"),
    ("Q125122711", "Gefecht bei Oberwart"),
    ("Q127225072", "Schlacht bei Hadersdorf am Kamp"),
    ("Q130803606", "Schlacht bei Wien"),
];

fn schlacht(z: &Zeile) -> Option<Ort> {
    let genau = z.wert("punkt").and_then(punkt);
    let (lon, lat) = genau.or_else(|| z.wert("ort").or(z.wert("gemeinde")).and_then(punkt))?;
    let nummer = letzter_teil(z.wert("b")?).to_owned();
    // Wikidata nennt das Kirchschlag im Waldviertel, gekämpft wurde in der Buckligen Welt.
    let (lon, lat) = if nummer == "Q125117239" {
        (16.284, 47.504)
    } else {
        (lon, lat)
    };
    let mut o = Ort::neu(
        nummer.clone(),
        Art::Schlacht,
        lon,
        lat,
        if genau.is_some() {
            "Schlachtort"
        } else {
            "Schlachtort, Lage ungefähr"
        },
    );
    o.name = DEUTSCHE_NAMEN
        .iter()
        .find(|(q, _)| *q == nummer)
        .map(|(_, name)| name.to_string())
        .or_else(|| z.wert("bLabel").map(gross));
    o.wikidata = Some(nummer);
    o.jahr = z.wert("datum").and_then(jahr);
    Some(o)
}

/// Französische und italienische Namen beginnen in Wikidata klein.
fn gross(name: &str) -> String {
    let mut zeichen = name.chars();
    zeichen
        .next()
        .map(|z| z.to_uppercase().chain(zeichen).collect())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn zeile(felder: &[(&str, &str)]) -> Zeile {
        Zeile(
            felder
                .iter()
                .map(|(k, v)| (k.to_string(), Wert { value: v.to_string() }))
                .collect(),
        )
    }

    #[test]
    fn jahre() {
        assert_eq!(jahr("1476-06-22T00:00:00Z").as_deref(), Some("1476"));
        assert_eq!(jahr("0298-01-01T00:00:00Z").as_deref(), Some("298"));
        assert_eq!(jahr("-0056-01-01T00:00:00Z").as_deref(), Some("57 v. Chr."));
        assert_eq!(jahr("unbekannt"), None);
    }

    #[test]
    fn schlacht_mit_genauem_und_ungefaehrem_ort() {
        let z = zeile(&[
            ("b", "http://www.wikidata.org/entity/Q1"),
            ("bLabel", "bataille d'Amsteg"),
            ("punkt", "Point(8.67 46.77)"),
            ("ort", "Point(9 47)"),
        ]);
        let o = schlacht(&z).unwrap();
        assert_eq!(
            (o.name.as_deref(), o.lon, o.typ.as_str()),
            (Some("Bataille d'Amsteg"), 8.67, "Schlachtort")
        );
        assert_eq!(o.wikidata.as_deref(), Some("Q1"));
        let deutsch = zeile(&[
            ("b", "http://www.wikidata.org/entity/Q55165167"),
            ("bLabel", "bataille d'Amsteg"),
            ("punkt", "Point(8.67 46.77)"),
        ]);
        assert_eq!(schlacht(&deutsch).unwrap().name.as_deref(), Some("Gefecht bei Amsteg"));
        assert_eq!(
            schlacht(&zeile(&[("b", "Q2"), ("gemeinde", "Point(9 47)")]))
                .unwrap()
                .typ,
            "Schlachtort, Lage ungefähr"
        );
    }

    #[test]
    fn schlacht_ohne_ort_faellt_weg() {
        assert!(schlacht(&zeile(&[("b", "Q4"), ("bLabel", "ohne Ort")])).is_none());
    }
}
