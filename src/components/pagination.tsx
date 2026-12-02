import Link from "next/link";
import type { TFn } from "@/lib/i18n";

/** Server-side pager. `params` are the current filters; the `page` key is managed here. */
export function Pagination({ page, total, size, params, t }: { page: number; total: number; size: number; params: Record<string, string | undefined>; t: TFn }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") q.set(k, v);
    q.set("page", String(p));
    return `?${q.toString()}`;
  };
  return (
    <div className="flex items-center justify-between p-4 border-t border-border text-sm no-print">
      <span className="text-muted">{t("c.page")} {page} {t("c.of")} {pages} · {total}</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn-outline btn-sm" href={href(page - 1)}>{t("c.prev")}</Link>}
        {page < pages && <Link className="btn-outline btn-sm" href={href(page + 1)}>{t("c.next")}</Link>}
      </div>
    </div>
  );
}
