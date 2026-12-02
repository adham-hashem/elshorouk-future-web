"use server";
import { randomBytes } from "crypto";
import { revalidateTag } from "next/cache";
import { admin } from "@/lib/supabase/server";
import { assertPerm } from "@/lib/auth";
import { run, fail } from "@/lib/action";
import { logActivity } from "@/lib/notify";
import { slugify, str, toNumber } from "@/lib/utils";
import { intakeName } from "@/lib/ordinals";
import { sendMail, siteUrl, escapeHtml } from "@/lib/mail";
import { sendResetLink } from "./auth";
import { getSettings } from "@/lib/settings";
import type { Role } from "@/lib/permissions";

// ------------------------------------------------------------------ programs
export async function saveProgram(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("programs.manage");
    const id = str(fd.get("id"));
    const name_ar = String(fd.get("name_ar") || "").trim();
    if (!name_ar) fail("c.required");
    const row = {
      name_ar,
      name_en: String(fd.get("name_en") || "").trim(),
      short_ar: String(fd.get("short_ar") || ""),
      short_en: String(fd.get("short_en") || ""),
      description_ar: String(fd.get("description_ar") || ""),
      description_en: String(fd.get("description_en") || ""),
      duration_ar: String(fd.get("duration_ar") || ""),
      duration_en: String(fd.get("duration_en") || ""),
      icon: String(fd.get("icon") || "GraduationCap"),
      image_url: str(fd.get("image_url")),
      slug: slugify(String(fd.get("slug") || "") || String(fd.get("name_en") || "") || name_ar),
      active: fd.get("active") === "on",
      show_on_site: fd.get("show_on_site") === "on",
      sort_order: toNumber(fd.get("sort_order")),
    };
    const db = admin();
    const { error } = id ? await db.from("programs").update(row as never).eq("id", id) : await db.from("programs").insert(row as never);
    if (error) throw new Error(error.code === "23505" ? "slug already used / الرابط مستخدم" : error.message);
    revalidateTag("programs");
    await logActivity(s, id ? "program.updated" : "program.created", { entity: "program", entityId: id ?? undefined, details: { name_ar } });
  });
}

export async function deleteProgram(id: string) {
  return run(async () => {
    const s = await assertPerm("programs.manage");
    const { count } = await admin().from("enrollments").select("id", { count: "exact", head: true }).eq("program_id", id);
    if (count) fail("p.has_students");
    await admin().from("programs").delete().eq("id", id);
    revalidateTag("programs");
    await logActivity(s, "program.deleted", { entity: "program", entityId: id });
  });
}

export async function savePrice(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("programs.manage");
    const program_id = String(fd.get("program_id"));
    const intake_id = String(fd.get("intake_id"));
    const price = Math.max(0, toNumber(fd.get("price")));
    const installments = JSON.parse(String(fd.get("installments") || "[]"));
    const { error } = await admin()
      .from("program_prices")
      .upsert({ program_id, intake_id, price, installments } as never, { onConflict: "program_id,intake_id" });
    if (error) throw error;
    await logActivity(s, "price.saved", { entity: "program", entityId: program_id, details: { intake_id, price } });
  }, "p.price_saved");
}

export async function deletePrice(program_id: string, intake_id: string) {
  return run(async () => {
    await assertPerm("programs.manage");
    await admin().from("program_prices").delete().eq("program_id", program_id).eq("intake_id", intake_id);
  });
}

// ------------------------------------------------------------------ academic years & intakes
export async function saveYear(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("years.manage");
    const db = admin();
    const id = str(fd.get("id"));
    const row = { name: String(fd.get("name") || "").trim(), start_date: str(fd.get("start_date")), end_date: str(fd.get("end_date")), is_current: fd.get("is_current") === "on" };
    if (!row.name) fail("c.required");
    if (row.is_current) await db.from("academic_years").update({ is_current: false } as never).neq("id", id ?? "00000000-0000-0000-0000-000000000000");
    if (id) {
      const { error } = await db.from("academic_years").update(row as never).eq("id", id);
      if (error) throw error;
    } else {
      const { data, error } = await db.from("academic_years").insert(row as never).select("id").single();
      if (error) throw error;
      const n = Math.min(12, Math.max(0, toNumber(fd.get("intakes_count"), 3)));
      const fee = Math.max(0, toNumber(fd.get("profile_fee")));
      if (n > 0)
        await db.from("intakes").insert(
          Array.from({ length: n }, (_, i) => ({ academic_year_id: (data as any).id, seq: i + 1, ...intakeName(i + 1), profile_fee: fee })) as never,
        );
    }
    await logActivity(s, id ? "year.updated" : "year.created", { entity: "year", details: { name: row.name } });
  });
}

export async function deleteYear(id: string) {
  return run(async () => {
    const s = await assertPerm("years.manage");
    const db = admin();
    const { data: ints } = await db.from("intakes").select("id").eq("academic_year_id", id);
    const ids = ((ints ?? []) as any[]).map((i) => i.id);
    if (ids.length) {
      const [{ count: a }, { count: b }] = await Promise.all([
        db.from("enrollments").select("id", { count: "exact", head: true }).in("intake_id", ids),
        db.from("students").select("id", { count: "exact", head: true }).in("intake_id", ids),
      ]);
      if (a || b) fail("y.has_students");
    }
    await db.from("academic_years").delete().eq("id", id);
    await logActivity(s, "year.deleted", { entity: "year", entityId: id });
  });
}

export async function saveIntake(fd: FormData) {
  return run(async () => {
    await assertPerm("years.manage");
    const db = admin();
    const id = str(fd.get("id"));
    const row: Record<string, unknown> = {
      name_ar: String(fd.get("name_ar") || "").trim(),
      name_en: String(fd.get("name_en") || "").trim(),
      start_date: str(fd.get("start_date")),
      end_date: str(fd.get("end_date")),
      profile_fee: Math.max(0, toNumber(fd.get("profile_fee"))),
      is_open: fd.get("is_open") === "on",
    };
    if (!row.name_ar) fail("c.required");
    if (id) {
      const { error } = await db.from("intakes").update(row as never).eq("id", id);
      if (error) throw error;
    } else {
      const year = String(fd.get("academic_year_id"));
      const { data: last } = await db.from("intakes").select("seq").eq("academic_year_id", year).order("seq", { ascending: false }).limit(1).maybeSingle();
      const { error } = await db.from("intakes").insert({ ...row, academic_year_id: year, seq: Number((last as any)?.seq ?? 0) + 1 } as never);
      if (error) throw error;
    }
  });
}

export async function deleteIntake(id: string) {
  return run(async () => {
    await assertPerm("years.manage");
    const db = admin();
    const [{ count: a }, { count: b }] = await Promise.all([
      db.from("enrollments").select("id", { count: "exact", head: true }).eq("intake_id", id),
      db.from("students").select("id", { count: "exact", head: true }).eq("intake_id", id),
    ]);
    if (a || b) fail("y.has_students");
    await db.from("intakes").delete().eq("id", id);
  });
}

// ------------------------------------------------------------------ custom student fields
export async function saveField(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("fields.manage");
    const db = admin();
    const id = str(fd.get("id"));
    const label_ar = String(fd.get("label_ar") || "").trim();
    if (!label_ar) fail("c.required");
    const row: Record<string, unknown> = {
      label_ar,
      label_en: String(fd.get("label_en") || "").trim(),
      type: String(fd.get("type") || "text"),
      options: String(fd.get("options") || "").split("\n").map((x) => x.trim()).filter(Boolean),
      required: fd.get("required") === "on",
      active: fd.get("active") === "on",
      show_in_list: fd.get("show_in_list") === "on",
      sort_order: toNumber(fd.get("sort_order")),
    };
    if (id) {
      const { error } = await db.from("custom_fields").update(row as never).eq("id", id);
      if (error) throw error;
    } else {
      const raw = String(fd.get("key") || "") || String(fd.get("label_en") || "") || `field_${Date.now()}`;
      const key = raw.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || `field_${Date.now()}`;
      const { error } = await db.from("custom_fields").insert({ ...row, key } as never);
      if (error) {
        if (error.code === "23505") fail("fl.key_exists");
        throw error;
      }
    }
    await logActivity(s, id ? "field.updated" : "field.created", { entity: "field", details: { label_ar } });
  });
}

export async function deleteField(id: string) {
  return run(async () => {
    const s = await assertPerm("fields.manage");
    await admin().from("custom_fields").delete().eq("id", id);
    await logActivity(s, "field.deleted", { entity: "field", entityId: id });
  });
}

// ------------------------------------------------------------------ custom roles (admin only)
import { PERMISSIONS } from "@/lib/permissions";

export async function saveRole(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    if (s.profile.role !== "admin") fail("c.not_allowed");
    const id = str(fd.get("id"));
    const name_ar = String(fd.get("name_ar") || "").trim();
    if (!name_ar) fail("c.required");
    const perms = fd.getAll("permissions").map(String).filter((p) => (PERMISSIONS as readonly string[]).includes(p));
    const row = { name_ar, name_en: str(fd.get("name_en")), permissions: perms };
    const db = admin();
    const { error } = id ? await db.from("custom_roles").update(row as never).eq("id", id) : await db.from("custom_roles").insert(row as never);
    if (error) throw error;
    await logActivity(s, id ? "role.updated" : "role.created", { entity: "role", entityId: id ?? undefined, details: { name_ar, permissions: perms } });
  });
}

export async function deleteRole(id: string) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    if (s.profile.role !== "admin") fail("c.not_allowed");
    const db = admin();
    const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("role_id", id);
    if (count) fail("u.role_in_use");
    const { error } = await db.from("custom_roles").delete().eq("id", id);
    if (error) throw error;
    await logActivity(s, "role.deleted", { entity: "role", entityId: id });
  });
}

/**
 * Parse the role field: "admin" | "student_affairs" | "accountant" | "custom:<uuid>".
 * Non-admins may only grant a custom role whose permissions they already hold (no escalation).
 */
async function parseRole(raw: string | null, actor: { profile: { role: string }; perms: Set<string> }) {
  if (!raw) return null;
  if (["admin", "student_affairs", "accountant"].includes(raw)) return { role: raw as Role, role_id: null as string | null };
  if (raw.startsWith("custom:")) {
    const rid = raw.slice(7);
    const { data } = await admin().from("custom_roles").select("permissions").eq("id", rid).maybeSingle();
    if (!data) fail("c.error");
    if (actor.profile.role !== "admin" && !((data as any).permissions as string[]).every((p) => actor.perms.has(p))) fail("c.not_allowed");
    return { role: "custom" as Role, role_id: rid };
  }
  fail("c.required");
}

// ------------------------------------------------------------------ users
export async function createUser(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    const db = admin();
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const full_name = String(fd.get("full_name") || "").trim();
    const parsed = await parseRole(str(fd.get("role")), s);
    if (!parsed || !email || !full_name) fail("c.required");
    const role = parsed.role;
    if (role === "admin" && s.profile.role !== "admin") fail("c.not_allowed"); // only admins can mint admins
    let password = String(fd.get("password") || "");
    const generated = !password;
    if (generated) password = randomBytes(6).toString("base64url") + "7b";
    if (password.length < 8) fail("a.weak");
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
    if (error) {
      if (/already/i.test(error.message)) fail("u.email_exists");
      throw error;
    }
    const { error: e2 } = await db.from("profiles").insert({ id: data.user!.id, full_name, email, phone: str(fd.get("phone")), role, role_id: parsed.role_id } as never);
    if (e2) throw e2;
    const settings = await getSettings();
    await sendMail({
      to: email,
      subject: `حسابك على نظام ${settings.site.name_ar}`,
      heading: `مرحبًا ${full_name}`,
      bodyHtml: `<p>تم إنشاء حسابك على نظام إدارة المركز.</p><p><b>البريد:</b> <span dir="ltr">${escapeHtml(email)}</span>${
        generated ? `<br/><b>كلمة المرور المؤقتة:</b> <span dir="ltr">${escapeHtml(password)}</span>` : ""
      }</p><p style="color:#6b7280;font-size:13px">Your account has been created. Please change your password after signing in.</p>`,
      button: { label: "تسجيل الدخول / Sign in", url: `${siteUrl()}/login` },
    });
    await logActivity(s, "user.created", { entity: "user", entityId: data.user!.id, details: { email, role } });
  }, "u.created");
}

export async function updateUser(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    const id = String(fd.get("id"));
    const parsed = await parseRole(str(fd.get("role")), s);
    const role = parsed?.role ?? null;
    const active = fd.get("active") === "on";
    if (id === s.user.id && (!active || (role !== null && role !== s.profile.role) || (parsed?.role_id ?? null) !== s.profile.role_id)) fail("u.self");
    const { data: cur } = await admin().from("profiles").select("role").eq("id", id).single();
    const curRole = (cur as any)?.role as Role | undefined;
    if (!curRole) fail("c.error");
    const isAdmin = s.profile.role === "admin";
    // Non-admins can neither touch admin accounts nor promote anyone to admin.
    if (!isAdmin && (curRole === "admin" || role === "admin")) fail("c.not_allowed");
    const row: Record<string, unknown> = { full_name: String(fd.get("full_name") || "").trim(), phone: str(fd.get("phone")), active };
    if (parsed && curRole !== "student") { row.role = parsed.role; row.role_id = parsed.role_id; }
    const { error } = await admin().from("profiles").update(row as never).eq("id", id);
    if (error) throw error;
    await admin().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
    await logActivity(s, "user.updated", { entity: "user", entityId: id, details: row });
  });
}

export async function deleteUser(id: string) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    if (id === s.user.id) fail("u.self");
    const db = admin();
    const { data: target } = await db.from("profiles").select("role").eq("id", id).maybeSingle();
    if ((target as any)?.role === "admin" && s.profile.role !== "admin") fail("c.not_allowed");
    await db.from("students").update({ user_id: null } as never).eq("user_id", id);
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) throw error;
    await logActivity(s, "user.deleted", { entity: "user", entityId: id });
  });
}

export async function sendUserReset(email: string) {
  return run(async () => {
    const s = await assertPerm("users.manage");
    const { data: target } = await admin().from("profiles").select("role").eq("email", email).maybeSingle();
    if ((target as any)?.role === "admin" && s.profile.role !== "admin") fail("c.not_allowed");
    await sendResetLink(email);
  }, "u.reset_sent");
}

// ------------------------------------------------------------------ applications
export async function setApplicationStatus(id: string, status: string) {
  return run(async () => {
    const s = await assertPerm("applications.manage");
    await admin().from("applications").update({ status, handled_by: s.user.id } as never).eq("id", id);
  });
}

export async function deleteApplication(id: string) {
  return run(async () => {
    await assertPerm("applications.manage");
    await admin().from("applications").delete().eq("id", id);
  });
}
