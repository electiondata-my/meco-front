// Bundled at build time from src/i18n/{locale}/{namespace}.json.
const files = import.meta.glob<Record<string, any>>("./*/*.json", {
  eager: true,
  import: "default",
});

/**
 * Loads one or more i18n namespaces at build time (Astro frontmatter only).
 */
export async function getTranslations(
  locale: string,
  namespaces: string[],
): Promise<Record<string, Record<string, any>>> {
  return Object.fromEntries(namespaces.map(ns => [ns, files[`./${locale}/${ns}.json`] ?? {}]));
}

/**
 * Resolves a dot-separated key against a translations object.
 * Supports `{{var}}` interpolation.
 * Falls back to the key string itself when the key is missing.
 */
export function t(
  translations: Record<string, any>,
  key: string,
  vars?: Record<string, string>,
): string {
  const val = key.split('.').reduce((o: any, k) => o?.[k], translations) ?? key;
  return vars
    ? String(val).replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? _)
    : String(val);
}
