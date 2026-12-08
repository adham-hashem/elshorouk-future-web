"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/providers";

/** Embedded YouTube lecture with a roaming watermark (student name + phone). Deterrence only: nothing here can stop a determined screen recording. */
export function LecturePlayer({ id, title, mark }: { id: string; title: string; mark: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 8, y: 10 });
  useEffect(() => {
    if (!open) return;
    const i = setInterval(() => setPos({ x: 4 + Math.random() * 62, y: 6 + Math.random() * 78 }), 6000);
    return () => clearInterval(i);
  }, [open]);
  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full text-start px-4 py-3 font-bold bg-surface hover:bg-primary/5 flex items-center gap-2">
        <span className="text-primary">{open ? "▾" : "▸"}</span>{title}
      </button>
      {open && (
        <div className="relative aspect-video bg-black select-none" onContextMenu={(e) => e.preventDefault()}>
          <iframe
            className="absolute inset-0 size-full"
            src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&disablekb=1&fs=0&iv_load_policy=3&playsinline=1`}
            title={title}
            allow="encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
          />
          <div
            className="pointer-events-none absolute text-white/60 text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-[2500ms]"
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, textShadow: "0 0 3px #000, 0 0 6px #000" }}
            dir="ltr"
          >
            {mark}
          </div>
          <p className="absolute bottom-1 start-2 text-[10px] text-white/50 pointer-events-none">{t("sub.protected")}</p>
        </div>
      )}
    </div>
  );
}
