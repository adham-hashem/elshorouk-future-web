import "server-only";
import { unstable_cache, revalidateTag } from "next/cache";
import { admin } from "./supabase/server";
import { DEFAULT_SETTINGS, type AllSettings } from "./defaults";

async function load(): Promise<AllSettings> {
  const out = structuredClone(DEFAULT_SETTINGS) as AllSettings;
  let data: unknown[] | null = null;
  try {
    const r = await admin().from("settings").select("key,value");
    if (r.error) console.error("settings load failed:", r.error.message);
    data = r.data;
  } catch (e) {
    console.error("settings load failed:", e);
  }
  for (const row of (data ?? []) as { key: keyof AllSettings; value: any }[]) {
    if (!(row.key in out)) continue;
    const def = out[row.key] as any;
    if (row.key === "home" || row.key === "nav") (out as any)[row.key] = row.value;
    else (out as any)[row.key] = { ...def, ...row.value };
  }
  if (!out.site.logo_url) out.site.logo_url = DEFAULT_SETTINGS.site.logo_url; // never leave the site without a logo
  return out;
}

export const getSettings = unstable_cache(load, ["settings-v1"], { tags: ["settings"], revalidate: 3600 });

export async function saveSetting<K extends keyof AllSettings>(key: K, value: AllSettings[K]) {
  const { error } = await admin()
    .from("settings")
    .upsert({ key, value, updated_at: new Date().toISOString() } as never);
  if (error) throw new Error(error.message);
  revalidateTag("settings");
}
