//! Schreibt alle Klänge als WAV: `cargo run --release -p maply-core --example hoerprobe -- <Ordner>`
use std::{env, fs, path::PathBuf};

fn main() -> std::io::Result<()> {
    let ordner = PathBuf::from(env::args().nth(1).expect("Aufruf: hoerprobe <Ordner>"));
    fs::create_dir_all(&ordner)?;
    for (name, saaten) in [
        ("auftritt", 0..5),
        ("signal", 0..1),
        ("schluss", 0..1),
        ("marsch", 0..1),
        ("gefecht", 1..4),
    ] {
        for saat in saaten {
            let werte = maply_core::klang::klang(name, 48_000.0, saat);
            let (links, rechts) = werte.split_at(werte.len() / 2);
            let ton: Vec<u8> = links
                .iter()
                .zip(rechts)
                .flat_map(|(l, r)| [l, r])
                .flat_map(|w| ((w * 32_767.0) as i16).to_le_bytes())
                .collect();
            let mut wav = Vec::new();
            for teil in [
                &b"RIFF"[..],
                &(36 + ton.len() as u32).to_le_bytes(),
                b"WAVEfmt ",
                &16u32.to_le_bytes(),
            ] {
                wav.extend_from_slice(teil);
            }
            for zahl in [1u16, 2] {
                wav.extend_from_slice(&zahl.to_le_bytes());
            }
            for zahl in [48_000u32, 192_000] {
                wav.extend_from_slice(&zahl.to_le_bytes());
            }
            for zahl in [4u16, 16] {
                wav.extend_from_slice(&zahl.to_le_bytes());
            }
            wav.extend_from_slice(b"data");
            wav.extend_from_slice(&(ton.len() as u32).to_le_bytes());
            wav.extend_from_slice(&ton);
            fs::write(ordner.join(format!("{name}-{saat}.wav")), wav)?;
        }
    }
    Ok(())
}
