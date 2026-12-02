import "server-only";
import { admin } from "./supabase/server";

export type DuesFilters = { program?: string; intake?: string; seq?: string; status?: string; overdue?: string; from?: string; to?: string; kind?: string; q?: string };

export async function queryDues(f: DuesFilters, limit = 500) {
  const inner = !!(f.program || f.intake);
  let q = admin()
    .from("installments")
    .select(
      `*, students!inner(id,full_name_ar,full_name_en,code,phone,guardian_phone), enrollments${inner ? "!inner" : ""}(program_id,intake_id,status,programs(name_ar,name_en),intakes(name_ar,name_en))`,
    )
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(limit);
  if (f.program) q = q.eq("enrollments.program_id", f.program);
  if (f.intake) q = q.eq("enrollments.intake_id", f.intake);
  if (f.seq) q = q.eq("seq", Number(f.seq)).eq("kind", "program");
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.status === "open") q = q.neq("status", "paid");
  else if (f.status) q = q.eq("status", f.status);
  if (f.overdue) q = q.neq("status", "paid").lt("due_date", new Date().toISOString().slice(0, 10));
  if (f.from) q = q.gte("due_date", f.from);
  if (f.to) q = q.lte("due_date", f.to);
  if (f.q) {
    const term = f.q.trim().replace(/[%,()]/g, "");
    q = q.or(`full_name_ar.ilike.%${term}%,code.ilike.%${term}%,national_id.ilike.%${term}%`, { referencedTable: "students" });
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as any[]).filter((r) => !r.enrollments || r.enrollments.status !== "cancelled");
  const totals = rows.reduce(
    (a, r) => ({ amount: a.amount + Number(r.amount), paid: a.paid + Number(r.paid_amount) }),
    { amount: 0, paid: 0 },
  );
  return { rows, totals };
}
