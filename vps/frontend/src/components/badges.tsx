import { cn } from "@/lib/utils";

const COLORS: Record<string, string> = {
  paid: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  partial: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  unpaid: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
  overdue: "bg-rose-600 text-white",
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  cancelled: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  completed: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  suspended: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  graduated: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  withdrawn: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  new: "bg-primary/15 text-primary",
  contacted: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  converted: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  rejected: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
  admin: "bg-primary/15 text-primary",
  student_affairs: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  accountant: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  student: "bg-slate-500/15 text-slate-600 dark:text-slate-300",
};

export function StatusBadge({ status, label, className }: { status: string; label: string; className?: string }) {
  return <span className={cn("badge", COLORS[status] ?? "bg-border text-fg", className)}>{label}</span>;
}
