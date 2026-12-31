// What a customer can pick for the MOTH keyring. Edit this file to change the range.

export interface Flavour {
  id: string;
  name: string;
  /** Printed under "MOTH:". One entry per line, in the white filament. */
  titleLines: string[];
  /** Printed below the title, in the silver filament. */
  detailLines: string[];
  /** The stripe, and the fourth filament. */
  accent: string;
}

export interface Charm {
  id: string;
  name: string;
}

// Wording copied from the printed cans in MOTH's own range photo (mothdrinks.com, December 2026).
// Margarita's stripe is the approved prototype's; the others are sampled from that photo, so
// match them to MOTH's brand colours (and to real filament) before production.
export const FLAVOURS: Flavour[] = [
  { id: "margarita", name: "Margarita", titleLines: ["MARGARITA"], detailLines: ["TEQUILA", "TRIPLE SEC", "LIME", "14.9% VOL."], accent: "#d4fa29" },
  { id: "negroni", name: "Negroni", titleLines: ["NEGRONI"], detailLines: ["GIN", "VERMOUTH", "AMARO", "14.9% VOL."], accent: "#ea4a32" },
  { id: "espresso-martini", name: "Espresso Martini", titleLines: ["ESPRESSO", "MARTINI"], detailLines: ["VODKA", "COLD BREW", "COFFEE LIQUEUR", "14.9% VOL."], accent: "#fdbe5c" },
  { id: "passionfruit-martini", name: "Passionfruit Martini", titleLines: ["PASSIONFRUIT", "MARTINI"], detailLines: ["VODKA", "VANILLA", "PASSIONFRUIT", "LIQUEUR", "14.9% VOL."], accent: "#b5197e" },
  { id: "mojito", name: "Mojito", titleLines: ["MOJITO"], detailLines: ["RUM", "MINT", "LIME", "SODA", "10% VOL."], accent: "#35a164" },
];

export const CHARMS: Charm[] = [
  { id: "palm", name: "Palm tree" },
  { id: "lime", name: "Lime wheel" },
  { id: "cherries", name: "Cherries" },
  { id: "olive", name: "Olive" },
  { id: "coffee", name: "Coffee bean" },
  { id: "cactus", name: "Cactus" },
  { id: "pineapple", name: "Pineapple" },
  { id: "chilli", name: "Chilli" },
  { id: "disco", name: "Disco ball" },
  { id: "moth", name: "Moth" },
];

export const FLAVOUR_BY_ID = new Map(FLAVOURS.map((f) => [f.id, f]));
export const CHARM_BY_ID = new Map(CHARMS.map((c) => [c.id, c]));

export const KEYRING_COLOURS = { black: "#141416", white: "#f7f7f1", silver: "#a4a7ac" } as const;
