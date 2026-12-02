import Link from "next/link";
import { getI18n } from "@/lib/i18n-server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="min-h-[70vh] grid place-items-center text-center px-4">
      <div>
        <p className="text-8xl font-black gradient-text">404</p>
        <p className="mt-4 text-xl font-bold">{t("w.not_found")}</p>
        <Link href="/" className="btn-primary mt-6">{t("c.home")}</Link>
      </div>
    </div>
  );
}
