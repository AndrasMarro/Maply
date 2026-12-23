import init, { distances } from "./core/core";

/** Der Rust-Rechenkern. Einmal laden, alle warten auf dasselbe. */
export const kern = init();
kern.catch((e) => console.error("Rechenkern", e));

type Punkt = { lon: number; lat: number };

/** In Metern. Erst aufrufen, wenn der Kern geladen ist. */
export const luftlinie = (a: Punkt, b: Punkt) => distances(Float64Array.of(b.lon, b.lat), a.lon, a.lat)[0];
