"use server";
import { admin } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n-server";
import { notifyPerm, titles } from "@/lib/notify";
import { normalizeNid } from "@/lib/nid";

export async function submitApplication(fd: FormData) {
  const { t, settings } = await getI18n();
  if (!settings.site.allow_applications) return { ok: false as const, error: t("ap.closed") };
  if (String(fd.get("website") || "")) return { ok: true as const, message: t("ap.sent") }; // honeypot
  const full_name = String(fd.get("full_name") || "").trim().slice(0, 150);
  const phone = String(fd.get("phone") || "").trim().slice(0, 30);
  if (full_name.length < 3 || phone.length < 8) return { ok: false as const, error: t("c.required") };
  const program_id = String(fd.get("program_id") || "") || null;
  const row = {
    full_name,
    phone,
    email: String(fd.get("email") || "").trim().slice(0, 150) || null,
    national_id: normalizeNid(String(fd.get("national_id") || "")) || null,
    program_id,
    message: String(fd.get("message") || "").trim().slice(0, 2000) || null,
  };
  const { error } = await admin().from("applications").insert(row as never);
  if (error) return { ok: false as const, error: t("c.error") };
  await notifyPerm("applications.manage", {
    ...titles("n.new_application"),
    body_ar: `${full_name} — ${phone}`,
    body_en: `${full_name} — ${phone}`,
    link: "/dashboard/applications",
  });
  return { ok: true as const, message: t("ap.sent") };
}
