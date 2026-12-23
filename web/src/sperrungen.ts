import type { Punkt } from "./laden";

export type Sperrung = { titel: string; dauer: string; text: string };

/** Gemeldete Sperrungen und Umleitungen an einer Strecke, vom Geoportal des Bundes */
export async function sperrungenAn(linie: Punkt[], signal: AbortSignal): Promise<Sperrung[]> {
  // Eine Adresse darf nicht beliebig lang sein. 120 Punkte genügen, um jede Sperrung zu treffen.
  const schritt = Math.ceil(linie.length / 120);
  const pfad = linie.filter((_, i) => i % schritt === 0 || i === linie.length - 1);
  const [lon, lat] = [pfad.map((p) => p[0]), pfad.map((p) => p[1])];
  const frage = new URLSearchParams({
    geometryType: "esriGeometryPolyline",
    geometry: JSON.stringify({ paths: [pfad] }),
    sr: "4326",
    imageDisplay: "1000,1000,96",
    mapExtent: [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)].join(),
    tolerance: "3",
    layers: "all:ch.astra.wanderland-sperrungen_umleitungen",
    returnGeometry: "false",
    lang: "de",
  });
  const antwort = await fetch(`https://api3.geo.admin.ch/rest/services/api/MapServer/identify?${frage}`, { signal });
  if (!antwort.ok) throw new Error(`Sperrungen: HTTP ${antwort.status}`);
  const { results } = (await antwort.json()) as { results: { id: number; attributes: Record<string, string | null> }[] };
  const eindeutig = new Map(results.map((r) => [r.id, r.attributes]));
  return [...eindeutig.values()].map((a) => ({
    titel: [a.sperrungen_type_de, a.title_de].filter(Boolean).join(": "),
    dauer: a.duration_de ?? "",
    text: a.abstract_de ?? a.reason_de ?? "",
  }));
}
