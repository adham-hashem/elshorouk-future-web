"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { act } from "@/lib/action";
import type { AllSettings } from "@/lib/defaults";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { toNumber } from "@/lib/utils";

type Key = keyof AllSettings;

/** Save one settings group (the shape is validated against the defaults, then stored by the API). */
export async function saveSettings(key: Key, json: string) {
  let value: any;
  try {
    value = JSON.parse(json);
  } catch {
    return act("settings-save", { key: "", json: "" });
  }
  if (key === "translations") {
    const clean = (o: any) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => typeof v === "string" && v.trim() !== ""));
    value = { ar: clean(value?.ar), en: clean(value?.en) };
  } else if (key !== "permissions" && key !== "home" && key !== "nav") {
    // keep only known keys with the default's type
    const def = DEFAULT_SETTINGS[key] as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, dv] of Object.entries(def)) {
      if (!(k in value)) continue;
      const v = value[k];
      out[k] = typeof dv === "boolean" ? !!v : typeof dv === "number" ? toNumber(v, dv as number) : String(v ?? "");
    }
    value = out;
  }
  const r = await act("settings-save", { key, json: JSON.stringify(value) });
  if (r.ok) {
    revalidateTag("settings");
    revalidatePath("/", "layout");
  }
  return r;
}

export async function savePage(fd: FormData) {
  const r = await act("page-save", fd);
  if (r.ok) {
    revalidateTag("pages");
    revalidatePath("/", "layout");
  }
  return r;
}

export async function deletePage(id: string) {
  const r = await act("page-delete", { id });
  if (r.ok) {
    revalidateTag("pages");
    revalidatePath("/", "layout");
  }
  return r;
}

export async function sendTestEmail(to: string) {
  return act("test-email", { to });
}
