"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "./ui";
import { useI18n } from "./providers";
import { forgotPassword, login, setupAdmin, updatePassword } from "@/app/actions/auth";
import { LangToggle, ThemeToggle } from "./header-controls";

export function AuthCard({ title, sub, children, siteName, logo }: { title: string; sub?: string; children: React.ReactNode; siteName: string; logo: string }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex relative overflow-hidden bg-gradient-to-br from-primary via-primary to-indigo-900 text-white p-12 flex-col justify-between">
        <div className="absolute -top-24 -end-24 size-96 rounded-full bg-secondary/40 blur-3xl" />
        <div className="absolute bottom-0 start-0 size-72 rounded-full bg-accent/30 blur-3xl" />
        <Link href="/" className="relative flex items-center gap-3 font-black text-xl">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-12 rounded-xl bg-white/90 p-1 object-contain" />
          ) : (
            <span className="size-12 rounded-xl bg-white/15 grid place-items-center text-2xl">☀</span>
          )}
          {siteName}
        </Link>
        <div className="relative">
          <p className="text-4xl font-black leading-snug">{siteName}</p>
          <p className="mt-3 text-white/80 text-lg">مستقبلك يبدأ من هنا · Your future starts here</p>
        </div>
      </div>
      <div className="flex flex-col">
        <div className="flex justify-end gap-1 p-4">
          <LangToggle />
          <ThemeToggle />
        </div>
        <div className="flex-1 grid place-items-center p-6">
          <div className="w-full max-w-md">
            <h1 className="text-3xl font-black">{title}</h1>
            {sub && <p className="text-muted mt-2 mb-8">{sub}</p>}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const { t } = useI18n();
  return (
    <ActionForm action={login} className="space-y-4">
      {error && <p className="rounded-xl bg-rose-500/10 text-rose-600 p-3 text-sm font-semibold">{t("a.link_expired")}</p>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={t("a.phone_login")}>
        <input name="login" type="tel" inputMode="tel" required className="input" autoComplete="username" dir="ltr" placeholder="01xxxxxxxxx" />
      </Field>
      <Field label={t("c.password")}>
        <input name="password" type="password" required className="input" autoComplete="current-password" dir="ltr" />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-bold text-primary">
          {t("a.forgot")}
        </Link>
      </div>
      <SubmitButton className="w-full py-3">{t("c.login")}</SubmitButton>
    </ActionForm>
  );
}

export function ForgotForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [login, setLogin] = useState("");
  return (
    <ActionForm action={forgotPassword} className="space-y-4" onSuccess={() => router.push(`/reset-password?login=${encodeURIComponent(login.trim())}`)}>
      <Field label={t("a.phone_login")}>
        <input name="login" type="tel" inputMode="tel" required className="input" dir="ltr" placeholder="01xxxxxxxxx" value={login} onChange={(e) => setLogin(e.target.value)} />
      </Field>
      <p className="text-xs text-muted">{t("a.no_mail_hint")}</p>
      <SubmitButton className="w-full py-3">{t("a.send_link")}</SubmitButton>
      <Link href="/login" className="block text-center text-sm font-bold text-primary">
        {t("a.back_login")}
      </Link>
    </ActionForm>
  );
}

export function ResetForm({ token, login }: { token?: string; login?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <ActionForm action={updatePassword} className="space-y-4" onSuccess={(r) => router.push(String(r.data ?? "/dashboard"))}>
      {token && <input type="hidden" name="token" value={token} />}
      {login && (
        <>
          <input type="hidden" name="login" value={login} />
          <p className="text-sm text-muted">
            {t("a.code_hint_mail")} · <b dir="ltr" className="text-fg">{login}</b>
          </p>
          <Field label={t("a.code_label")}>
            <input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus
              className="input text-center text-2xl font-black tracking-[0.5em]" dir="ltr" />
          </Field>
        </>
      )}
      <Field label={t("a.new_password")}>
        <input name="password" type="password" minLength={8} required className="input" dir="ltr" autoComplete="new-password" />
      </Field>
      <Field label={t("a.confirm_password")}>
        <input name="confirm" type="password" minLength={8} required className="input" dir="ltr" autoComplete="new-password" />
      </Field>
      <SubmitButton className="w-full py-3">{t("a.update_password")}</SubmitButton>
      {login && (
        <Link href="/forgot-password" className="block text-center text-sm font-bold text-primary">
          {t("a.resend_code")}
        </Link>
      )}
    </ActionForm>
  );
}

export function SetupForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [codeSent, setCodeSent] = useState(false);
  // React clears an uncontrolled <form> after every action, which would wipe the secret / e-mail / password
  // before step 2 — so the values live in state and are posted through hidden inputs.
  const [v, setV] = useState({ secret: "", full_name: "", phone: "", email: "", password: "" });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  return (
    <ActionForm
      action={setupAdmin}
      className="space-y-4"
      onSuccess={(r) => {
        if ((r.data as { step?: string } | undefined)?.step === "code") setCodeSent(true);
        else router.push("/login");
      }}
    >
      {(Object.keys(v) as (keyof typeof v)[]).map((k) => <input key={k} type="hidden" name={k} value={v[k]} />)}
      <Field label={t("setup.secret")}>
        <input type="password" required className="input" dir="ltr" value={v.secret} onChange={set("secret")} readOnly={codeSent} />
      </Field>
      <Field label={t("u.full_name")}>
        <input required className="input" value={v.full_name} onChange={set("full_name")} readOnly={codeSent} />
      </Field>
      <Field label={t("a.phone_login")}>
        <input type="tel" inputMode="tel" required className="input" dir="ltr" value={v.phone} onChange={set("phone")} readOnly={codeSent} placeholder="01xxxxxxxxx" />
      </Field>
      <Field label={t("a.recovery_email")}>
        <input type="email" required className="input" dir="ltr" value={v.email} onChange={set("email")} readOnly={codeSent} />
      </Field>
      <Field label={t("c.password")}>
        <input type="password" minLength={8} required className="input" dir="ltr" value={v.password} onChange={set("password")} readOnly={codeSent} />
      </Field>
      {codeSent && (
        <Field label={t("a.code_label")}>
          <input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" autoFocus
            className="input text-center text-2xl font-black tracking-[0.5em]" dir="ltr" />
        </Field>
      )}
      <SubmitButton className="w-full py-3">{codeSent ? t("c.create") : t("a.send_link")}</SubmitButton>
      {codeSent && (
        <button type="button" onClick={() => setCodeSent(false)} className="block w-full text-center text-sm font-bold text-primary">
          {t("a.resend_code")}
        </button>
      )}
    </ActionForm>
  );
}
