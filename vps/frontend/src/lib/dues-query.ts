import "server-only";
import { api } from "./api";

export type DuesFilters = { program?: string; intake?: string; seq?: string; status?: string; overdue?: string; from?: string; to?: string; kind?: string; q?: string; page?: string };

export const DUES_PAGE = 50;

/** One page of dues + totals over ALL matching rows. */
export async function queryDues(f: DuesFilters) {
  const r = await api<{ rows: any[]; totals: { amount: number; paid: number }; count: number; page: number; size: number }>("/data/dues", { ...f });
  return { ...r, totals: { amount: Number(r.totals.amount), paid: Number(r.totals.paid) }, count: Number(r.count) };
}

/** Everything that matches (for CSV export). */
export async function queryDuesAll(f: DuesFilters) {
  return (await api<{ rows: any[] }>("/data/dues", { ...f, page: undefined, all: "1" })).rows;
}
