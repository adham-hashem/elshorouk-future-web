import type { TFn } from "./i18n";
import type { Locale } from "./utils";

/** Display name of a user's role: the custom role's own name, or the built-in translation. */
export function roleLabel(
  s: { profile: { role: string }; roleName: { name_ar: string; name_en: string | null } | null },
  t: TFn,
  locale: Locale,
) {
  if (s.roleName) return (locale === "en" && s.roleName.name_en) || s.roleName.name_ar;
  return t(`role.${s.profile.role}`);
}
