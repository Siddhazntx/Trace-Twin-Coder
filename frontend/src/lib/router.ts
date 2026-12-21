import { useEffect, useState } from "react";

export type AppRoute = "/" | "/tutorial" | "/about";

const NAVIGATE_EVENT = "ttc:navigate";

const ROUTE_TITLES: Record<AppRoute, string> = {
  "/": "Trace-Twin-Coder — Codebase Intelligence & Call-Graph Explorer",
  "/tutorial": "Tutorial — Trace-Twin-Coder",
  "/about": "About — Trace-Twin-Coder",
};

function isLegacyTutorialPath(pathname: string): boolean {
  const cleaned = pathname.replace(/\/+$/, "") || "/";
  return cleaned === "/how-it-works";
}

export function normalizeRoute(pathname: string): AppRoute {
  const cleaned = pathname.replace(/\/+$/, "") || "/";
  if (cleaned === "/tutorial" || cleaned === "/how-it-works") return "/tutorial";
  if (cleaned === "/about") return "/about";
  return "/";
}

function canonicalizeLegacyRoute(): void {
  if (typeof window === "undefined") return;
  if (isLegacyTutorialPath(window.location.pathname)) {
    const next = `/tutorial${window.location.search}${window.location.hash}`;
    window.history.replaceState({}, "", next);
  }
}

export function navigate(path: string, options?: { hash?: string }): void {
  if (typeof window === "undefined") return;
  const targetRoute = normalizeRoute(path);
  const hash = options?.hash
    ? options.hash.startsWith("#")
      ? options.hash
      : `#${options.hash}`
    : "";

  const nextUrl = `${targetRoute}${hash}`;
  const currentUrl = `${window.location.pathname}${window.location.hash}`;
  if (currentUrl !== nextUrl) {
    window.history.pushState({}, "", nextUrl);
  }
  window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT));

  if (hash) {
    window.requestAnimationFrame(() => {
      const targetEl = document.getElementById(hash.slice(1));
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth" });
      }
    });
  } else {
    window.scrollTo({ top: 0, behavior: "auto" });
    document.querySelector(".ttc-public-shell")?.scrollTo({ top: 0, behavior: "auto" });
  }
}

export function useRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window === "undefined") return "/";
    canonicalizeLegacyRoute();
    return normalizeRoute(window.location.pathname);
  });

  useEffect(() => {
    canonicalizeLegacyRoute();
    document.title = ROUTE_TITLES[route];
  }, [route]);

  useEffect(() => {
    const syncRoute = () => {
      canonicalizeLegacyRoute();
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener(NAVIGATE_EVENT, syncRoute);
    return () => {
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener(NAVIGATE_EVENT, syncRoute);
    };
  }, []);

  return route;
}
