import { DICT, type DictKey } from "./dict";
import type { Locale } from "./utils";

export type Messages = Record<string, string>;
export type TFn = (key: DictKey | (string & {})) => string;

export function buildMessages(locale: Locale, overrides?: { ar?: Record<string, string>; en?: Record<string, string> }): Messages {
  const idx = locale === "ar" ? 0 : 1;
  const out: Messages = {};
  for (const [k, v] of Object.entries(DICT)) out[k] = v[idx];
  const ov = overrides?.[locale] ?? {};
  for (const [k, v] of Object.entries(ov)) if (v && typeof v === "string") out[k] = v;
  return out;
}

export function makeT(messages: Messages): TFn {
  return (key) => messages[key] ?? key;
}
