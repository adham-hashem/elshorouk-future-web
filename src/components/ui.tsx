"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Inbox, Loader2, X } from "lucide-react";
import { ICONS } from "./icons";
import { useI18n, useToast } from "./providers";
import { cn } from "@/lib/utils";

type Result = { ok: true; message?: string; data?: any } | { ok: false; error: string };

export function SubmitButton({ children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || rest.disabled} className={cn("btn-primary", className)} {...rest}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** <form> that calls a server action and shows a toast with the result. */
export function ActionForm({
  action,
  children,
  className,
  onSuccess,
  redirectTo,
  reset,
  confirm,
}: {
  action: (fd: FormData) => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  onSuccess?: (r: Result & { ok: true }) => void;
  redirectTo?: string | ((data: any) => string);
  reset?: boolean;
  confirm?: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className={className}
      action={async (fd) => {
        if (confirm && !window.confirm(confirm)) return;
        const r = await action(fd);
        if (r.ok) {
          if (r.message) toast(r.message);
          if (reset) ref.current?.reset();
          onSuccess?.(r);
          if (redirectTo) router.push(typeof redirectTo === "function" ? redirectTo(r.data) : redirectTo);
          else router.refresh();
        } else toast(r.error, "err");
      }}
    >
      {children}
    </form>
  );
}

/** A button that runs a server action (with optional confirm prompt). */
export function ActionButton({
  run,
  children,
  className,
  confirm,
  prompt,
  title,
  redirectTo,
}: {
  run: (input?: string) => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  prompt?: string;
  title?: string;
  redirectTo?: string;
}) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <button
      type="button"
      title={title}
      disabled={pending}
      className={className ?? "btn-outline btn-sm"}
      onClick={() => {
        let input: string | undefined;
        if (prompt) {
          const v = window.prompt(prompt);
          if (v === null) return;
          input = v;
        } else if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await run(input);
          if (r.ok) {
            if (r.message) toast(r.message);
            if (redirectTo) router.push(redirectTo);
            else router.refresh();
          } else toast(r.error, "err");
        });
      }}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Modal({
  trigger,
  title,
  children,
  wide,
}: {
  trigger: (open: () => void) => React.ReactNode;
  title: string;
  children: (close: () => void) => React.ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <>
      {trigger(() => setOpen(true))}
      {open && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/50 backdrop-blur-sm p-3 overflow-y-auto no-print" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className={cn("card w-full my-6 animate-fade-up", wide ? "max-w-4xl" : "max-w-xl")}>
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="font-extrabold text-lg">{title}</h3>
              <button className="btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="close">
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5">{children(() => setOpen(false))}</div>
          </div>
        </div>
      )}
    </>
  );
}

export function Field({ label, children, hint, className }: { label?: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function DynIcon({ name, className }: { name?: string; className?: string }) {
  const I = ((name && (ICONS as any)[name]) || ICONS.Sparkles) as React.ComponentType<{ className?: string }>;
  return <I className={className} />;
}

export function Empty({ text }: { text?: string }) {
  const { t } = useI18n();
  return (
    <div className="py-14 text-center text-muted">
      <Inbox className="mx-auto mb-3 size-10 opacity-50" />
      {text ?? t("c.no_results")}
    </div>
  );
}

export function Toggle({ name, defaultChecked, label }: { name: string; defaultChecked?: boolean; label: string }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm font-semibold">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
      <span className="relative h-6 w-11 rounded-full bg-border transition peer-checked:bg-primary after:absolute after:top-0.5 after:start-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5" />
      {label}
    </label>
  );
}
