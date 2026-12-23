import { createClient } from "@supabase/supabase-js";

/** Eigene Datei, damit nur lädt, wer ein Konto nutzt. */
export const erstelle = (adresse: string, schluessel: string, speicherort: string) =>
  createClient(adresse, schluessel, {
    auth: { flowType: "pkce", storageKey: speicherort },
    // Der Abgleich versucht es selbst wieder. Sonst erführe man erst nach sieben Sekunden, dass der Empfang fehlt.
    db: { retry: false },
  });
