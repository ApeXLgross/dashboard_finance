/**
 * Visual identity per category and per app section.
 * Category colors follow the entity (never the rank) and use the validated 8-slot
 * categorical palette; Other/Uncategorized fold into a neutral gray.
 */

export interface Meta {
  icon: string;
  /** chart color (light / dark) */
  color: [string, string];
  /** app-icon gradient */
  gradient: [string, string];
}

export const CATEGORY_META: Record<string, Meta> = {
  Housing: { icon: "house", color: ["#257de0", "#338ced"], gradient: ["#5aa8ff", "#1f6fd6"] },
  Groceries: { icon: "cart", color: ["#00b894", "#00a888"], gradient: ["#4be3b8", "#00a37f"] },
  Dining: { icon: "fork", color: ["#f47230", "#e76624"], gradient: ["#ffa36b", "#ef6a2a"] },
  Bills: { icon: "bolt", color: ["#f2a600", "#d28e05"], gradient: ["#ffd25e", "#f0a000"] },
  Shopping: { icon: "bag", color: ["#ee7fac", "#e24d8b"], gradient: ["#ff9cc4", "#e2558f"] },
  // Not green: green means income, so a health expense must not look like money coming in.
  Health: { icon: "heart", color: ["#0b8fb3", "#2bb3d6"], gradient: ["#5fd0ee", "#0a86a8"] },
  Transport: { icon: "bus", color: ["#6a4ce2", "#9887ef"], gradient: ["#9c86ff", "#5b3fd8"] },
  Entertainment: { icon: "play", color: ["#ec4647", "#eb6263"], gradient: ["#ff7f80", "#e03c3d"] },
  Income: { icon: "wallet", color: ["#00a37a", "#1fc495"], gradient: ["#4fe0b0", "#0d9a6f"] },
  Transfer: { icon: "transfer", color: ["#8a94a6", "#a3acbd"], gradient: ["#b5bfd1", "#7a8599"] },
  Other: { icon: "dots", color: ["#8a94a6", "#a3acbd"], gradient: ["#bcc4d3", "#848ea2"] },
  Uncategorized: { icon: "question", color: ["#a7afbd", "#7f8899"], gradient: ["#cfd5e0", "#99a3b5"] },
};

export const metaFor = (category?: string | null): Meta => CATEGORY_META[category || "Uncategorized"] || CATEGORY_META.Other;

/** Resolves the chart color for the active theme. */
export const colorFor = (category: string | undefined, dark: boolean) => metaFor(category).color[dark ? 1 : 0];

export const PAGES = [
  { id: "home", label: "Home", icon: "home", gradient: ["#7c8cff", "#4b3fe0"] },
  { id: "activity", label: "Activity", icon: "list", gradient: ["#5ad8ff", "#1f8be0"] },
  { id: "analyze", label: "Insights", icon: "chart", gradient: ["#ffb35c", "#f06d2d"] },
  { id: "save", label: "Save", icon: "piggy", gradient: ["#ffd76a", "#f0a020"] },
  { id: "more", label: "More", icon: "dots", gradient: ["#a9b4c8", "#5d6880"] },
  { id: "plan", label: "Budgets", icon: "target", gradient: ["#5fe3a1", "#11a368"] },
  { id: "ask", label: "Ask", icon: "sparkle", gradient: ["#ff8ed1", "#a14ef0"] },
  { id: "data", label: "Settings", icon: "sliders", gradient: ["#a9b4c8", "#5d6880"] },
] as const;

export type PageId = (typeof PAGES)[number]["id"];

/** The five tabs of the bottom tab bar; the other pages open from "More". */
export const TABS: PageId[] = ["home", "activity", "analyze", "save", "more"];

/** The tab that is highlighted for a page (pages reached from More highlight More). */
export const tabOf = (page: PageId): PageId => (TABS.includes(page) ? page : "more");
