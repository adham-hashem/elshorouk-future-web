"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiPost, SESSION_COOKIE } from "@/lib/api";
import { act } from "@/lib/action";
import { getI18n } from "@/lib/i18n-server";

async function setSession(token: string) {
  const secure = (process.env.NEXT_PUBLIC_SITE_URL || "").startsWith("https");
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function login(fd: FormData) {
  const { t } = await getI18n();
  const next = String(fd.get("next") || "");
  const r = await apiPost<{ token: string; role: string }>("/auth/login", fd);
  if (!r.ok) return { ok: false as const, error: t(r.error) };
  await setSession(r.data!.token);
  redirect(r.data!.role === "student" ? "/portal" : next.startsWith("/dashboard") ? next : "/dashboard");
}

export async function forgotPassword(fd: FormData) {
  return act("/auth/forgot", fd);
}

/** Change the password of the signed-in user, or set a new one with an emailed reset token. */
export async function updatePassword(fd: FormData) {
  const r = await act<{ token: string; dest: string }>("/auth/password", fd);
  if (!r.ok) return r;
  await setSession(r.data!.token);
  return { ok: true as const, message: r.message, data: r.data!.dest };
}

export async function setupAdmin(fd: FormData) {
  const r = await act<{ step: string }>("/auth/setup", fd);
  // step 1 only e-mails the code; the API's "admin created" message belongs to step 2
  if (r.ok && r.data?.step === "code") return { ok: true as const, message: (await getI18n()).t("setup.code_sent"), data: r.data };
  return r;
}
