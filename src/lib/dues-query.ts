import "server-only";
import { admin } from "./supabase/server";

export type DuesFilters = { program?: string; intake?: string; seq?: string; status?: string; overdue?: string; from?: string; to?: string; kind?: string; q?: string; page?: string };

export const DUES_PAGE = 50;
const BATCH = 1000; // PostgREST response cap

const SELECT = (inner: boolean) =>
  `*, students!inner(id,full_name_ar,full_name_en,code,phone,guardian_phone), enrollments${inner ? "!inner" : ""}(program_id,intake_id,status,programs(name_ar,name_en),intakes(name_ar,name_en))`;

function build(f: DuesFilters, select: string, count = false) {
  let q = admin().from("installments").select(select, count ? { count: "exact" } : undefined)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("id");
  if (f.program) q = q.eq("enrollments.program_id", f.program);
  if (f.intake) q = q.eq("enrollments.intake_id", f.intake);
  if (f.seq) q = q.eq("seq", Number(f.seq)).eq("kind", "program");
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.status === "open") q = q.neq("status", "paid");
  else if (f.status) q = q.eq("status", f.status);
  if (f.overdue) q = q.neq("status", "paid").lt("due_date", new Date().toISOString().slice(0, 10));
  if (f.from) q = q.gte("due_date", f.from);
  if (f.to) q = q.lte("due_date", f.to);
  const term = f.q?.trim().replace(/[%,()\_]/g, "").slice(0, 100);
  if (term) q = q.or(`full_name_ar.ilike.%${term}%,full_name_en.ilike.%${term}%,code.ilike.%${term}%,national_id.ilike.%${term}%,phone.ilike.%${term}%`, { referencedTable: "students" });
  return q;
}

const live = (r: any) => !r.enrollments || r.enrollments.status !== "cancelled";

/** One page of dues + totals over ALL matching rows (summed in 1000-row batches). */
export async function queryDues(f: DuesFilters, size = DUES_PAGE) {
  const inner = !!(f.program || f.intake);
  const page = Math.max(1, Number(f.page) || 1);
  const { data, error, count } = await build(f, SELECT(inner), true).range((page - 1) * size, page * size - 1);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as any[]).filter(live);

  const totals = { amount: 0, paid: 0 };
  for (let from = 0; from < 100_000; from += BATCH) {
    const { data: b, error: e2 } = await build(f, `amount,paid_amount,enrollments${inner ? "!inner" : ""}(status),students!inner(id)`).range(from, from + BATCH - 1);
    if (e2) throw new Error(e2.message);
    for (const r of (b ?? []) as any[]) if (live(r)) { totals.amount += Number(r.amount); totals.paid += Number(r.paid_amount); }
    if ((b?.length ?? 0) < BATCH) break;
  }
  return { rows, totals, count: count ?? rows.length, page, size };
}

/** Everything that matches (for CSV export), fetched in batches. */
export async function queryDuesAll(f: DuesFilters) {
  const inner = !!(f.program || f.intake);
  const out: any[] = [];
  for (let from = 0; from < 100_000; from += BATCH) {
    const { data, error } = await build(f, SELECT(inner)).range(from, from + BATCH - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as any[]).filter(live));
    if ((data?.length ?? 0) < BATCH) break;
  }
  return out;
}
