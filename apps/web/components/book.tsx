"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The pieces every book screen shares: a picture from Drive, the open book it sits in, the strip
 * of pages along the bottom, and the picture opened large. Words & pictures and Read the book both
 * use them, so the book looks and turns the same way everywhere.
 */

/** One picture from Drive. No file yet: a quiet paper square that says so. */
export function Pic({ id, alt = "", className = "", waiting = "Being drawn" }: { id: string; alt?: string; className?: string; waiting?: string }) {
  if (!id) return <div className={`flex items-center justify-center bg-[#f3ebdc] p-3 text-center text-xs text-[#9a8f7c] ${className}`}>{waiting}</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/asset/${id}`} alt={alt} loading="lazy" decoding="async" draggable={false} className={`object-cover ${className}`} />;
}

/** Round arrow at the side of the book. It never moves, so turning pages never moves the screen. */
export function TurnButton({ dir, onClick, disabled, className = "" }: { dir: "prev" | "next"; onClick: () => void; disabled: boolean; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={dir === "prev" ? "Previous page" : "Next page"}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-xl text-[var(--ink)] shadow-[0_2px_10px_-2px_rgb(60_40_20/0.3)] ring-1 ring-black/5 transition hover:bg-orange-50 disabled:opacity-25 ${className}`}>
      <span aria-hidden>{dir === "prev" ? "‹" : "›"}</span>
    </button>
  );
}

/**
 * The open book: a left and a right page on cream paper with a fold between them. On a wide screen
 * it keeps the shape of two square pages, whatever is on them, so nothing below it shifts when the
 * page turns. On a phone the two pages stack, picture first. `fold` is how wide the left side is, in % across.
 */
export function OpenBook({ left, right, fold = 50, crease = fold, prev, next, canPrev, canNext, onSwipe, stack = "right-first" }: {
  left: ReactNode; right: ReactNode; fold?: number;
  /** Where the crease is drawn, in % across. A two-page picture beside its words has it down the middle of the picture. */
  crease?: number; prev: () => void; next: () => void; canPrev: boolean; canNext: boolean; onSwipe?: boolean;
  /** On a phone the pages stack: the picture (right) page first for editing, the left page first for reading. */
  stack?: "right-first" | "left-first";
}) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  return (
    <div className="relative [container-type:inline-size] md:px-16">
      {/* Two square pages, unless a page has more words than fit: then the book grows taller (never cuts them off). */}
      <div className="book flex flex-col md:grid md:min-h-[calc((100cqw-8rem)/2)]" style={{ gridTemplateColumns: `${fold}fr ${100 - fold}fr`, ["--crease" as string]: `${crease}%` }}
        onTouchStart={onSwipe ? (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; } : undefined}
        onTouchEnd={onSwipe ? (e) => {
          const t = touch.current; touch.current = null;
          if (!t || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
          const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
        } : undefined}>
        <div className={`relative min-h-0 min-w-0 md:order-1 ${stack === "right-first" ? "order-2" : "order-1"}`}>{left}</div>
        <div className={`relative min-h-0 min-w-0 md:order-2 ${stack === "right-first" ? "order-1" : "order-2"}`}>{right}</div>
      </div>
      <TurnButton dir="prev" onClick={prev} disabled={!canPrev} className="absolute left-0 top-1/2 hidden -translate-y-1/2 md:flex" />
      <TurnButton dir="next" onClick={next} disabled={!canNext} className="absolute right-0 top-1/2 hidden -translate-y-1/2 md:flex" />
    </div>
  );
}

export type Thumb = { key: string; label: string; ids: string[]; wide?: boolean; state?: "done" | "ask" | "todo" | ""; icon?: string };

/**
 * Every stop in the book as a small picture, the cover first. Tap one to go there. A green tick
 * means it's checked; an orange dot means something on it is waiting on her. Choosing a stop
 * slides this strip sideways only: the screen itself stays where it is.
 */
export function Filmstrip({ thumbs, current, onPick }: { thumbs: Thumb[]; current: number; onPick: (i: number) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current, t = el?.children[current] as HTMLElement | undefined;
    if (el && t) el.scrollTo({ left: t.offsetLeft - el.clientWidth / 2 + t.clientWidth / 2, behavior: "smooth" });
  }, [current]);
  return (
    <div ref={strip} role="tablist" aria-label="Pages" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 pt-2 md:mx-0 md:px-1" style={{ scrollbarWidth: "thin" }}>
      {thumbs.map((t, k) => (
        <button key={t.key} type="button" role="tab" aria-selected={k === current} aria-label={t.label} onClick={() => onPick(k)}
          className={`group relative flex shrink-0 flex-col items-center gap-1 rounded-xl p-1 transition ${k === current ? "bg-white shadow-[0_4px_14px_-6px_rgb(60_40_20/0.45)] ring-2 ring-orange-500" : "opacity-80 hover:bg-white/70 hover:opacity-100"}`}>
          <span className={`flex h-14 overflow-hidden rounded-lg bg-[#f3ebdc] ${t.wide ? "w-28" : "w-14"}`}>
            {t.icon ? <span className="flex h-full w-full items-center justify-center text-lg text-[#9a8f7c]">{t.icon}</span>
              : t.ids.map((id, n) => <Pic key={n} id={id} waiting="" className="h-full min-w-0 flex-1" />)}
          </span>
          <span className={`text-[11px] leading-none ${k === current ? "font-semibold text-orange-700" : "text-[var(--quiet)]"}`}>{t.label}</span>
          {t.state === "done" && <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white ring-2 ring-white" title="Checked">✓</span>}
          {t.state === "ask" && <span className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-orange-500 ring-2 ring-white" title="Waiting on you" />}
        </button>
      ))}
    </div>
  );
}

/** The picture, as large as the screen allows. Tap anywhere or press Esc to close. */
export function Lightbox({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-label="The picture, large" onClick={onClose} className="fixed inset-0 z-[70] flex cursor-zoom-out items-center justify-center bg-[#1b1512]/90 p-4">
      <div className="flex max-h-full max-w-full overflow-hidden rounded-lg shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {ids.map((id) => <img key={id} src={`/api/asset/${id}`} alt="" className="max-h-[92vh] min-w-0 object-contain" style={{ maxWidth: `${92 / ids.length}vw` }} />)}
      </div>
      <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white">Close</button>
    </div>,
    document.body,
  );
}
