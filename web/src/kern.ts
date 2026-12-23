import init from "./core/core";

/** Der Rust-Rechenkern. Einmal laden, alle warten auf dasselbe. */
export const kern = init();
kern.catch((e) => console.error("Rechenkern", e));
