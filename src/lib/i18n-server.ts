import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSettings } from "./settings";
import { buildMessages, makeT } from "./i18n";
import type { Locale } from "./utils";

export const getLocale = cache(async (): Promise<Locale> => {
  const c = (await cookies()).get("lang")?.value;
  return c === "en" ? "en" : "ar";
});

export const getI18n = cache(async () => {
  const locale = await getLocale();
  const settings = await getSettings();
  const messages = buildMessages(locale, settings.translations);
  return { locale, t: makeT(messages), messages, dir: locale === "ar" ? "rtl" : "ltr", settings } as const;
});
