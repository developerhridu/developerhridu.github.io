import config from "@/content/config.json";

/**
 * How the hero shows clients, from `hero.listView` in content/config.json:
 *   true (or missing) — the moving logo band on every screen size
 *   false             — the orbit on large screens and the band only on small ones
 */
export function isListView(value: unknown): boolean {
  return value !== false;
}

const hero = (config as { hero?: { listView?: unknown } }).hero;

export const HERO_LIST_VIEW = isListView(hero?.listView);
