/** Minimal hash router: works from a static host and offline, no server rewrites needed. */
import { useEffect, useState } from "react";

export const ROUTES = {
  home: "/",
  welcome: "/selamat-datang",
  login: "/masuk",
  register: "/daftar",
  onboarding: "/mulai",
  exercise: "/latihan",
  progress: "/progres",
  settings: "/pengaturan",
  help: "/bantuan",
  emergency: "/darurat",
  befast: "/cek-befast",
  privacy: "/persetujuan",
  link: "/tautkan",
  games: "/permainan",
  face: "/wajah",
  speech: "/bicara",
  cognition: "/otak",
  mirror: "/cermin",
  observe: "/amati",
  review: "/tinjau/:id",
  adl: "/sehari-hari",
  aac: "/papan",
  weakhand: "/tangan-lemah",
  ftest: "/tes-fungsi",
  sensor: "/sensor",
  emg: "/otot",
  journal: "/jurnal",
  learn: "/belajar",
  ask: "/tanya",
  session: "/sesi/:id",
  patient: "/pasien/:id",
  gallery: "/galeri",
  demo: "/demo",
} as const;
export type RouteName = keyof typeof ROUTES;

export interface Route { name: RouteName | "notFound"; params: Record<string, string>; query: URLSearchParams; path: string }

export function parse(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [path = "/", qs = ""] = raw.split("?");
  const query = new URLSearchParams(qs);
  for (const [name, pattern] of Object.entries(ROUTES) as [RouteName, string][]) {
    const keys: string[] = [];
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k: string) => { keys.push(k); return "([^/]+)"; })}/?$`);
    const m = re.exec(path);
    if (m) return { name, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1]!)])), query, path };
  }
  return { name: "notFound", params: {}, query, path };
}

export function href(name: RouteName, params: Record<string, string> = {}, query?: Record<string, string>): string {
  const path = ROUTES[name].replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(params[k] ?? ""));
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  return `#${path}${qs}`;
}

export function navigate(name: RouteName, params?: Record<string, string>, query?: Record<string, string>): void {
  location.hash = href(name, params, query);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      // Move focus to the new page's heading for screen-reader and keyboard users.
      requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: false }));
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
