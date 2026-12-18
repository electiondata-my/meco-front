import { trackView } from "@lib/tracker";

export function trackQueryRun(): void {
  trackView("/query-run");
}
