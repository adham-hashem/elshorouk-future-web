import "server-only";
import { ActionError } from "./auth";
import { getI18n } from "./i18n-server";

export type ActionResult<T = unknown> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

const KNOWN: Record<string, string> = {
  AMOUNT_EXCEEDS_REMAINING: "f.amount_exceeds",
  ORDER_NOT_PENDING: "c.error",
};

/** Wrap a server action body: converts thrown errors into a friendly, translated result. */
export async function run<T>(fn: () => Promise<T | ActionResult<T>>, okKey: string = "c.saved"): Promise<ActionResult<T>> {
  const { t } = await getI18n();
  try {
    const r = await fn();
    if (r && typeof r === "object" && "ok" in (r as object)) return r as ActionResult<T>;
    return { ok: true, message: t(okKey), data: r as T };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof ActionError) {
      const m = e.message;
      if (m === "UNAUTHORIZED" || m === "FORBIDDEN") return { ok: false, error: t("c.not_allowed") };
      return { ok: false, error: t(m) };
    }
    const msg = e instanceof Error ? e.message : String(e);
    for (const [k, v] of Object.entries(KNOWN)) if (msg.includes(k)) return { ok: false, error: t(v) };
    console.error(e);
    return { ok: false, error: `${t("c.error")}: ${msg}` };
  }
}

export function fail(key: string): never {
  throw new ActionError(key);
}
