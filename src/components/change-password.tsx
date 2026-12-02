"use client";
import { ActionForm, Field, SubmitButton } from "./ui";
import { useI18n } from "./providers";
import { updatePassword } from "@/app/actions/auth";

export function ChangePasswordForm() {
  const { t } = useI18n();
  return (
    <ActionForm action={updatePassword} reset className="card p-5 space-y-4">
      <h2 className="font-black">{t("pr.change_password")}</h2>
      <Field label={t("a.new_password")}><input name="password" type="password" minLength={8} required className="input" dir="ltr" autoComplete="new-password" /></Field>
      <Field label={t("a.confirm_password")}><input name="confirm" type="password" minLength={8} required className="input" dir="ltr" autoComplete="new-password" /></Field>
      <SubmitButton>{t("a.update_password")}</SubmitButton>
    </ActionForm>
  );
}
