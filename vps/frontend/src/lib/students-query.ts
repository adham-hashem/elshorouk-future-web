import "server-only";
import { api } from "./api";

export type StudentFilters = {
  q?: string; program?: string; intake?: string; year?: string; status?: string;
  inst?: string; inst_state?: string; pay?: string; page?: string;
};

export const PAGE_SIZE = 25;

/** Paged student search (finance filters/balances are applied by the API only for users with finance access). */
export async function searchStudents(f: StudentFilters) {
  return api<{ students: any[]; total: number; page: number }>("/data/students", { ...f });
}

/** Every matching student (for exports). */
export async function searchAllStudents(f: StudentFilters) {
  return (await api<{ students: any[] }>("/data/students", { ...f, page: undefined, all: "1" })).students;
}

export async function filterOptions() {
  return api<{ programs: any[]; years: any[]; intakes: any[]; fields: any[] }>("/data/options");
}
