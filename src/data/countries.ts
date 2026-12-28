import type { Rgb } from "../lib/ringpack";

export type CountryIdlePreset = {
  id: string;
  name: string;
  flag: string;
  layout: Rgb[];
};

function hex(value: string): Rgb {
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function fill(colour: Rgb, n = 12): Rgb[] {
  return Array.from({ length: n }, () => [...colour] as Rgb);
}

function bands(parts: [Rgb, number][]): Rgb[] {
  const layout: Rgb[] = [];
  for (const [colour, count] of parts) {
    for (let i = 0; i < count; i++) layout.push([...colour] as Rgb);
  }
  if (layout.length !== 12) throw new Error(`flag layout covers ${layout.length} LEDs`);
  return layout;
}

const WHITE = hex("FFFFFF");
const POLAND_RED = hex("DC143C");
const GIBRALTAR_RED = hex("DA000C");
const CASTLE_GOLD = hex("F5C518");
const UNION_BLUE = hex("012169");
const UNION_RED = hex("C8102E");
const SPAIN_RED = hex("AA151B");
const SPAIN_GOLD = hex("F1BF00");
const US_NAVY = hex("0A3161");
const US_RED = hex("B31942");
const IRELAND_GREEN = hex("169B62");
const IRELAND_ORANGE = hex("FF883E");
const ITALY_GREEN = hex("009246");
const ITALY_RED = hex("CE2B37");
const FRANCE_BLUE = hex("002395");
const FRANCE_RED = hex("ED2939");
const GERMANY_RED = hex("DD0000");
const GERMANY_GOLD = hex("FFCE00");
const GERMANY_CHARCOAL = hex("1A1208");
const JAPAN_RED = hex("BC002D");
const UKRAINE_BLUE = hex("0057B7");
const UKRAINE_YELLOW = hex("FFD700");
const BRAZIL_GREEN = hex("009C3B");
const BRAZIL_YELLOW = hex("FFDF00");
const BRAZIL_BLUE = hex("002776");

export const COUNTRY_IDLE_PRESETS: CountryIdlePreset[] = [
  { id: "poland", name: "Poland", flag: "🇵🇱", layout: bands([[WHITE, 6], [POLAND_RED, 6]]) },
  { id: "gibraltar", name: "Gibraltar", flag: "🇬🇮", layout: bands([[WHITE, 6], [GIBRALTAR_RED, 4], [CASTLE_GOLD, 2]]) },
  {
    id: "united-kingdom",
    name: "United Kingdom",
    flag: "🇬🇧",
    layout: [
      UNION_BLUE, WHITE, UNION_RED, WHITE, UNION_BLUE, WHITE, UNION_RED, WHITE, UNION_BLUE, WHITE, UNION_RED, WHITE,
    ],
  },
  { id: "spain", name: "Spain", flag: "🇪🇸", layout: bands([[SPAIN_RED, 3], [SPAIN_GOLD, 6], [SPAIN_RED, 3]]) },
  {
    id: "united-states",
    name: "United States",
    flag: "🇺🇸",
    layout: [US_NAVY, WHITE, US_NAVY, WHITE, US_RED, WHITE, US_RED, WHITE, US_RED, WHITE, US_RED, WHITE],
  },
  { id: "ireland", name: "Ireland", flag: "🇮🇪", layout: bands([[IRELAND_GREEN, 4], [WHITE, 4], [IRELAND_ORANGE, 4]]) },
  { id: "italy", name: "Italy", flag: "🇮🇹", layout: bands([[ITALY_GREEN, 4], [WHITE, 4], [ITALY_RED, 4]]) },
  { id: "france", name: "France", flag: "🇫🇷", layout: bands([[FRANCE_BLUE, 4], [WHITE, 4], [FRANCE_RED, 4]]) },
  { id: "germany", name: "Germany", flag: "🇩🇪", layout: bands([[GERMANY_CHARCOAL, 4], [GERMANY_RED, 4], [GERMANY_GOLD, 4]]) },
  {
    id: "japan",
    name: "Japan",
    flag: "🇯🇵",
    layout: (() => {
      const layout = fill(WHITE);
      layout[5] = [...JAPAN_RED];
      layout[6] = [...JAPAN_RED];
      return layout;
    })(),
  },
  { id: "ukraine", name: "Ukraine", flag: "🇺🇦", layout: bands([[UKRAINE_BLUE, 6], [UKRAINE_YELLOW, 6]]) },
  {
    id: "brazil",
    name: "Brazil",
    flag: "🇧🇷",
    layout: (() => {
      const layout = fill(BRAZIL_GREEN);
      layout[0] = [...BRAZIL_YELLOW];
      layout[1] = [...BRAZIL_YELLOW];
      layout[5] = [...BRAZIL_YELLOW];
      layout[6] = [...BRAZIL_YELLOW];
      layout[7] = [...BRAZIL_YELLOW];
      layout[11] = [...BRAZIL_YELLOW];
      layout[3] = [...BRAZIL_BLUE];
      return layout;
    })(),
  },
];

export function countryIdlePreset(id: string): CountryIdlePreset | undefined {
  return COUNTRY_IDLE_PRESETS.find((item) => item.id === id);
}

export function isCountryPack(id: string, tags: string[] = []): boolean {
  return tags.includes("countries") || Boolean(countryIdlePreset(id));
}
