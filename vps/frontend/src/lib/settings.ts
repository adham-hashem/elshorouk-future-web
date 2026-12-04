import "server-only";
import { unstable_cache } from "next/cache";
import { API_URL } from "./api";
import { DEFAULT_SETTINGS, type AllSettings } from "./defaults";

async function load(): Promise<AllSettings> {
  const out = structuredClone(DEFAULT_SETTINGS) as AllSettings;
  let rows: Record<string, any> = {};
  try {
    const r = await fetch(`${API_URL}/api/public/settings`, {
      headers: process.env.INTERNAL_API_KEY ? { "X-Internal-Key": process.env.INTERNAL_API_KEY } : {},
      cache: "no-store",
    });
    if (r.ok) rows = await r.json();
    else console.error("settings load failed:", r.status);
  } catch (e) {
    console.error("settings load failed:", e);
  }
  for (const [key, value] of Object.entries(rows ?? {})) {
    if (!(key in out)) continue;
    const def = (out as any)[key];
    if (key === "home" || key === "nav") (out as any)[key] = value;
    else (out as any)[key] = { ...def, ...value };
  }
  if (!out.site.logo_url) out.site.logo_url = DEFAULT_SETTINGS.site.logo_url; // never leave the site without a logo
  return out;
}

export const getSettings = unstable_cache(load, ["settings-v1"], { tags: ["settings"], revalidate: 3600 });
