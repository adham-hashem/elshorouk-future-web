import "server-only";
import nodemailer from "nodemailer";
import { getSettings } from "./settings";

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransport() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Bilingual branded email. `bodyHtml` may contain trusted HTML built by the app. */
export async function sendMail(opts: {
  to: string;
  subject: string;
  heading: string;
  bodyHtml: string;
  button?: { label: string; url: string };
}) {
  const t = getTransport();
  if (!t) {
    console.warn("SMTP not configured — email skipped:", opts.subject);
    return false;
  }
  const s = await getSettings();
  const color = s.theme.primary || "#1d4ed8";
  const html = `<!doctype html><html dir="rtl"><body style="margin:0;background:#f4f6fb;font-family:Tahoma,Arial,sans-serif">
  <div style="max-width:560px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
    <div style="background:${color};color:#fff;padding:20px 24px;font-size:18px;font-weight:bold">${esc(s.site.name_ar)}<div style="font-size:12px;opacity:.85;font-weight:normal">${esc(s.site.name_en)}</div></div>
    <div style="padding:24px;color:#111827;line-height:1.8;font-size:15px">
      <h2 style="margin:0 0 12px;font-size:18px">${esc(opts.heading)}</h2>
      ${opts.bodyHtml}
      ${opts.button ? `<p style="margin:24px 0 8px"><a href="${opts.button.url}" style="background:${color};color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;display:inline-block">${esc(opts.button.label)}</a></p>` : ""}
    </div>
    <div style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:12px">${esc(s.site.phone || "")} ${s.site.email ? " · " + esc(s.site.email) : ""}</div>
  </div></body></html>`;
  try {
    await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to: opts.to, subject: opts.subject, html });
    return true;
  } catch (e) {
    console.error("sendMail failed:", e);
    return false;
  }
}

export { esc as escapeHtml };

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, "");
}
