import "server-only";
import { apiPost } from "./api";
import { getI18n } from "./i18n-server";

export type ActionResult<T = unknown> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

/**
 * Run a server action on the API: posts the form to /api/actions/<name> and translates
 * the returned message / error keys into the user's language.
 */
export async function act<T = unknown>(name: string, body: FormData | Record<string, unknown>): Promise<ActionResult<T>> {
  const { t } = await getI18n();
  const r = await apiPost<T>(name.startsWith("/") ? name : `/actions/${name}`, body);
  if (r.ok) return { ok: true, message: r.message ? t(r.message) : undefined, data: r.data };
  return { ok: false, error: r.detail && r.error === "c.error" ? `${t("c.error")}: ${r.detail}` : t(r.error) };
}
