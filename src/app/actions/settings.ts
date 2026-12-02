"use server";
import { revalidatePath } from "next/cache";
import { admin } from "@/lib/supabase/server";
import { assertPerm } from "@/lib/auth";
import { run, fail } from "@/lib/action";
import { saveSetting, getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/notify";
import { sendMail } from "@/lib/mail";
import { slugify, str, toNumber } from "@/lib/utils";
import { PERMISSIONS, type PermissionMatrix } from "@/lib/permissions";
import { DEFAULT_SETTINGS, type AllSettings } from "@/lib/defaults";

type Key = keyof AllSettings;

/** Save one settings group from a JSON payload (validated against defaults' shape). */
export async function saveSettings(key: Key, json: string) {
  return run(async () => {
    const s = await assertPerm(key === "permissions" ? "users.manage" : "settings.manage");
    // Editing what other roles may do is an admin-only power (prevents self-escalation).
    if (key === "permissions" && s.profile.role !== "admin") fail("c.not_allowed");
    let value: any;
    try {
      value = JSON.parse(json);
    } catch {
      fail("c.error");
    }
    if (key === "permissions") {
      const m: PermissionMatrix = { student_affairs: [], accountant: [] };
      for (const r of ["student_affairs", "accountant"] as const)
        m[r] = (Array.isArray(value?.[r]) ? value[r] : []).filter((p: string) => (PERMISSIONS as readonly string[]).includes(p));
      value = m;
    } else if (key === "home") {
      if (!Array.isArray(value?.sections)) fail("c.error");
    } else if (key === "nav") {
      if (!Array.isArray(value?.items)) fail("c.error");
    } else if (key === "translations") {
      const clean = (o: any) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => typeof v === "string" && v.trim() !== ""));
      value = { ar: clean(value?.ar), en: clean(value?.en) };
    } else {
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
    await saveSetting(key, value);
    revalidatePath("/", "layout");
    await logActivity(s, "settings.updated", { entity: "settings", entityId: key });
  });
}

export async function savePage(fd: FormData) {
  return run(async () => {
    await assertPerm("settings.manage");
    const id = str(fd.get("id"));
    const title_ar = String(fd.get("title_ar") || "").trim();
    if (!title_ar) fail("c.required");
    const row = {
      title_ar,
      title_en: String(fd.get("title_en") || ""),
      content_ar: String(fd.get("content_ar") || ""),
      content_en: String(fd.get("content_en") || ""),
      image_url: str(fd.get("image_url")),
      slug: slugify(String(fd.get("slug") || "") || String(fd.get("title_en") || "") || title_ar),
      published: fd.get("published") === "on",
      show_in_nav: fd.get("show_in_nav") === "on",
      sort_order: toNumber(fd.get("sort_order")),
      updated_at: new Date().toISOString(),
    };
    const db = admin();
    const { error } = id ? await db.from("pages").update(row as never).eq("id", id) : await db.from("pages").insert(row as never);
    if (error) throw new Error(error.code === "23505" ? "slug already used / الرابط مستخدم" : error.message);
    revalidatePath("/", "layout");
  });
}

export async function deletePage(id: string) {
  return run(async () => {
    await assertPerm("settings.manage");
    await admin().from("pages").delete().eq("id", id);
    revalidatePath("/", "layout");
  });
}

export async function sendTestEmail(to: string) {
  return run(async () => {
    await assertPerm("settings.manage");
    const s = await getSettings();
    const ok = await sendMail({ to, subject: `Test — ${s.site.name_en}`, heading: "بريد تجريبي / Test email", bodyHtml: "<p>SMTP يعمل بنجاح ✅ — SMTP works!</p>" });
    if (!ok) throw new Error("SMTP failed — check SMTP_USER / SMTP_PASS (Gmail App Password)");
  }, "set.test_sent");
}
