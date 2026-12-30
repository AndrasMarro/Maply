//! Klänge, gerechnet statt aufgenommen: schwingende Saiten, Trommelfelle, eine Glocke und ferne Geschütze.
//! So braucht es keine Dateien und keine Lizenzen, und jeder Kanton bekommt seinen eigenen Klang.

use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::*;

/// Rechnet einen Klang. Zuerst kommen alle Werte für das linke Ohr, dann alle für das rechte.
/// `saat` wählt die Spielart: beim Auftritt Tonart und Figur, im Gefecht die Abfolge der Schüsse.
#[wasm_bindgen]
pub fn klang(name: &str, rate: f32, saat: u32) -> Vec<f32> {
    let (sekunden, laut, hall) = match name {
        "auftritt" => (3.4, 0.5, 1.9),
        "signal" => (2.6, 0.55, 1.7),
        "schluss" => (6.0, 0.5, 2.6),
        "marsch" => (3.4, 0.24, 1.1),
        "gefecht" => (4.6, 0.42, 2.4),
        _ => return Vec::new(),
    };
    let mut b = Buehne::neu(rate.clamp(8_000.0, 192_000.0), sekunden, saat);
    match name {
        "auftritt" => auftritt(&mut b, saat),
        "signal" => {
            b.trommel(0.0, 0.8, 58.0, 0.0);
            b.trommel(0.62, 1.0, 52.0, 0.0);
        }
        "schluss" => {
            b.trommel(0.0, 0.7, 52.0, 0.0);
            b.glocke(0.55, 0.9, 196.0);
            b.glocke(2.35, 0.55, 196.0);
        }
        "marsch" => marsch(&mut b),
        _ => gefecht(&mut b),
    }
    b.mische(hall, laut)
}

/// Hackbrett: eine aufsteigende Figur und ein offener Schlussklang, darunter leise eine grosse Trommel
fn auftritt(b: &mut Buehne, saat: u32) {
    /// Halbtöne über dem Grundton, nur Dur und Quinten, damit es nie düster klingt
    const FIGUREN: [[i32; 5]; 5] = [
        [0, 7, 12, 16, 19],
        [7, 12, 14, 19, 24],
        [0, 4, 7, 14, 19],
        [12, 7, 16, 19, 24],
        [0, 7, 14, 16, 24],
    ];
    const GRUND: [i32; 7] = [-7, -5, -4, -2, 0, 2, 3];
    let grund = 220.0 * 2f32.powf(GRUND[saat as usize % 7] as f32 / 12.0);
    let figur = FIGUREN[saat as usize % 5];
    let ton = |halb: i32| grund * 2f32.powf(halb as f32 / 12.0);
    b.trommel(0.0, 0.34, 62.0, 0.0);
    for (i, &halb) in figur.iter().enumerate() {
        let wann = 0.02 + i as f32 * 0.105 + b.wuerfel() * 0.008;
        b.saite(wann, 0.42 + 0.09 * i as f32, ton(halb), -0.5 + 0.25 * i as f32);
    }
    // Der Schlussklang ist gebrochen wie von zwei Klöppeln.
    for (i, halb) in [0, 7, 12, figur[4]].into_iter().enumerate() {
        b.saite(
            0.68 + i as f32 * 0.022,
            if i == 3 { 0.8 } else { 0.5 },
            ton(halb),
            -0.45 + 0.3 * i as f32,
        );
    }
}

/// Zwei Takte einer Feldtrommel, die in einiger Entfernung vorbeizieht
fn marsch(b: &mut Buehne) {
    let achtel = 0.27;
    // Zeit in Achteln und Stärke. Die leisen Schläge sind Vorschläge der linken Hand.
    let schlaege = [
        (0.0, 1.0),
        (1.85, 0.25),
        (2.0, 0.8),
        (3.0, 0.45),
        (3.5, 0.5),
        (4.0, 0.95),
        (5.85, 0.25),
        (6.0, 0.8),
        (7.0, 0.45),
        (7.5, 0.5),
        (8.0, 1.0),
    ];
    for (i, (wann, laut)) in schlaege.into_iter().enumerate() {
        let genau = wann * achtel + b.wuerfel() * 0.009;
        let laut = laut * (0.92 + 0.16 * b.wuerfel());
        b.feldtrommel(genau, laut, if i % 2 == 0 { -0.12 } else { 0.12 });
    }
    b.trommel(0.0, 0.5, 66.0, -0.1);
    b.trommel(4.0 * achtel, 0.45, 66.0, -0.1);
    b.trommel(8.0 * achtel, 0.5, 66.0, -0.1);
}

/// Ein, zwei Geschütze hinter dem Hügel und dünnes Gewehrfeuer
fn gefecht(b: &mut Buehne) {
    let wann = 0.05 + b.wuerfel() * 0.3;
    let seite = b.wuerfel() - 0.5;
    b.geschuetz(wann, 1.0, seite);
    if b.wuerfel() > 0.45 {
        let spaeter = wann + 0.9 + b.wuerfel() * 0.8;
        b.geschuetz(spaeter, 0.55, -seite);
    }
    for _ in 0..7 {
        let wann = 0.3 + b.wuerfel() * 2.2;
        let laut = 0.05 + 0.1 * b.wuerfel();
        let seite = 1.6 * b.wuerfel() - 0.8;
        b.gewehr(wann, laut, seite);
    }
}

struct Buehne {
    rate: f32,
    links: Vec<f32>,
    rechts: Vec<f32>,
    zufall: u32,
}

impl Buehne {
    fn neu(rate: f32, sekunden: f32, saat: u32) -> Self {
        let n = (rate * sekunden) as usize;
        Buehne {
            rate,
            links: vec![0.0; n],
            rechts: vec![0.0; n],
            zufall: saat.wrapping_mul(0x9E37_79B9) | 1,
        }
    }

    /// 0 bis 1, bei gleicher Saat immer dieselbe Folge (Xorshift)
    fn wuerfel(&mut self) -> f32 {
        self.zufall ^= self.zufall << 13;
        self.zufall ^= self.zufall >> 17;
        self.zufall ^= self.zufall << 5;
        self.zufall as f32 / u32::MAX as f32
    }

    fn rauschen(&mut self) -> f32 {
        2.0 * self.wuerfel() - 1.0
    }

    /// Legt eine Stimme ab der Zeit `wann` dazu, `seite` geht von -1 (links) bis 1 (rechts).
    fn lege(&mut self, wann: f32, laut: f32, seite: f32, stimme: &[f32]) {
        let ab = (wann.max(0.0) * self.rate) as usize;
        let winkel = (seite.clamp(-1.0, 1.0) + 1.0) * PI / 4.0;
        let (l, r) = (laut * winkel.cos(), laut * winkel.sin());
        for (i, w) in stimme.iter().enumerate().take(self.links.len().saturating_sub(ab)) {
            self.links[ab + i] += l * w;
            self.rechts[ab + i] += r * w;
        }
    }

    /// Ein Chor aus drei Hackbrett-Saiten, leicht gegeneinander verstimmt und vom selben Klöppel getroffen
    fn saite(&mut self, wann: f32, laut: f32, hertz: f32, seite: f32) {
        for verstimmt in [-0.0011, 0.0002, 0.0013] {
            let hertz = hertz * (1.0 + verstimmt);
            let stimme = self.einzelsaite(hertz);
            self.lege(wann, laut * 0.33, seite, &stimme);
        }
        // Der Klöppel auf dem Holz des Instruments
        let kasten = [(118.0, 0.05, 0.30), (236.0, 0.035, 0.22), (415.0, 0.02, 0.12)];
        let holz = self.moden(0.16, &kasten, 0.0);
        self.lege(wann, laut * 0.5, seite * 0.4, &holz);
    }

    /// Eine Saite als Welle, die hin und her läuft und bei jedem Umlauf Höhen und Kraft verliert (Karplus und Strong)
    fn einzelsaite(&mut self, hertz: f32) -> Vec<f32> {
        let umlauf = self.rate / hertz;
        let daempfung = 0.32;
        // Tiefe Saiten klingen länger nach.
        let nachhall = 2.6 * (220.0 / hertz).powf(0.45);
        let verlust = 10f32.powf(-3.0 / (nachhall * hertz));
        // Der Filter hält die Welle um `daempfung` Werte auf, das zieht die Länge wieder ab.
        let laenge = umlauf - daempfung;
        let (ganz, bruch) = (laenge.floor() as usize, laenge.fract());
        let n = (self.rate * (nachhall * 0.9).min(2.7)) as usize;

        // Mit Filz bezogener Klöppel: ein weicher Stoss von einer Millisekunde, auf einem Siebtel der Saite
        let breite = (self.rate * 0.0009).max(2.0);
        let mut stoss = vec![0.0f32; (breite * 2.0) as usize + ganz / 7 + 2];
        for i in 0..breite as usize {
            let w = (0.5 - 0.5 * (TAU * i as f32 / breite).cos()) * (0.85 + 0.15 * self.rauschen());
            stoss[i] += w;
            stoss[i + ganz / 7] -= w;
        }

        let mut y = vec![0.0f32; n];
        for i in 0..n {
            let nimm = |zurueck: usize| if i >= zurueck { y[i - zurueck] } else { 0.0 };
            let a = nimm(ganz) * (1.0 - bruch) + nimm(ganz + 1) * bruch;
            let b = nimm(ganz + 1) * (1.0 - bruch) + nimm(ganz + 2) * bruch;
            y[i] = verlust * ((1.0 - daempfung) * a + daempfung * b) + stoss.get(i).copied().unwrap_or(0.0);
        }
        y
    }

    /// Eigenschwingungen eines Körpers: (Hertz, Abklingzeit, Stärke). `zug` hebt sie beim Anschlag kurz an.
    fn moden(&mut self, sekunden: f32, moden: &[(f32, f32, f32)], zug: f32) -> Vec<f32> {
        let mut y = vec![0.0f32; (self.rate * sekunden) as usize];
        let n = y.len();
        for &(hertz, abkling, laut) in moden {
            if hertz > self.rate * 0.45 {
                continue;
            }
            let mut phase = 0.0f32;
            for (i, w) in y.iter_mut().enumerate() {
                let t = i as f32 / self.rate;
                phase += TAU * hertz * (1.0 + zug * (-t / 0.045).exp()) / self.rate;
                // Kurzer Anlauf und sanftes Ende, sonst knackt es.
                let rand = (t / 0.0015).min(1.0) * ((n - i) as f32 / n as f32 * 5.0).min(1.0);
                *w += laut * phase.sin() * (-t / abkling).exp() * rand;
            }
        }
        y
    }

    /// Grosse Trommel: ein gespanntes Fell schwingt in krummen Vielfachen seines Grundtons.
    fn trommel(&mut self, wann: f32, laut: f32, hertz: f32, seite: f32) {
        let fell: Vec<_> = [
            (1.0, 0.62, 1.0),
            (1.593, 0.34, 0.5),
            (2.136, 0.24, 0.32),
            (2.653, 0.17, 0.2),
            (3.156, 0.12, 0.13),
            (3.65, 0.09, 0.08),
        ]
        .iter()
        .map(|&(mal, abkling, l)| (hertz * mal, abkling, l))
        .collect();
        let mut y = self.moden(2.2, &fell, 0.35);
        // Der Schlegel selbst: dumpf und kurz
        let mut tief = Tiefpass::neu(420.0, self.rate);
        for (i, w) in y.iter_mut().enumerate().take((self.rate * 0.06) as usize) {
            let t = i as f32 / self.rate;
            *w += 0.9 * tief.naechster(self.rauschen()) * (-t / 0.012).exp() * (t / 0.001).min(1.0);
        }
        self.lege(wann, laut * 0.62, seite, &y);
    }

    /// Feldtrommel: zwei Felle und darunter Darmsaiten, die mitschnarren
    fn feldtrommel(&mut self, wann: f32, laut: f32, seite: f32) {
        let mut y = self.moden(
            0.3,
            &[
                (172.0, 0.07, 0.8),
                (274.0, 0.05, 0.5),
                (391.0, 0.035, 0.28),
                (540.0, 0.022, 0.15),
            ],
            0.12,
        );
        // Zweimal gefiltert: In der Ferne zischt nichts mehr.
        let mut tief = [2400.0, 2900.0].map(|hertz| Tiefpass::neu(hertz, self.rate));
        let mut hoch = Tiefpass::neu(700.0, self.rate);
        let nachklang = 0.05 + 0.045 * laut;
        for (i, w) in y.iter_mut().enumerate() {
            let t = i as f32 / self.rate;
            let hell = tief.iter_mut().fold(self.rauschen(), |w, filter| filter.naechster(w));
            let schnarren = hell - hoch.naechster(hell);
            *w += 1.5 * schnarren * (-t / nachklang).exp() * (t / 0.0012).min(1.0);
        }
        self.lege(wann, laut * 0.5, seite, &y);
    }

    /// Kirchenglocke: Unterton, Prime, Mollterz, Quinte, Oktave und was darüber mitklingt
    fn glocke(&mut self, wann: f32, laut: f32, prime: f32) {
        let teiltoene = [
            (0.5, 3.4, 0.55),
            (0.5012, 3.2, 0.25),
            (1.0, 2.3, 0.5),
            (1.0014, 2.2, 0.3),
            (1.19, 1.9, 0.5),
            (1.1925, 1.8, 0.25),
            (1.5, 1.1, 0.2),
            (2.0, 1.4, 0.55),
            (2.0031, 1.3, 0.3),
            (2.52, 0.7, 0.18),
            (2.99, 0.65, 0.22),
            (4.07, 0.4, 0.14),
            (5.4, 0.2, 0.07),
        ];
        let moden: Vec<_> = teiltoene
            .iter()
            .map(|&(mal, abkling, l)| (prime * mal, abkling, l))
            .collect();
        let y = self.moden(5.4, &moden, 0.0);
        self.lege(wann, laut * 0.3, 0.1, &y);
    }

    /// Geschütz in der Ferne: Die Luft schluckt alles Helle, übrig bleiben Druckwelle, Grollen und das Echo der Berge.
    fn geschuetz(&mut self, wann: f32, laut: f32, seite: f32) {
        let n = (self.rate * 1.6) as usize;
        let mut y = vec![0.0f32; n];
        let (mut a, mut b) = (Tiefpass::neu(210.0, self.rate), Tiefpass::neu(150.0, self.rate));
        let mut phase = 0.0f32;
        for (i, w) in y.iter_mut().enumerate() {
            let t = i as f32 / self.rate;
            phase += TAU * (34.0 + 52.0 * (-t / 0.07).exp()) / self.rate;
            let grollen =
                5.5 * b.naechster(a.naechster(self.rauschen())) * ((-t / 0.32).exp() + 0.25 * (-t / 0.9).exp());
            let druck = phase.sin() * (-t / 0.2).exp();
            *w = ((grollen + druck) * 1.7).tanh() * (t / 0.004).min(1.0) * (1.0 - t / 1.6);
        }
        self.lege(wann, laut * 0.75, seite, &y);
        // Jedes Echo hat einen längeren Weg und klingt dumpfer.
        for (spaet, leiser, hertz, wo) in [
            (0.42, 0.34, 170.0, -seite),
            (0.83, 0.2, 130.0, seite * 0.5),
            (1.38, 0.12, 100.0, -seite * 1.6),
        ] {
            let mut tief = Tiefpass::neu(hertz, self.rate);
            let echo: Vec<f32> = y.iter().map(|&w| tief.naechster(w)).collect();
            self.lege(wann + spaet, laut * leiser * 1.3, wo, &echo);
        }
    }

    /// Ein Gewehrschuss weit weg: ein trockener Knall ohne Tonhöhe
    fn gewehr(&mut self, wann: f32, laut: f32, seite: f32) {
        let (mut tief, mut hoch) = (Tiefpass::neu(1500.0, self.rate), Tiefpass::neu(320.0, self.rate));
        let y: Vec<f32> = (0..(self.rate * 0.22) as usize)
            .map(|i| {
                let t = i as f32 / self.rate;
                let dumpf = tief.naechster(self.rauschen());
                2.4 * (dumpf - hoch.naechster(dumpf))
                    * ((-t / 0.016).exp() + 0.16 * (-t / 0.07).exp())
                    * (t / 0.0008).min(1.0)
            })
            .collect();
        self.lege(wann, laut, seite, &y);
        self.lege(wann + 0.19, laut * 0.3, -seite, &y);
    }

    /// Gibt dem Ganzen einen Raum, bringt die Spitze auf `laut` und lässt das Ende ausklingen.
    fn mische(mut self, hall: f32, laut: f32) -> Vec<f32> {
        self.raum(hall);
        let n = self.links.len();
        let aus = (self.rate * 0.35) as usize;
        let spitze = self
            .links
            .iter()
            .chain(&self.rechts)
            .fold(1e-6f32, |a, w| a.max(w.abs()));
        let mut alles = self.links;
        alles.append(&mut self.rechts);
        for ohr in alles.chunks_mut(n) {
            for (i, w) in ohr.iter_mut().enumerate() {
                let blende = ((n - i) as f32 / aus as f32).min(1.0);
                *w *= laut / spitze * blende * blende;
            }
        }
        alles
    }

    /// Nachhall aus acht Verzögerungen, die sich gegenseitig speisen
    fn raum(&mut self, sekunden: f32) {
        const MS: [f32; 8] = [29.7, 34.1, 38.9, 43.3, 49.1, 55.7, 61.3, 68.9];
        let laengen = MS.map(|ms| (ms * self.rate / 1000.0) as usize | 1);
        let halten: Vec<f32> = laengen
            .iter()
            .map(|&l| 10f32.powf(-3.0 * l as f32 / self.rate / sekunden))
            .collect();
        let mut leitungen = laengen.map(|l| vec![0.0f32; l]);
        let mut daempfer = [0; 8].map(|_| Tiefpass::neu(3200.0, self.rate));
        let vorlauf = (self.rate * 0.017) as usize;
        let trocken: Vec<(f32, f32)> = self.links.iter().copied().zip(self.rechts.iter().copied()).collect();
        for i in 0..trocken.len() {
            let (l, r) = if i >= vorlauf { trocken[i - vorlauf] } else { (0.0, 0.0) };
            let mut aus = [0.0f32; 8];
            for (k, w) in aus.iter_mut().enumerate() {
                *w = daempfer[k].naechster(leitungen[k][i % laengen[k]]) * halten[k];
            }
            // Householder-Spiegelung: mischt alle Leitungen, ohne dass Kraft dazukommt.
            let summe = aus.iter().sum::<f32>() / 4.0;
            for k in 0..8 {
                leitungen[k][i % laengen[k]] = aus[k] - summe + if k % 2 == 0 { l } else { r };
            }
            self.links[i] += 0.2 * (aus[0] + aus[2] - aus[5] + aus[7]);
            self.rechts[i] += 0.2 * (aus[1] + aus[3] - aus[4] + aus[6]);
        }
    }
}

struct Tiefpass {
    anteil: f32,
    stand: f32,
}

impl Tiefpass {
    fn neu(hertz: f32, rate: f32) -> Self {
        Tiefpass {
            anteil: 1.0 - (-TAU * hertz / rate).exp(),
            stand: 0.0,
        }
    }

    fn naechster(&mut self, wert: f32) -> f32 {
        self.stand += self.anteil * (wert - self.stand);
        self.stand
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn klaenge_sind_sauber() {
        for name in ["auftritt", "signal", "schluss", "marsch", "gefecht"] {
            for saat in [0, 1, 25, 4_000_000_000] {
                let y = klang(name, 48_000.0, saat);
                let spitze = y.iter().fold(0f32, |a, w| a.max(w.abs()));
                assert!(y.iter().all(|w| w.is_finite()), "{name} {saat}");
                assert!((0.2..=0.6).contains(&spitze), "{name} {saat}: {spitze}");
                // Weder Knacken am Anfang noch ein abgeschnittenes Ende, für beide Ohren
                for ohr in y.chunks(y.len() / 2) {
                    assert!(ohr[0].abs() < 0.01 && ohr[ohr.len() - 1].abs() < 0.001, "{name} {saat}");
                }
            }
        }
        assert!(klang("gibt es nicht", 48_000.0, 0).is_empty());
    }

    #[test]
    fn saite_ist_gestimmt() {
        for hertz in [147.0, 440.0, 880.0] {
            let mut b = Buehne::neu(48_000.0, 1.0, 1);
            let y = b.einzelsaite(hertz);
            // Vergleicht die Schwingung mit sich selbst. Am besten passt sie nach zehn Umläufen.
            let stueck = &y[4_800..14_400];
            let passt = |weg: usize| stueck.iter().zip(&y[4_800 + weg..]).map(|(a, b)| a * b).sum::<f32>();
            let soll = 10.0 * 48_000.0 / hertz;
            let von = (soll * 0.96) as usize;
            let bester = (von..(soll * 1.04) as usize)
                .max_by(|&a, &b| passt(a).total_cmp(&passt(b)))
                .unwrap();
            let cent = 1200.0 * (soll / bester as f32).log2();
            assert!(cent.abs() < 6.0, "{hertz} Hz: {cent} Cent daneben");
        }
    }
}
