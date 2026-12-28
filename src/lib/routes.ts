export type Route = "home" | "sounds" | "rings" | "builder" | "guide" | "contribute";

export const NAV: { id: Route; path: string; label: string }[] = [
  { id: "home", path: "/", label: "Home" },
  { id: "sounds", path: "/sounds", label: "Sound Packs" },
  { id: "rings", path: "/rings", label: "Light Rings" },
  { id: "builder", path: "/builder", label: "Builder" },
  { id: "guide", path: "/guide", label: "Setup Guide" },
];

const PATH_TO_ROUTE: Record<string, Route> = {
  "/": "home",
  "/sounds": "sounds",
  "/rings": "rings",
  "/builder": "builder",
  "/guide": "guide",
  "/contribute": "contribute",
};

const LEGACY_HASH: Record<string, string> = {
  library: "/sounds",
  rings: "/rings",
  builder: "/builder",
  inspect: "/builder",
  "ring-inspect": "/builder",
  setup: "/guide",
  contribute: "/contribute",
};

export function normalizePath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function routeFromLocation(loc: Location = window.location): Route {
  return PATH_TO_ROUTE[normalizePath(loc.pathname)] ?? "home";
}

export function pathFor(route: Route): string {
  return NAV.find((item) => item.id === route)?.path ?? (route === "contribute" ? "/contribute" : "/");
}

/** Turn old hash URLs such as /#library into the matching path. */
export function consumeLegacyHash(loc: Location = window.location): string | null {
  const raw = loc.hash.replace(/^#\/?/, "");
  if (!raw) return null;
  if (LEGACY_HASH[raw]) return LEGACY_HASH[raw];
  if (raw.startsWith("setup-")) return `/guide#${raw}`;
  return null;
}

export function navigate(path: string, replace = false) {
  const next = path.startsWith("/") ? path : `/${path}`;
  if (`${window.location.pathname}${window.location.hash}` === next) return;
  if (replace) window.history.replaceState(null, "", next);
  else window.history.pushState(null, "", next);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
