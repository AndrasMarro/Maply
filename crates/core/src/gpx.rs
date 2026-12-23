//! GPX lesen und schreiben, das Austauschformat für Touren.

use crate::line::{Point, evenly, lengths};
use std::fmt::Write;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(getter_with_clone)]
#[derive(Debug, Clone, PartialEq)]
pub struct GpxTrack {
    pub name: String,
    /// Länge und Breite abwechselnd
    pub lonlat: Vec<f64>,
    /// Meter ab Start an jedem Punkt
    pub dist: Vec<f64>,
    /// Höhe an jedem Punkt. Leer, wenn sie auch nur an einem fehlt
    pub heights: Vec<f64>,
}

/// Schreibt eine Tour als GPX 1.1. `heights` sind Höhen in gleichen Abständen über die ganze Strecke.
#[wasm_bindgen]
pub fn write_gpx(name: &str, lonlat: &[f64], heights: &[f64]) -> String {
    let line: &[Point] = lonlat.as_chunks().0;
    let dist = lengths(line);
    let end = dist.last().copied().unwrap_or(0.0);
    let height = |d: f64| {
        let at = if end > 0.0 {
            d / end * (heights.len() - 1) as f64
        } else {
            0.0
        };
        let i = (at as usize).min(heights.len() - 2);
        heights[i] + (at - i as f64) * (heights[i + 1] - heights[i])
    };
    let name = escape(name);
    let mut gpx = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
        <gpx version=\"1.1\" creator=\"Maply\" xmlns=\"http://www.topografix.com/GPX/1/1\">\n\
        <metadata><name>{name}</name></metadata>\n<trk><name>{name}</name><trkseg>\n"
    );
    for (p, d) in line.iter().zip(&dist) {
        let _ = write!(gpx, "<trkpt lat=\"{:.6}\" lon=\"{:.6}\">", p[1], p[0]);
        if heights.len() > 1 {
            let _ = write!(gpx, "<ele>{:.1}</ele>", height(*d));
        }
        gpx.push_str("</trkpt>\n");
    }
    gpx.push_str("</trkseg></trk>\n</gpx>\n");
    gpx
}

/// Liest die Strecke aus einer GPX-Datei: alle Tracks hintereinander, ohne Track die Route.
#[wasm_bindgen]
pub fn read_gpx(text: &str) -> Result<GpxTrack, JsError> {
    parse(text).map_err(JsError::new)
}

fn parse(text: &str) -> Result<GpxTrack, &'static str> {
    // `roxmltree` lehnt Dateien mit eigenen Definitionen (DTD) ab, das schützt vor XML-Bomben.
    let doc = roxmltree::Document::parse(text.trim_start_matches('\u{feff}'))
        .map_err(|_| "Diese Datei ist kein lesbares GPX.")?;
    let all = |tag: &'static str| doc.descendants().filter(move |n| n.tag_name().name() == tag);
    let points: Vec<_> = match all("trkpt").next() {
        Some(_) => all("trkpt").collect(),
        None => all("rtept").collect(),
    };
    let (mut line, mut heights): (Vec<Point>, Vec<f64>) = (Vec::new(), Vec::new());
    for p in &points {
        let number = |a: &str| p.attribute(a).and_then(|v| v.trim().parse::<f64>().ok());
        let (Some(lon), Some(lat)) = (number("lon"), number("lat")) else {
            return Err("In dieser GPX-Datei fehlen Koordinaten.");
        };
        if !(-180.0..=180.0).contains(&lon) || !(-90.0..=90.0).contains(&lat) {
            return Err("In dieser GPX-Datei sind Koordinaten ungültig.");
        }
        line.push([lon, lat]);
        let ele = p.children().find(|c| c.tag_name().name() == "ele");
        heights.extend(
            ele.and_then(|e| e.text()?.trim().parse::<f64>().ok())
                .filter(|h| h.is_finite()),
        );
    }
    let dist = lengths(&line);
    if dist.last().is_none_or(|d| *d < 1.0) {
        return Err("In dieser GPX-Datei ist keine Strecke.");
    }
    if heights.len() < line.len() {
        heights.clear();
    }
    let name = all("name")
        .filter(|n| {
            n.parent()
                .is_some_and(|p| ["trk", "rte", "metadata"].contains(&p.tag_name().name()))
        })
        .filter_map(|n| n.text())
        .map(str::trim)
        .find(|t| !t.is_empty());
    Ok(GpxTrack {
        name: name.unwrap_or_default().chars().take(120).collect(),
        lonlat: line.into_flattened(),
        dist,
        heights,
    })
}

/// Steuerzeichen sind in XML verboten und fallen weg.
fn escape(text: &str) -> String {
    text.chars()
        .filter(|c| !c.is_control())
        .fold(String::new(), |mut s, c| {
            match c {
                '&' => s.push_str("&amp;"),
                '<' => s.push_str("&lt;"),
                '>' => s.push_str("&gt;"),
                _ => s.push(c),
            }
            s
        })
}

/// Höhen eines Tracks in gleichen Abständen, für Touren ausserhalb der Schweiz.
#[wasm_bindgen]
impl GpxTrack {
    pub fn even(&self, count: usize) -> Vec<f64> {
        if self.heights.is_empty() || count < 2 {
            return Vec::new();
        }
        evenly(&self.dist, &self.heights, count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn geschriebenes_laesst_sich_wieder_lesen() {
        let line = [8.0, 47.0, 8.01, 47.0, 8.02, 47.0];
        let gpx = write_gpx("Tal & <Berg>\u{1} «Süd»", &line, &[400.0, 600.0]);
        let t = parse(&gpx).unwrap();
        assert_eq!(
            (t.name.as_str(), t.lonlat.as_slice()),
            ("Tal & <Berg> «Süd»", line.as_slice())
        );
        assert_eq!(t.heights, [400.0, 500.0, 600.0]);
        assert!((t.dist[2] - 1517.0).abs() < 2.0, "{:?}", t.dist);
        assert_eq!(t.even(2), [400.0, 600.0]);
        // Ohne Höhen fehlt das Feld ganz.
        assert!(
            !write_gpx("x", &line, &[]).contains("ele")
                && parse(&write_gpx("x", &line, &[])).unwrap().heights.is_empty()
        );
    }

    #[test]
    fn fremde_dateien() {
        let track = "\u{feff}<?xml version='1.0'?><gpx xmlns='http://www.topografix.com/GPX/1/0'>\
            <wpt lat='1' lon='1'><name>Hütte</name></wpt><rte><rtept lat='2' lon='2'/></rte>\
            <trk><name> Runde </name><trkseg><trkpt lat='47' lon='8'><ele>500</ele></trkpt></trkseg>\
            <trkseg><trkpt lat='47.01' lon='8'/></trkseg></trk></gpx>";
        let t = parse(track).unwrap();
        assert_eq!((t.name.as_str(), t.lonlat.len(), t.heights.len()), ("Runde", 4, 0));
        let route = "<gpx><rte><rtept lat='47' lon='8'/><rtept lat='47.01' lon='8'/></rte></gpx>";
        assert_eq!(parse(route).unwrap().lonlat, [8.0, 47.0, 8.0, 47.01]);
    }

    #[test]
    fn kaputte_dateien_geben_einen_fehler() {
        for text in [
            "",
            "kein xml",
            "<gpx></gpx>",
            "<gpx><trk><trkseg><trkpt lat='47' lon='8'/></trkseg></trk></gpx>",
            "<gpx><trk><trkseg><trkpt lat='47' lon='8'/><trkpt lat='x' lon='8'/></trkseg></trk></gpx>",
            "<gpx><trk><trkseg><trkpt lat='47' lon='8'/><trkpt lat='147' lon='8'/></trkseg></trk></gpx>",
            "<gpx><trk><trkseg><trkpt lat='47' lon='8'/><trkpt lat='NaN' lon='8'/></trkseg></trk></gpx>",
            "<!DOCTYPE g [<!ENTITY a 'aaaa'>]><gpx><rte><name>&a;</name><rtept lat='47' lon='8'/><rtept lat='48' lon='8'/></rte></gpx>",
        ] {
            assert!(parse(text).is_err(), "{text}");
        }
    }
}
