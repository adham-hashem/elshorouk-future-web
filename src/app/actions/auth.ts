"use server";
import { redirect } from "next/navigation";
import { admin, createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n-server";
import { getSession } from "@/lib/auth";
import { sendMail, siteUrl } from "@/lib/mail";

export async function login(fd: FormData) {
  const { t } = await getI18n();
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const next = String(fd.get("next") || "");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { ok: false as const, error: t("a.invalid") };
  const { data: profile } = await admin().from("profiles").select("role,active").eq("id", data.user.id).maybeSingle();
  if (!profile || !(profile as any).active) {
    await supabase.auth.signOut();
    return { ok: false as const, error: t("a.inactive") };
  }
  const role = (profile as any).role as string;
  const dest = role === "student" ? "/portal" : next.startsWith("/dashboard") ? next : "/dashboard";
  redirect(dest);
}

/** Generates a recovery token and sends it through our own Gmail SMTP. */
export async function sendResetLink(email: string) {
  const { data, error } = await admin().auth.admin.generateLink({ type: "recovery", email });
  if (error || !data?.properties?.hashed_token) return false;
  const url = `${siteUrl()}/auth/confirm?token_hash=${data.properties.hashed_token}&type=recovery&next=/reset-password`;
  return sendMail({
    to: email,
    subject: "استعادة كلمة المرور | Password reset",
    heading: "استعادة كلمة المرور",
    bodyHtml: `<p>اضغط على الزر لتعيين كلمة مرور جديدة. الرابط صالح لمدة ساعة.</p><p style="color:#6b7280;font-size:13px">Click the button to set a new password. The link is valid for one hour.</p>`,
    button: { label: "تعيين كلمة المرور / Reset password", url },
  });
}

export async function forgotPassword(fd: FormData) {
  const { t } = await getI18n();
  const email = String(fd.get("email") || "").trim().toLowerCase();
  if (email) await sendResetLink(email);
  return { ok: true as const, message: t("a.link_sent") };
}

export async function updatePassword(fd: FormData) {
  const { t } = await getI18n();
  const p1 = String(fd.get("password") || "");
  const p2 = String(fd.get("confirm") || "");
  if (p1.length < 8) return { ok: false as const, error: t("a.weak") };
  if (p1 !== p2) return { ok: false as const, error: t("a.mismatch") };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: p1 });
  if (error) return { ok: false as const, error: error.message };
  const s = await getSession();
  return { ok: true as const, message: t("a.password_updated"), data: s?.profile.role === "student" ? "/portal" : "/dashboard" };
}

/** One-time bootstrap: creates the first admin when none exists and the secret matches. */
export async function setupAdmin(fd: FormData) {
  const { t } = await getI18n();
  const secret = String(fd.get("secret") || "");
  if (!process.env.SETUP_SECRET || secret !== process.env.SETUP_SECRET) return { ok: false as const, error: t("c.not_allowed") };
  const db = admin();
  const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
  if ((count ?? 0) > 0) return { ok: false as const, error: t("setup.exists") };
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const full_name = String(fd.get("full_name") || "").trim();
  if (password.length < 8) return { ok: false as const, error: t("a.weak") };
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (error || !data.user) return { ok: false as const, error: error?.message ?? t("c.error") };
  const { error: e2 } = await db.from("profiles").insert({ id: data.user.id, full_name, email, role: "admin" } as never);
  if (e2) {
    await db.auth.admin.deleteUser(data.user.id); // roll back so the setup can simply be retried
    return { ok: false as const, error: e2.message };
  }
  return { ok: true as const, message: t("setup.done") };
}
