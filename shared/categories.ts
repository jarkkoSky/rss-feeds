/** One set of categories for every site; each reader maps its own to these. */
export const CATEGORIES = [
  { id: "electric", name: "Electric guitars" },
  { id: "acoustic", name: "Acoustic guitars" },
  { id: "bass", name: "Basses" },
  { id: "amps", name: "Amps and cabinets" },
  { id: "effects", name: "Effects and pedals" },
  { id: "parts", name: "Guitar parts and pickups" },
  { id: "drums", name: "Drums and percussion" },
  { id: "keys", name: "Keyboards and synths" },
  { id: "instruments", name: "Other instruments" },
  { id: "studio", name: "Studio, PA and mics" },
  { id: "accessories", name: "Accessories" },
  { id: "other", name: "Everything else" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
