"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { sendMessage } from "@/app/actions";
import { openings, type LaidPage } from "@/lib/layout";
import { Filmstrip, Lightbox, OpenBook, Pic, TurnButton, type Thumb } from "./book";
import { BookPage, InsideCover } from "./BookPage";

/**
 * Read the book: the book the way it opens in a reader's hands, page 1 alone on the right, then 2–3,
 * 4–5… Every page is drawn by the same template as the print file (BookPage), so what Clara reads
 * here is what prints; the proof PDF link gives her the same pages as a file.
 */
export function BookReader({ productId, title, author, coverId, pages, canWrite }: {
  productId: string; title: string; author: string; coverId: string; pages: LaidPage[]; canWrite: boolean;
}) {
  const spreads = useMemo(() => openings(pages), [pages]);
  const [i, setI] = useState(-1); // -1 = the closed book, front cover up
  const [zoom, setZoom] = useState(false);
  const show = useCallback((k: number) => setI(Math.min(spreads.length - 1, Math.max(-1, k))), [spreads.length]);
  const go = useCallback((d: number) => show(i + d), [i, show]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const s = i >= 0 ? spreads[i] : undefined;
  const nav = { prev: () => go(-1), next: () => go(1), canPrev: i > -1, canNext: i < spreads.length - 1 };
  const label = (x: { left?: LaidPage; right?: LaidPage }) => x.left && x.right ? `${x.left.n}–${x.right.n}` : String((x.left ?? x.right)!.n);
  const thumbs: Thumb[] = [
    { key: "cover", label: "Cover", ids: [coverId] },
    ...spreads.map((x) => ({ key: x.key, label: label(x), ids: [x.left, x.right].filter(Boolean).map((p) => p!.artId), wide: !!(x.left && x.right) })),
  ];
  const drafts = pages.filter((p) => p.draft).length;
  const zoomIds = s ? [s.left, s.right].filter((p) => p?.artId).map((p) => p!.artId) : coverId ? [coverId] : [];
  const page = (p: LaidPage | undefined, side: "left" | "right") => p ? <BookPage page={p} crop proof /> : <InsideCover side={side === "left" ? "left" : "right"} />;

  return (
    <div className="mx-auto flex w-full flex-col gap-3" style={{ maxWidth: "max(34rem, calc((100vh - 19rem) * 2 + 8rem))" }}>
      <div className="flex items-center justify-between gap-3 md:justify-center">
        <TurnButton dir="prev" onClick={nav.prev} disabled={!nav.canPrev} className="md:hidden" />
        <p className="text-center font-serif text-lg font-semibold">{s ? (s.left && s.right ? `Pages ${label(s)}` : `Page ${label(s)}`) : "The front cover"}{s && <span className="ml-2 font-sans text-sm font-normal text-[var(--quiet)]">of {pages.length}</span>}</p>
        <TurnButton dir="next" onClick={nav.next} disabled={!nav.canNext} className="md:hidden" />
      </div>

      {s ? (
        <OpenBook {...nav} onSwipe stack="left-first" left={page(s.left, "left")} right={page(s.right, "right")} />
      ) : (
        <div className="relative md:px-16">
          <div className="md:grid md:aspect-[2/1] md:grid-cols-2">
            <div className="hidden flex-col items-end justify-center pr-8 text-right md:flex">
              <p className="font-serif text-[26px] font-semibold leading-tight">{title}</p>
              {author && <p className="mt-2 font-serif italic text-[var(--quiet)]">by {author}</p>}
              <p className="mt-4 text-sm text-[var(--quiet)]">Turn the page to start reading →</p>
            </div>
            <div className="book book-closed overflow-hidden"><Pic id={coverId} waiting="The cover is coming" className="aspect-square w-full md:aspect-auto md:h-full" /></div>
          </div>
          <TurnButton dir="prev" onClick={nav.prev} disabled className="absolute left-0 top-1/2 hidden -translate-y-1/2 md:flex" />
          <TurnButton dir="next" onClick={nav.next} disabled={!nav.canNext} className="absolute right-0 top-1/2 hidden -translate-y-1/2 md:flex" />
        </div>
      )}
      {zoom && zoomIds.length > 0 && <Lightbox ids={zoomIds} onClose={() => setZoom(false)} />}

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
        {zoomIds.length > 0 && <button type="button" onClick={() => setZoom(true)} className="min-h-10 text-[var(--quiet)] underline">See the picture large</button>}
        <a href={`/print/${productId}`} target="_blank" rel="noreferrer" className="min-h-10 content-center text-[var(--quiet)] underline">Proof PDF</a>
        {s && canWrite && <ChangeNote key={s.key} productId={productId} pageNumber={String((s.left ?? s.right)!.n)} where={(s.left && s.right ? `pages ${label(s)}` : `page ${label(s)}`)} />}
      </div>

      <Filmstrip thumbs={thumbs} current={i + 1} onPick={(k) => show(k - 1)} />
      <p className="text-center text-xs text-[var(--quiet)]">
        These are the print pages, drawn from the latest pictures: sketches until the finals are made.
        {drafts > 0 && ` ${drafts} page${drafts > 1 ? "s are" : " is"} still the team's draft (flagged) and won't print until you make ${drafts > 1 ? "them" : "it"} yours.`}
      </p>
    </div>
  );
}

/** "Something to change on this page?" goes to the team as a note on the page. */
function ChangeNote({ productId, pageNumber, where }: { productId: string; pageNumber: string; where: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    const r = await sendMessage({ kind: "change", productId, pageNumber, body: `Change for ${where}: ${text.trim()}` }).catch(() => ({ ok: false, error: "Couldn't reach the panel. Try again in a minute." }));
    if (r.ok) { setText(""); setOpen(false); setMsg("Sent to the team ✓"); } else setMsg(r.error ?? "Didn't send");
  });
  if (!open) return (
    <span className="flex items-center gap-3">
      <button type="button" onClick={() => setOpen(true)} className="min-h-10 font-semibold text-orange-800 underline">Something to change here?</button>
      {msg && <span className="text-[var(--quiet)]">{msg}</span>}
    </span>
  );
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus placeholder="e.g. Swap the last two lines" aria-label={`Change for ${where}`}
        className="w-full resize-none rounded-xl border border-black/10 bg-white p-3 text-[16px] outline-none focus:border-orange-400" />
      <div className="flex items-center gap-2">
        <button type="button" disabled={pending || !text.trim()} onClick={send} className="min-h-10 rounded-full bg-[var(--ink)] px-5 text-sm font-semibold text-white disabled:opacity-40">Send to the team</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-10 px-3 text-sm text-[var(--quiet)]">Cancel</button>
        {msg && <span className="text-sm text-[var(--quiet)]">{msg}</span>}
      </div>
    </div>
  );
}
