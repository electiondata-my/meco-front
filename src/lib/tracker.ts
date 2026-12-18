import { postEvent } from "@lib/metrics";
import TIMEZONE_COUNTRIES from "@lib/timezone-countries.json";

// Same cookie name and lifetime as the Flock tracker this replaced, so visits carry over.
const SESSION_COOKIE = "session-id";
const SESSION_SECONDS = 30 * 60;

function renewSession(): string {
  const existing = document.cookie
    .split("; ")
    .find((pair) => pair.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const id = existing || crypto.randomUUID();
  document.cookie = `${SESSION_COOKIE}=${id}; Max-Age=${SESSION_SECONDS}; path=/; secure`;
  return id;
}

function isAutomated(): boolean {
  return navigator.webdriver || "Cypress" in window || "__nightmare" in window;
}

export function trackView(pathname = window.location.pathname): void {
  if (isAutomated()) return;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  postEvent({
    type: "view",
    session_id: renewSession(),
    pathname,
    href: window.location.href,
    referrer: document.referrer,
    locale: navigator.languages?.[0] || navigator.language || "en",
    location: (TIMEZONE_COUNTRIES as Record<string, string>)[timeZone],
  });
}

/** Track the first view, then every in-page navigation. */
export function startTracker(): void {
  const track = () => setTimeout(() => trackView(), 300);

  window.addEventListener("hashchange", track);
  window.addEventListener("popstate", track);
  const pushState = history.pushState;
  history.pushState = function (...args) {
    pushState.apply(this, args);
    track();
  };

  if ("prerendering" in document && document.prerendering) {
    document.addEventListener("prerenderingchange", track, { once: true });
  } else {
    track();
  }
}
