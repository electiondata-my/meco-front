export const METRICS_URL =
  import.meta.env.PUBLIC_METRICS_URL || "https://metrics.electiondata.my";

type MetricsEvent =
  | {
      type: "view";
      session_id: string;
      pathname: string;
      href: string;
      referrer: string;
      locale: string;
      location?: string;
    }
  | { type: "catalogue_view"; id: string }
  | { type: "catalogue_download"; id: string; format: string };

/**
 * Fire and forget. The Worker only stores events sent from the production origin.
 * No Content-Type header on purpose: a plain-text body avoids a CORS preflight per event.
 */
export function postEvent(event: MetricsEvent): void {
  fetch(`${METRICS_URL}/e`, {
    method: "POST",
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {});
}

async function getJson(path: string) {
  const res = await fetch(`${METRICS_URL}${path}`);
  if (!res.ok) throw new Error(`Metrics request failed: ${res.status}`);
  return res.json();
}

/** Total views for a section such as "/seats", or for the whole site. */
export async function fetchViews(section: string): Promise<number | null> {
  const data = await getJson("/views");
  return (section === "sitewide" ? data.sitewide : data.sections[section]) ?? null;
}

export async function fetchCatalogueStats(
  id: string,
): Promise<{ views: number; downloads: number }> {
  const data: { views: number; downloads: Record<string, number> } = await getJson(
    `/catalogue?id=${encodeURIComponent(id)}`,
  );
  return {
    views: data.views,
    downloads: Object.values(data.downloads).reduce((sum, n) => sum + n, 0),
  };
}
