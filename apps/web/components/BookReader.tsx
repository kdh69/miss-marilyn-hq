"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { sendMessage } from "@/app/actions";
import { textZone } from "@/lib/labels";
import { bookMoments } from "@/lib/spreads";
import { Filmstrip, Lightbox, OpenBook, Pic, TurnButton, type Thumb } from "./book";

type Page = Record<string, string>;
type Spread = { key: string; label: string; left?: Page; right?: Page; joined: boolean };

/**
 * The book the way it opens in a reader's hands: page 1 alone on the right, then 2–3, 4–5… with a
 * two-page picture running across the fold. Words & pictures shows a page's words beside its
 * picture so they're easy to change; here they sit on the picture where they will print.
 */
function physicalSpreads(pages: Page[]): Spread[] {
  const byNum = new Map(pages.map((p) => [Number(p.page_number), p]));
  const joined = new Set(bookMoments(pages).filter((m) => m.spread).map((m) => Number(m.pages[0].page_number)));
  const last = Math.max(0, ...byNum.keys());
  const out: Spread[] = [];
  if (byNum.has(1)) out.push({ key: "1", label: "Page 1", right: byNum.get(1), joined: false });
  for (let n = 2; n <= last; n += 2) {
    const left = byNum.get(n), right = byNum.get(n + 1);
    if (left || right) out.push({ key: String(n), label: left && right ? `Pages ${n}–${n + 1}` : `Page ${left ? n : n + 1}`, left, right, joined: joined.has(n) });
  }
  return out;
}

/**
 * One page as it will print: the picture to the edges, the words set on its calm part. No page:
 * the inside of the cover (opposite page 1, and after the last page), plain in a KDP paperback.
 */
function PrintPage({ page, side }: { page?: Page; side: "left" | "right" }) {
  if (!page) return <div className="hidden h-full items-center justify-center bg-white text-xs text-black/30 md:flex">{side === "left" ? "Inside of the front cover" : "Inside of the back cover"}</div>;
  const text = (page.text_final || page.text_draft || "").trim();
  return (
    <div className="print-page relative aspect-square w-full overflow-hidden md:aspect-auto md:h-full">
      <Pic id={page.art_id} className="absolute inset-0 h-full w-full" waiting="The picture is coming" />
      {text && <p className={`print-words print-${textZone(page.art_brief)} ${page.text_final ? "" : "italic opacity-75"}`}>{text}</p>}
      <span className={`absolute bottom-[2.5cqw] text-[2.4cqw] text-black/45 ${Number(page.page_number) % 2 ? "right-[3.5cqw]" : "left-[3.5cqw]"}`}>{page.page_number}</span>
    </div>
  );
}

export function BookReader({ productId, title, author, coverId, pages, canWrite }: {
  productId: string; title: string; author: string; coverId: string; pages: Page[]; canWrite: boolean;
}) {
  const spreads = useMemo(() => physicalSpreads(pages), [pages]);
  const [i, setI] = useState(-1); // -1 = the cover
  const [zoom, setZoom] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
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
  const thumbs: Thumb[] = [
    { key: "cover", label: "Cover", ids: [coverId] },
    ...spreads.map((x) => ({ key: x.key, label: x.left && x.right ? `${x.left.page_number}–${x.right.page_number}` : (x.left ?? x.right)!.page_number, ids: [x.left, x.right].filter(Boolean).map((p) => p!.art_id), wide: !!(x.left && x.right) })),
  ];
  const drafts = pages.filter((p) => (p.text_draft || "").trim() && !p.text_final).length;
  const zoomIds = s ? [s.left, s.right].filter((p) => p?.art_id).map((p) => p!.art_id) : coverId ? [coverId] : [];

  return (
    <div ref={stage} className="mx-auto flex w-full flex-col gap-3" style={{ maxWidth: "max(34rem, calc((100vh - 19rem) * 2 + 8rem))" }}>
      <div className="flex items-center justify-between gap-3 md:justify-center">
        <TurnButton dir="prev" onClick={nav.prev} disabled={!nav.canPrev} className="md:hidden" />
        <p className="text-center font-serif text-lg font-semibold">{s ? s.label : "The front cover"}{s && <span className="ml-2 font-sans text-sm font-normal text-[var(--quiet)]">of {pages.length}</span>}</p>
        <TurnButton dir="next" onClick={nav.next} disabled={!nav.canNext} className="md:hidden" />
      </div>

      {s ? (
        <OpenBook {...nav} onSwipe stack="left-first"
          left={<PrintPage page={s.left} side="left" />}
          right={<PrintPage page={s.right} side="right" />} />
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
        {s && canWrite && <ChangeNote key={s.key} productId={productId} pageNumber={(s.left ?? s.right)!.page_number} where={s.label.toLowerCase()} />}
      </div>

      <Filmstrip thumbs={thumbs} current={i + 1} onPick={(k) => show(k - 1)} />
      <p className="text-center text-xs text-[var(--quiet)]">
        A preview from your words and the latest sketches, not the print file: the team sets the real pages when the pictures are final.
        {drafts > 0 && ` ${drafts} page${drafts > 1 ? "s are" : " is"} still the team's draft (in italics) and won't print until you make ${drafts > 1 ? "them" : "it"} yours.`}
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
