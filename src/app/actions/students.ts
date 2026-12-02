"use server";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { admin } from "@/lib/supabase/server";
import { assertPerm } from "@/lib/auth";
import { run, fail } from "@/lib/action";
import { logActivity, notifyPerm, titles } from "@/lib/notify";
import { normalizeNid, parseNationalId } from "@/lib/nid";
import { str } from "@/lib/utils";
import { sendMail, siteUrl, escapeHtml } from "@/lib/mail";
import { getSettings } from "@/lib/settings";

async function readCustom(fd: FormData, existing: Record<string, unknown> = {}) {
  const { data } = await admin().from("custom_fields").select("*").eq("active", true);
  const out: Record<string, unknown> = { ...existing };
  for (const f of (data ?? []) as any[]) {
    const raw = fd.get(`cf_${f.key}`);
    let v: unknown;
    if (f.type === "checkbox") v = raw === "on";
    else if (f.type === "number") v = raw === null || raw === "" ? null : Number(raw);
    else v = raw === null ? null : String(raw).trim() || null;
    if (f.required && (v === null || v === "" || v === false) && f.type !== "checkbox") fail(`${f.label_ar} — مطلوب / required`);
    out[f.key] = v;
  }
  return out;
}

export async function saveStudent(fd: FormData) {
  return run(async () => {
    const id = str(fd.get("id"));
    const s = await assertPerm(id ? "students.edit" : "students.create");
    const db = admin();

    const nid = normalizeNid(String(fd.get("national_id") || ""));
    const info = parseNationalId(nid);
    if (!info) fail("s.nid_invalid");

    const dup = await db.from("students").select("id").eq("national_id", nid).maybeSingle();
    if (dup.data && (dup.data as any).id !== id) fail("s.nid_exists");

    let existingCustom: Record<string, unknown> = {};
    let prevIntake: string | null = null;
    if (id) {
      const { data } = await db.from("students").select("custom_data,intake_id").eq("id", id).single();
      existingCustom = ((data as any)?.custom_data ?? {}) as Record<string, unknown>;
      prevIntake = (data as any)?.intake_id ?? null;
    }

    const row: Record<string, unknown> = {
      full_name_ar: String(fd.get("full_name_ar") || "").trim(),
      full_name_en: str(fd.get("full_name_en")),
      national_id: nid,
      birth_date: info!.birthDate,
      gender: info!.gender,
      governorate: info!.governorateAr,
      phone: String(fd.get("phone") || "").trim(),
      guardian_name: str(fd.get("guardian_name")),
      guardian_phone: str(fd.get("guardian_phone")),
      email: str(fd.get("email"))?.toLowerCase() ?? null,
      address: str(fd.get("address")),
      qualification: str(fd.get("qualification")),
      intake_id: str(fd.get("intake_id")),
      notes: str(fd.get("notes")),
      custom_data: await readCustom(fd, existingCustom),
    };
    if (!row.full_name_ar || !row.phone) fail("c.required");
    if (fd.get("status")) row.status = String(fd.get("status"));
    // documents (only when the user may manage documents)
    if (s.perms.has("students.documents") || !id) {
      for (const k of ["photo_path", "id_card_path", "birth_cert_path", "qualification_path"]) {
        if (fd.has(k)) row[k] = str(fd.get(k));
      }
    }

    let studentId = id;
    if (id) {
      const { error } = await db.from("students").update(row as never).eq("id", id);
      if (error) throw error;
      await logActivity(s, "student.updated", { entity: "student", entityId: id, studentId: id, summary: "تحديث البيانات" });
    } else {
      const { data, error } = await db
        .from("students")
        .insert({ ...row, created_by: s.user.id, last_activity: "طالب جديد" } as never)
        .select("id,code,full_name_ar")
        .single();
      if (error) throw error;
      studentId = (data as any).id;
      await logActivity(s, "student.created", { entity: "student", entityId: studentId!, studentId, summary: "إنشاء ملف" });
      await notifyPerm(
        null,
        { ...titles("n.new_student"), body_ar: `${(data as any).full_name_ar} (${(data as any).code})`, body_en: `${(data as any).full_name_ar} (${(data as any).code})`, link: `/dashboard/students/${studentId}` },
        s.user.id,
      );
      const appId = str(fd.get("application_id"));
      if (appId) await db.from("applications").update({ status: "converted", student_id: studentId, handled_by: s.user.id } as never).eq("id", appId);
    }

    // Profile opening fee of the intake (added once)
    if (row.intake_id && row.intake_id !== prevIntake) {
      const [{ data: intake }, { count }] = await Promise.all([
        db.from("intakes").select("profile_fee,name_ar,name_en").eq("id", row.intake_id as string).single(),
        db.from("installments").select("id", { count: "exact", head: true }).eq("student_id", studentId!).eq("kind", "profile_fee"),
      ]);
      const fee = Number((intake as any)?.profile_fee ?? 0);
      if (fee > 0 && !count) {
        await db.from("installments").insert({
          student_id: studentId,
          kind: "profile_fee",
          seq: 0,
          name_ar: "رسوم فتح ملف",
          name_en: "Profile opening fee",
          amount: fee,
          due_date: new Date().toISOString().slice(0, 10),
        } as never);
      }
    }
    revalidatePath("/dashboard/students");
    return studentId as string;
  });
}

export async function deleteStudent(id: string) {
  return run(async () => {
    const s = await assertPerm("students.delete");
    const db = admin();
    const { data } = await db.from("students").select("user_id,full_name_ar,code").eq("id", id).single();
    const { error } = await db.from("students").delete().eq("id", id);
    if (error) throw error;
    if ((data as any)?.user_id) await db.auth.admin.deleteUser((data as any).user_id);
    await logActivity(s, "student.deleted", { entity: "student", entityId: id, details: { name: (data as any)?.full_name_ar, code: (data as any)?.code } });
  }, "s.deleted");
}

export async function createStudentAccount(id: string) {
  return run(async () => {
    const s = await assertPerm("students.account");
    const db = admin();
    const { data: st } = await db.from("students").select("*").eq("id", id).single();
    const student = st as any;
    if (!student?.email) fail("s.need_email");
    if (student.user_id) return;
    const password = randomBytes(6).toString("base64url") + "9a";
    const { data, error } = await db.auth.admin.createUser({
      email: student.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: student.full_name_ar },
    });
    if (error) {
      if (/already/i.test(error.message)) fail("u.email_exists");
      throw error;
    }
    await db.from("profiles").insert({ id: data.user!.id, full_name: student.full_name_ar, email: student.email, phone: student.phone, role: "student", student_id: id } as never);
    await db.from("students").update({ user_id: data.user!.id } as never).eq("id", id);
    const settings = await getSettings();
    await sendMail({
      to: student.email,
      subject: `حسابك على بوابة الطلاب | ${settings.site.name_ar}`,
      heading: `مرحبًا ${student.full_name_ar}`,
      bodyHtml: `<p>تم إنشاء حسابك على بوابة الطلاب لمتابعة برامجك ومستحقاتك.</p>
        <p><b>البريد:</b> <span dir="ltr">${escapeHtml(student.email)}</span><br/><b>كلمة المرور المؤقتة:</b> <span dir="ltr">${escapeHtml(password)}</span></p>
        <p style="color:#6b7280;font-size:13px">Your student portal account has been created. Please change your password after signing in.</p>`,
      button: { label: "تسجيل الدخول / Sign in", url: `${siteUrl()}/login` },
    });
    await logActivity(s, "student.account_created", { entity: "student", entityId: id, studentId: id, summary: "إنشاء حساب بوابة" });
  }, "s.account_created");
}
