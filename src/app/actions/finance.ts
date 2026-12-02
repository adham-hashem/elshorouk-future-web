"use server";
import { admin } from "@/lib/supabase/server";
import { assertPerm } from "@/lib/auth";
import { run, fail } from "@/lib/action";
import { logActivity, notifyPerm, notifyUser, titles } from "@/lib/notify";
import { str, toNumber } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { sendMail, siteUrl, escapeHtml } from "@/lib/mail";

const round = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);

// ------------------------------------------------------------------ enrollments
export async function enrollStudent(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("enrollments.manage");
    const db = admin();
    const student_id = String(fd.get("student_id"));
    const program_id = String(fd.get("program_id"));
    const intake_id = String(fd.get("intake_id"));
    const discount = round(toNumber(fd.get("discount")));
    const plan = JSON.parse(String(fd.get("plan") || "[]")) as { name_ar: string; name_en: string; amount: number; due_date: string | null }[];

    const { data: price } = await db.from("program_prices").select("price").eq("program_id", program_id).eq("intake_id", intake_id).maybeSingle();
    if (!price) fail("e.no_price");
    const gross = Number((price as any).price);
    const net = round(gross - discount);
    if (discount < 0 || net < 0) fail("c.error");
    const sum = round(plan.reduce((a, p) => a + Number(p.amount || 0), 0));
    if (Math.abs(sum - net) > 0.01 || (net > 0 && plan.length === 0)) fail("e.sum_mismatch");

    const { data: en, error } = await db
      .from("enrollments")
      .insert({ student_id, program_id, intake_id, price: gross, discount, notes: str(fd.get("notes")), created_by: s.user.id } as never)
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") fail("e.already");
      throw error;
    }
    if (plan.length) {
      const { error: e2 } = await db.from("installments").insert(
        plan.map((p, i) => ({
          student_id,
          enrollment_id: (en as any).id,
          kind: "program",
          seq: i + 1,
          name_ar: p.name_ar || `القسط ${i + 1}`,
          name_en: p.name_en || `Installment ${i + 1}`,
          amount: round(Number(p.amount)),
          due_date: p.due_date || null,
        })) as never,
      );
      if (e2) {
        await db.from("enrollments").delete().eq("id", (en as any).id);
        throw e2;
      }
    }
    const [{ data: st }, { data: pr }] = await Promise.all([
      db.from("students").select("full_name_ar,code").eq("id", student_id).single(),
      db.from("programs").select("name_ar,name_en").eq("id", program_id).single(),
    ]);
    await logActivity(s, "enrollment.created", { entity: "enrollment", entityId: (en as any).id, studentId: student_id, summary: `تسجيل في ${(pr as any)?.name_ar}`, details: { net } });
    await notifyPerm(
      "finance.view",
      { ...titles("n.enrolled"), body_ar: `${(st as any)?.full_name_ar} ← ${(pr as any)?.name_ar}`, body_en: `${(st as any)?.full_name_ar} → ${(pr as any)?.name_en}`, link: `/dashboard/students/${student_id}?tab=finance` },
      s.user.id,
    );
  }, "e.enrolled");
}

export async function setEnrollmentStatus(id: string, status: "active" | "completed" | "cancelled") {
  return run(async () => {
    const s = await assertPerm("enrollments.manage");
    const db = admin();
    const { data: en } = await db.from("enrollments").select("student_id").eq("id", id).single();
    if (status === "cancelled") {
      await db.from("installments").delete().eq("enrollment_id", id).eq("paid_amount", 0);
    }
    await db.from("enrollments").update({ status } as never).eq("id", id);
    await logActivity(s, `enrollment.${status}`, { entity: "enrollment", entityId: id, studentId: (en as any)?.student_id, summary: `حالة البرنامج: ${status}` });
  });
}

// ------------------------------------------------------------------ installments
export async function saveInstallment(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("installments.manage");
    const db = admin();
    const id = str(fd.get("id"));
    const amount = round(toNumber(fd.get("amount")));
    const row = {
      name_ar: String(fd.get("name_ar") || "").trim(),
      name_en: String(fd.get("name_en") || "").trim(),
      amount,
      due_date: str(fd.get("due_date")),
    };
    if (!row.name_ar || amount < 0) fail("c.required");
    let studentId: string;
    if (id) {
      const { data: cur } = await db.from("installments").select("paid_amount,student_id").eq("id", id).single();
      if (amount < Number((cur as any).paid_amount)) fail("f.cannot_edit_paid");
      studentId = (cur as any).student_id;
      await db.from("installments").update(row as never).eq("id", id);
    } else {
      studentId = String(fd.get("student_id"));
      const enrollment_id = str(fd.get("enrollment_id"));
      let seq = 1;
      if (enrollment_id) {
        const { data: last } = await db.from("installments").select("seq").eq("enrollment_id", enrollment_id).order("seq", { ascending: false }).limit(1).maybeSingle();
        seq = Number((last as any)?.seq ?? 0) + 1;
      }
      await db.from("installments").insert({ ...row, student_id: studentId, enrollment_id, seq, kind: enrollment_id ? "program" : "other" } as never);
    }
    await logActivity(s, id ? "installment.updated" : "installment.created", { entity: "installment", entityId: id ?? undefined, studentId, summary: `${id ? "تعديل" : "إضافة"} بند: ${row.name_ar}` });
  });
}

export async function deleteInstallment(id: string) {
  return run(async () => {
    const s = await assertPerm("installments.manage");
    const db = admin();
    const { data: cur } = await db.from("installments").select("paid_amount,student_id,name_ar").eq("id", id).single();
    if (Number((cur as any)?.paid_amount) > 0) fail("f.cannot_edit_paid");
    await db.from("installments").delete().eq("id", id);
    await logActivity(s, "installment.deleted", { entity: "installment", entityId: id, studentId: (cur as any)?.student_id, summary: `حذف بند: ${(cur as any)?.name_ar}` });
  });
}

// ------------------------------------------------------------------ payment orders (إذن دفع)
export async function createOrder(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("orders.create");
    const db = admin();
    const student_id = String(fd.get("student_id"));
    const payAll = fd.get("pay_all") === "on";
    let ids = fd.getAll("installment_ids").map(String).filter(Boolean);

    let q = db.from("installments").select("id,amount,paid_amount,name_ar").eq("student_id", student_id);
    if (!payAll) {
      if (!ids.length) fail("f.select_items");
      q = q.in("id", ids);
    }
    const { data: items } = await q;
    const open = ((items ?? []) as any[]).filter((i) => Number(i.paid_amount) < Number(i.amount));
    ids = open.map((i) => i.id);
    const remaining = round(open.reduce((a, i) => a + Number(i.amount) - Number(i.paid_amount), 0));
    if (remaining <= 0) fail("f.no_dues");
    const custom = round(toNumber(fd.get("amount")));
    const amount = custom > 0 ? custom : remaining;
    if (amount > remaining + 0.001) fail("f.amount_exceeds");

    const { data: order, error } = await db
      .from("payment_orders")
      .insert({ student_id, amount, installment_ids: ids, notes: str(fd.get("notes")), created_by: s.user.id } as never)
      .select("id,number")
      .single();
    if (error) throw error;
    const { data: st } = await db.from("students").select("full_name_ar,code,email,user_id").eq("id", student_id).single();
    const stu = st as any;
    await logActivity(s, "order.created", { entity: "order", entityId: (order as any).id, studentId: student_id, summary: `إذن دفع #${(order as any).number} بمبلغ ${fmt(amount)}`, details: { amount } });
    const body = `#${(order as any).number} — ${stu.full_name_ar} (${stu.code}) — ${fmt(amount)}`;
    await notifyPerm("payments.confirm", { ...titles("n.new_order"), body_ar: body, body_en: body, link: `/dashboard/orders?status=pending` }, s.user.id);
    await notifyUser(stu.user_id, { ...titles("n.new_order"), body_ar: body, body_en: body, link: "/portal" });

    const settings = await getSettings();
    if (settings.finance.student_email_on_order && stu.email) {
      await sendMail({
        to: stu.email,
        subject: `إذن دفع رقم ${(order as any).number} | ${settings.site.name_ar}`,
        heading: `إذن دفع رقم ${(order as any).number}`,
        bodyHtml: `<p>عزيزي/عزيزتي ${escapeHtml(stu.full_name_ar)}، تم إصدار إذن دفع بمبلغ <b>${fmt(amount)} ${escapeHtml(settings.site.currency_ar)}</b>.</p>
          <p>برجاء التوجه لخزينة المركز للسداد وذكر رقم الإذن أو كود الطالب <b>${escapeHtml(stu.code)}</b>.</p>
          <p style="color:#6b7280;font-size:13px">A payment order of ${fmt(amount)} ${escapeHtml(settings.site.currency_en)} has been issued. Please pay at the center's cashier.</p>`,
        button: { label: "بوابة الطالب / Student portal", url: `${siteUrl()}/portal` },
      });
    }
    return (order as any).id as string;
  }, "f.order_created");
}

export async function cancelOrder(id: string, reason?: string) {
  return run(async () => {
    const s = await assertPerm("orders.cancel");
    const db = admin();
    const { data: o } = await db
      .from("payment_orders")
      .update({ status: "cancelled", cancelled_by: s.user.id, cancelled_at: new Date().toISOString(), cancel_reason: reason || null } as never)
      .eq("id", id)
      .eq("status", "pending")
      .select("student_id,number,created_by")
      .single();
    if (!o) fail("c.error");
    await logActivity(s, "order.cancelled", { entity: "order", entityId: id, studentId: (o as any).student_id, summary: `إلغاء إذن دفع #${(o as any).number}` });
    if ((o as any).created_by !== s.user.id) await notifyUser((o as any).created_by, { ...titles("n.order_cancelled"), body_ar: `#${(o as any).number}`, body_en: `#${(o as any).number}`, link: "/dashboard/orders" });
  });
}

async function afterPayment(s: Awaited<ReturnType<typeof assertPerm>>, paymentId: string, orderCreator?: string | null) {
  const db = admin();
  const { data: p } = await db.from("payments").select("*, students(full_name_ar,code,email,user_id)").eq("id", paymentId).single();
  const pay = p as any;
  const stu = pay.students;
  const body = `${stu.full_name_ar} (${stu.code}) — ${fmt(Number(pay.amount))} — #${pay.receipt_no}`;
  await logActivity(s, "payment.received", { entity: "payment", entityId: paymentId, studentId: pay.student_id, summary: `سداد ${fmt(Number(pay.amount))} إيصال #${pay.receipt_no}`, details: { amount: pay.amount } });
  // Notify admins (and the person who issued the order)
  await notifyPerm(null, { ...titles("n.paid"), body_ar: body, body_en: body, link: `/dashboard/payments/${paymentId}` }, s.user.id);
  if (orderCreator && orderCreator !== s.user.id) {
    const { data: cr } = await db.from("profiles").select("role").eq("id", orderCreator).single();
    if ((cr as any)?.role !== "admin") await notifyUser(orderCreator, { ...titles("n.paid"), body_ar: body, body_en: body, link: `/dashboard/payments/${paymentId}` });
  }
  await notifyUser(stu.user_id, { ...titles("n.paid"), body_ar: body, body_en: body, link: "/portal" });
  const settings = await getSettings();
  if (settings.finance.student_email_on_payment && stu.email) {
    await sendMail({
      to: stu.email,
      subject: `إيصال سداد رقم ${pay.receipt_no} | ${settings.site.name_ar}`,
      heading: `تم استلام ${fmt(Number(pay.amount))} ${settings.site.currency_ar}`,
      bodyHtml: `<p>عزيزي/عزيزتي ${escapeHtml(stu.full_name_ar)}، تم تسجيل سدادك بنجاح. رقم الإيصال <b>#${pay.receipt_no}</b>.</p>
        <p style="color:#6b7280;font-size:13px">We received your payment of ${fmt(Number(pay.amount))} ${escapeHtml(settings.site.currency_en)}. Receipt #${pay.receipt_no}.</p>`,
      button: { label: "بوابة الطالب / Student portal", url: `${siteUrl()}/portal` },
    });
  }
}

export async function confirmOrder(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("payments.confirm");
    const db = admin();
    const id = String(fd.get("order_id"));
    const { data: o } = await db.from("payment_orders").select("*").eq("id", id).single();
    const order = o as any;
    if (!order || order.status !== "pending") fail("c.error");
    const { data: paymentId, error } = await db.rpc("apply_payment", {
      p_student: order.student_id,
      p_amount: Number(order.amount),
      p_installment_ids: order.installment_ids?.length ? order.installment_ids : null,
      p_method: String(fd.get("method") || "cash"),
      p_reference: str(fd.get("reference")),
      p_notes: str(fd.get("notes")),
      p_actor: s.user.id,
      p_order: id,
    } as never);
    if (error) throw new Error(error.message);
    await afterPayment(s, paymentId as unknown as string, order.created_by);
    return paymentId as unknown as string;
  }, "f.payment_done");
}

export async function recordPayment(fd: FormData) {
  return run(async () => {
    const s = await assertPerm("payments.confirm");
    const db = admin();
    const student_id = String(fd.get("student_id"));
    const ids = fd.getAll("installment_ids").map(String).filter(Boolean);
    const amount = round(toNumber(fd.get("amount")));
    if (amount <= 0) fail("c.required");
    const { data: paymentId, error } = await db.rpc("apply_payment", {
      p_student: student_id,
      p_amount: amount,
      p_installment_ids: ids.length ? ids : null,
      p_method: String(fd.get("method") || "cash"),
      p_reference: str(fd.get("reference")),
      p_notes: str(fd.get("notes")),
      p_actor: s.user.id,
      p_order: null,
    } as never);
    if (error) throw new Error(error.message);
    await afterPayment(s, paymentId as unknown as string);
    return paymentId as unknown as string;
  }, "f.payment_done");
}

export async function voidPayment(id: string, reason?: string) {
  return run(async () => {
    const s = await assertPerm("payments.void");
    const db = admin();
    const { error } = await db.rpc("void_payment", { p_payment: id, p_actor: s.user.id, p_reason: reason || null } as never);
    if (error) throw new Error(error.message);
    const { data: p } = await db.from("payments").select("student_id,receipt_no,amount").eq("id", id).single();
    await logActivity(s, "payment.voided", { entity: "payment", entityId: id, studentId: (p as any)?.student_id, summary: `إلغاء إيصال #${(p as any)?.receipt_no}`, details: { reason } });
    await notifyPerm(null, { ...titles("n.voided"), body_ar: `#${(p as any)?.receipt_no} — ${reason ?? ""}`, body_en: `#${(p as any)?.receipt_no} — ${reason ?? ""}`, link: `/dashboard/payments/${id}` }, s.user.id);
  });
}
