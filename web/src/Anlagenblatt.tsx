import { useEffect, useState } from "react";
import { ladeDatei } from "./laden";
import type { Ort } from "./orte";

/** Gegenstück zu `Anlage` in `crates/data/src/anlagen.rs`, leere Felder fehlen */
type Blatt = {
  typ: string;
  name?: string;
  gemeinde?: string;
  auch?: string;
  spaeter?: string;
  text?: string;
  material?: string;
  erbauer?: string;
  wert?: "ganz" | "teils" | "dokumentiert";
  bedeutung?: "national" | "regional" | "lokal";
  warum?: string;
  stand?: "verkauft" | "zurückgebaut";
  jahr?: string;
  geschichte?: [wann: string, was: string][];
  besonderes?: string;
  inschrift?: string;
};
type Datei = { pdf: string; anlagen: Record<string, Blatt> };

const WERT = {
  ganz: "Soll ganz erhalten bleiben",
  teils: "Soll teilweise erhalten bleiben",
  dokumentiert: "Wird nur dokumentiert",
};

/** Die Blätter sind für Fachleute geschrieben. Erklärt wird nur, was im Text vorkommt. */
const KUERZEL: [string, string][] = [
  ["AGF", "Abteilung für Genie und Festungen"],
  ["A\\.? ?K", "Armeekorps"],
  ["BAGF", "Bundesamt für Genie und Festungen"],
  ["BB", "Baubüro"],
  ["BBB", "Büro für Befestigungsbauten"],
  ["Beob", "Beobachter"],
  ["Br", "Brigade"],
  ["Bttr", "Batterie"],
  ["CGF", "Festungswachtkorps"],
  ["Div", "Division"],
  ["Flab", "Fliegerabwehr"],
  ["FWK", "Festungswachtkorps"],
  ["GPH", "Panzerhindernis im Gelände"],
  ["Ik", "Infanteriekanone"],
  ["KP", "Kommandoposten"],
  ["Lmg", "leichtes Maschinengewehr"],
  ["Mg", "Maschinengewehr"],
  ["Mw", "Minenwerfer"],
  ["Pak", "Panzerabwehrkanone"],
  ["Pz Bar", "Panzerbarrikade"],
  ["PWS", "ständige Waffenstellung"],
  ["Tb", "Tankbüchse"],
  ["UFGF", "Bundesamt für Genie und Festungen"],
];

/** So viele Einträge der Baugeschichte stehen offen da. */
const OFFEN = 6;

const Geschichte = ({ eintraege }: { eintraege: [string, string][] }) => (
  <ol className="baugeschichte">
    {eintraege.map(([wann, was], i) => (
      <li key={i}>
        {wann && <strong>{wann}</strong>}
        <span>{was}</span>
      </li>
    ))}
  </ol>
);

/** Beschreibung und Baugeschichte einer Verteidigungsanlage aus dem Inventar von armasuisse */
export function Anlagenblatt({ ort }: { ort: Ort }) {
  const [datei, setDatei] = useState<Datei | "fehler">();
  const lade = () => {
    setDatei(undefined);
    ladeDatei<Datei>("ch", `anlagen/${ort.anlage!.slice(0, 2).toUpperCase()}`).then(setDatei, (e) => {
      console.error("Inventar", e);
      setDatei("fehler");
    });
  };
  useEffect(lade, [ort.anlage]);

  if (!datei) return <p role="status" className="leise">Baugeschichte wird geladen …</p>;
  if (datei === "fehler") {
    return (
      <p role="alert">
        Die Baugeschichte lässt sich gerade nicht laden.{" "}
        <button type="button" className="textknopf" onClick={lade}>
          Noch einmal versuchen
        </button>
      </p>
    );
  }
  const b = datei.anlagen[ort.anlage!];
  if (!b) return null;
  const { geschichte = [] } = b;
  const angaben = [
    ["Gemeinde", b.gemeinde],
    ["Auch genannt", b.auch],
    ["Später", b.spaeter],
    ["Gebaut aus", b.material],
    ["Gebaut von", b.erbauer],
    ["Sperrstelle", b.bedeutung && `von ${b.bedeutung}er Bedeutung`],
    ["Laut Inventar", [b.wert && WERT[b.wert], b.stand && [b.jahr, b.stand].filter(Boolean).join(" ")].filter(Boolean).join(", ")],
  ].filter(([, wert]) => wert);
  const alles = [b.text, b.warum, b.besonderes, b.erbauer, ...geschichte.map(([, was]) => was)].join(" ");
  const kuerzel = KUERZEL.filter(([k]) => new RegExp(`(?<![\\p{L}\\d])${k}(?![\\p{L}\\d])`, "u").test(alles));

  return (
    <section className="anlagenblatt" aria-label="Aus dem Inventar der Verteidigungsanlagen">
      {b.text && <p>{b.text}</p>}
      <dl>
        {angaben.map(([was, wert]) => (
          <div key={was}>
            <dt>{was}</dt>
            <dd>{wert}</dd>
          </div>
        ))}
      </dl>
      {geschichte.length > 0 && (
        <>
          <h3>Baugeschichte</h3>
          <Geschichte eintraege={geschichte.slice(0, OFFEN)} />
          {geschichte.length > OFFEN && (
            <details>
              <summary>
                {geschichte.length - OFFEN === 1 ? "Ein weiterer Eintrag" : `${geschichte.length - OFFEN} weitere Einträge`}
              </summary>
              <Geschichte eintraege={geschichte.slice(OFFEN)} />
            </details>
          )}
        </>
      )}
      {b.besonderes && (
        <>
          <h3>Besonderes</h3>
          <p>{b.besonderes}</p>
        </>
      )}
      {b.inschrift && (
        <>
          <h3>Inschriften und Schmuck</h3>
          <p>{b.inschrift}</p>
        </>
      )}
      {b.warum && (
        <>
          <h3>Urteil der Fachleute</h3>
          <p>{b.warum}</p>
        </>
      )}
      {kuerzel.length > 0 && (
        <details>
          <summary>Abkürzungen</summary>
          <dl>
            {kuerzel.map(([k, heisst]) => (
              <div key={k}>
                <dt>{k.replace("\\.? ?", "")}</dt>
                <dd>{heisst}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="leise">
        Text:{" "}
        <a href={datei.pdf} target="_blank" rel="noopener">
          armasuisse, Inventar der Kampf- und Führungsbauten
        </a>{" "}
        (PDF, ganzer Kanton), Stand Mai 2023, Blatt {ort.anlage!.slice(2, 3).toUpperCase()} {ort.anlage!.slice(3)}
      </p>
    </section>
  );
}
