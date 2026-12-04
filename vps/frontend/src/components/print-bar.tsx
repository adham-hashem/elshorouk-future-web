"use client";
import { useEffect } from "react";
import { Printer } from "lucide-react";
import { useI18n } from "./providers";

export function PrintBar({ auto }: { auto?: boolean }) {
  const { t } = useI18n();
  useEffect(() => {
    if (auto) setTimeout(() => window.print(), 600);
  }, [auto]);
  return (
    <div className="no-print flex justify-center gap-2 py-4">
      <button className="btn-primary" onClick={() => window.print()}><Printer className="size-4" />{t("c.print")}</button>
      <button className="btn-outline" onClick={() => history.back()}>{t("c.back")}</button>
    </div>
  );
}
