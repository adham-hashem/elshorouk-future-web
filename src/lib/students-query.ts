import "server-only";
import { admin } from "./supabase/server";

export type StudentFilters = {
  q?: string; program?: string; intake?: string; year?: string; status?: string;
  inst?: string; inst_state?: string; pay?: string; page?: string;
};

export const PAGE_SIZE = 25;

const FINANCE_FILTERS = ["inst", "inst_state", "pay"] as const;

/** Escape LIKE wildcards so user input is matched literally. */
const likeEscape = (q: string) => q.replace(/[\\%_]/g, (c) => "\\" + c);

/**
 * Paged student search. Finance filters and balances are only honoured when `finance` is true
 * (callers pass the session's finance.view permission), so other roles never see money data.
 */
export async function searchStudents(f: StudentFilters, limit = PAGE_SIZE, finance = false, pageOverride?: number) {
  if (!finance) for (const k of FINANCE_FILTERS) delete (f as any)[k];
  const page = Math.max(1, pageOverride ?? (Number(f.page) || 1));
  limit = Math.min(limit, 1000); // PostgREST caps responses at 1000 rows
  const { data, error } = await admin().rpc("search_students", {
    p_q: f.q?.trim() ? likeEscape(f.q.trim().slice(0, 100)) : null,
    p_program: f.program || null,
    p_intake: f.intake || null,
    p_year: f.year || null,
    p_status: f.status || null,
    p_inst: f.inst ? Number(f.inst) : null,
    p_inst_state: f.inst_state || null,
    p_pay: f.pay || null,
    p_limit: limit,
    p_offset: (page - 1) * limit,
  } as never);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; total: number }[];
  const ids = rows.map((r) => r.id);
  const total = Number(rows[0]?.total ?? 0);
  if (!ids.length) return { students: [] as any[], total, page };

  const db = admin();
  const all: any[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const [{ data: st }, { data: bal }, { data: en }] = await Promise.all([
      db.from("students").select("*, intakes(name_ar,name_en)").in("id", chunk),
      finance ? db.from("student_balances").select("*").in("student_id", chunk) : Promise.resolve({ data: [] as any[] }),
      db.from("enrollments").select("student_id,status,programs(name_ar,name_en)").in("student_id", chunk).neq("status", "cancelled"),
    ]);
    const bmap = new Map(((bal ?? []) as any[]).map((b) => [b.student_id, b]));
    for (const s of (st ?? []) as any[]) {
      s.balance = bmap.get(s.id) ?? { total_due: 0, total_paid: 0, remaining: 0, overdue: 0 };
      s.programs = ((en ?? []) as any[]).filter((e) => e.student_id === s.id).map((e) => e.programs);
      all.push(s);
    }
  }
  const order = new Map(ids.map((id, i) => [id, i]));
  all.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { students: all, total, page };
}

/** Every matching student (for exports), fetched in ≤1000-row batches. */
export async function searchAllStudents(f: StudentFilters, finance = false) {
  const out: any[] = [];
  for (let p = 1; p <= 200; p++) {
    const r = await searchStudents({ ...f }, 1000, finance, p);
    out.push(...r.students);
    if (out.length >= r.total || !r.students.length) break;
  }
  return out;
}

export async function filterOptions() {
  const db = admin();
  const [{ data: programs }, { data: years }, { data: intakes }, { data: fields }] = await Promise.all([
    db.from("programs").select("id,name_ar,name_en").order("sort_order"),
    db.from("academic_years").select("id,name,is_current").order("start_date", { ascending: false, nullsFirst: false }),
    db.from("intakes").select("id,name_ar,name_en,seq,academic_year_id,profile_fee,is_open,academic_years(name)").order("seq"),
    db.from("custom_fields").select("*").eq("active", true).order("sort_order"),
  ]);
  return { programs: (programs ?? []) as any[], years: (years ?? []) as any[], intakes: (intakes ?? []) as any[], fields: (fields ?? []) as any[] };
}
