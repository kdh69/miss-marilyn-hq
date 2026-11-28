"use client";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { approveWords, unanswerItem } from "@/app/actions";
import type { Done } from "./Studio";
import { teamSuggestion, type Moment } from "@/lib/spreads";
import { countWords, usePageWords } from "./usePageWords";

type Page = Record<string, string>;
const words = (p: Page) => (p.text_final || p.text_draft || "").trim();
const wordPage = (m: Moment) => m.pages.find((p) => words(p)) ?? m.pages[0];

/**
 * Script: only the words, every page down one sheet of paper, the way a manuscript reads. This is
 * where a new book starts, before there are pictures. Each page saves on its own as she types; a
 * page still in the team's draft says so and takes one tap to make hers.
 */
export function Manuscript({ productId, title, moments, canWrite, rewriteSince, scriptAskIds, wordLimit, facingWords, onHers, onOpen, onApproved }: {
  productId: string; title: string; moments: Moment[]; canWrite: boolean; rewriteSince: string; scriptAskIds: string[]; wordLimit: number;
  facingWords: (m: Moment) => number; onHers: (pageId: string) => void; onOpen: (key: string) => void; onApproved: (d: Done) => void;
}) {
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const total = moments.reduce((n, m) => n + countWords(words(wordPage(m))), 0);
  const drafts = moments.map(wordPage).filter((p) => words(p) && !p.text_final && !mine[p.page_id]);
  const approve = () => start(async () => {
    const r: { ok: boolean; ids?: string[] } = await approveWords(productId).catch(() => ({ ok: false }));
    if (!r.ok) { setMsg("That didn't save. Check the connection and tap again."); return; }
    setSent(true); setSure(false);
    onApproved({ label: "The words went to the team as final", undo: async () => {
      for (const id of r.ids ?? []) if (!(await unanswerItem(id).catch(() => ({ ok: false }))).ok) return false;
      setSent(false); return true;
    } });
  });

  if (!moments.length) {
    return <div className="sheet mx-auto w-full max-w-3xl p-10 text-center text-[15px] text-[#7a6f5c]">The team is writing the first draft. It shows up here as soon as it&apos;s ready.</div>;
  }

  return (
    <div className="sheet mx-auto w-full max-w-3xl px-5 py-8 md:px-14 md:py-12">
      <header className="mb-6 border-b border-[#e6dcc8] pb-5 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a3957b]">The script</p>
        <h2 className="mt-1 font-serif text-[28px] font-semibold leading-tight">{title}</h2>
        <p className="mt-2 text-sm text-[#8d826f]">{total} words · saves as you type</p>
      </header>

      <ol>
        {moments.map((m) => (
          <Block key={m.key} m={m} canWrite={canWrite} rewriteSince={rewriteSince} facing={facingWords(m)} wordLimit={wordLimit}
            onOpen={() => onOpen(m.key)} onHers={(id) => { setMine((x) => ({ ...x, [id]: true })); onHers(id); }} />
        ))}
      </ol>

      <footer className="mt-8 flex flex-col items-center gap-3 text-center">
        {drafts.length > 0 && <p className="text-sm text-amber-800">Page{drafts.length > 1 ? "s" : ""} {drafts.map((p) => p.page_number).join(", ")} {drafts.length > 1 ? "are" : "is"} still the team&apos;s draft. Only your words get printed.</p>}
        {sent ? <p className="text-[17px] font-semibold text-emerald-800">Thank you. The team takes it from here.</p>
          : canWrite && scriptAskIds.length > 0 ? (sure ? (
            <div className="flex flex-col items-center gap-2">
              <p className="text-[15px] font-semibold text-[#3f362c]">This tells the team your words are final. Ready?</p>
              <div className="flex gap-2">
                <button type="button" disabled={pending} onClick={approve} className="min-h-12 rounded-full bg-emerald-700 px-6 text-[15px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{pending ? "Saving…" : "Yes, they're final"}</button>
                <button type="button" disabled={pending} onClick={() => setSure(false)} className="min-h-12 rounded-full bg-white px-6 text-[15px] font-semibold ring-1 ring-black/10">Not yet</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setSure(true)} className="min-h-14 rounded-full bg-emerald-700 px-8 text-[16px] font-semibold text-white shadow-[0_8px_18px_-10px_rgb(4_120_87/0.9)] hover:bg-emerald-800">✓ I&apos;m happy with the words</button>
          )) : null}
        {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
      </footer>
    </div>
  );
}

function Block({ m, canWrite, rewriteSince, facing, wordLimit, onOpen, onHers }: {
  m: Moment; canWrite: boolean; rewriteSince: string; facing: number; wordLimit: number; onOpen: () => void; onHers: (pageId: string) => void;
}) {
  const page = wordPage(m);
  const w = usePageWords(page, canWrite);
  const box = useRef<HTMLTextAreaElement>(null);
  const suggestion = teamSuggestion(page, rewriteSince);
  const choosing = !!suggestion && w.text.trim() !== suggestion && w.text.trim() === (page.text_final || "").trim() && w.saved === (page.text_final || "").trim();
  const count = countWords(w.text), total = count + facing, over = total > wordLimit;
  const pick = (value: string, again: boolean) => w.start(async () => { if (await w.save(value, again)) onHers(page.page_id); });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [w.text]);

  return (
    <li className="grid grid-cols-1 gap-x-8 gap-y-1 border-b border-[#efe6d4] py-5 last:border-0 md:grid-cols-[5.5rem_1fr]">
      <div className="flex items-baseline justify-between gap-3 md:block md:pt-2.5 md:text-right">
        <button type="button" onClick={onOpen} title="Open this page with its picture" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a3957b] hover:text-orange-700">{m.label}</button>
        {count > 0 && <p className={`text-[11px] md:mt-1 ${over ? "font-semibold text-amber-700" : "text-[#b3a892]"}`}>{count} words</p>}
      </div>
      <div className="min-w-0">
        <textarea ref={box} value={w.text} onChange={(e) => w.setText(e.target.value)} disabled={!canWrite} rows={1} spellCheck
          aria-label={`The words on ${m.label.toLowerCase()}`} placeholder={canWrite ? "No words on this page. Tap to add some." : "No words on this page."}
          className="w-full resize-none overflow-hidden rounded-lg border border-dashed border-transparent bg-transparent p-2 font-serif text-[19px] leading-relaxed text-[var(--ink)] outline-none transition placeholder:text-[15px] placeholder:italic placeholder:text-[#b3a892] hover:border-[#d8ccb4] focus:border-orange-300 focus:bg-white disabled:opacity-100" />
        {over && <p className="px-2 text-xs font-semibold text-amber-700">{total} words on these two facing pages. About {wordLimit} fit.</p>}
        {choosing && (
          <div className="mt-2 rounded-xl bg-white p-3 ring-2 ring-violet-300">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-violet-700">New words from the team</p>
            <p className="mt-1 whitespace-pre-line font-serif text-[17px] leading-relaxed">{suggestion}</p>
            {canWrite && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={w.pending} onClick={() => { w.setText(suggestion); pick(suggestion, false); }} className="min-h-10 rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">✓ Use the new words</button>
                <button type="button" disabled={w.pending} onClick={() => pick(w.text, true)} className="min-h-10 rounded-full bg-black/5 px-4 text-sm font-semibold disabled:opacity-50">Keep my words</button>
              </div>
            )}
          </div>
        )}
        <p className="flex min-h-5 flex-wrap items-center gap-x-3 px-2 text-xs text-[#8d826f]">
          {w.pending ? "Saving…" : w.note}
          {!w.hers && count > 0 && !w.pending && (
            <>
              <span className="text-amber-800">The team&apos;s draft</span>
              {canWrite && <button type="button" onClick={() => pick(w.text, false)} className="font-semibold text-emerald-800 underline">✓ Use these words</button>}
            </>
          )}
        </p>
      </div>
    </li>
  );
}
