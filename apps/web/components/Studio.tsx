"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { answerItem, approveCover, approvePage, approveWords, replyRequest, restorePageText, sendMessage, unanswerItem, undoReply, withdrawApproval, withdrawMessage } from "@/app/actions";
import { bookMoments, teamSuggestion, type Moment } from "@/lib/spreads";
import { Filmstrip, Lightbox, OpenBook, Pic, TurnButton, type Thumb } from "./book";
import { Manuscript } from "./Manuscript";
import { countWords, usePageWords } from "./usePageWords";

type Page = Record<string, string>;
export type Ask = { id: string; page: string; title: string; detail: string };
export type Note = { id: string; page: string; text: string; at: string };
export type Cover = { artId: string; approved: boolean; askId: string };
type Mode = "pages" | "script" | "pictures";
/** What the last tap did, in her words, and how to take it back (server first, then what's on screen). */
export type Done = { label: string; undo: () => Promise<boolean>; revert?: () => void };
/** Runs undo steps in order; false at the first one that fails. */
const steps = async (fns: (() => Promise<{ ok: boolean }>)[]) => { for (const f of fns) if (!(await f().catch(() => FAIL)).ok) return false; return true; };
type Stop =
  | { kind: "cover"; key: string; label: string }
  | { kind: "page"; key: string; label: string; m: Moment }
  | { kind: "end"; key: string; label: string };
/** ask: something on it waits on her. todo: not looked at yet. done: checked. "": nothing to check yet. */
type State = "ask" | "todo" | "done" | "";

const words = (p: Page) => (p.text_final || p.text_draft || "").trim();
/** The page of a moment whose words print: a two-page picture has its words on one page only. */
export const wordPage = (m: Moment) => m.pages.find((p) => words(p)) ?? m.pages[0];
const FAIL = { ok: false, error: "" };
const TRY_AGAIN = "That didn't save. Check the connection and tap again.";

const MODES: [Mode, string][] = [["pages", "Edit pages"], ["script", "Script"], ["pictures", "Pictures"]];

/**
 * Words & pictures: where a book gets written. Three ways to work on the same book.
 *   Edit pages: one page at a time in the open book, words on the left and the picture on the
 *     right, starting at the front cover. Two buttons: Looks good, or Something's wrong.
 *   Script: only the words, every page down one sheet. Where a new book starts, before any pictures.
 *   Pictures: every picture at once. Tap one to open its page.
 * A question from the team sits on the page it is about and her two buttons answer it.
 */
export function Studio({ productId, title, author, pages, approved, cover, asks, notes, scriptAskIds, rewriteSince = "", wordLimit, canWrite, start, startMode }: {
  productId: string; title: string; author: string; pages: Page[]; approved: Record<string, string>; cover: Cover; asks: Ask[]; notes: Note[];
  /** Her open "the story is ready" asks; her last button answers all of them. */
  scriptAskIds: string[];
  /** When the open story rewrite started; its new drafts are offered on pages that are already hers. */
  rewriteSince?: string;
  /** About how many words two facing pages hold. */
  wordLimit: number; canWrite: boolean;
  /** Where to open: a page number or "cover" (from a link on Home). */
  start?: string; startMode?: string;
}) {
  const router = useRouter();
  const moments = useMemo(() => bookMoments(pages), [pages]);
  const stops = useMemo<Stop[]>(() => [
    { kind: "cover", key: "cover", label: "Cover" },
    ...moments.map((m) => ({ kind: "page" as const, key: m.key, label: m.label, m })),
    { kind: "end", key: "end", label: "Finish" },
  ], [moments]);

  // What she has done since the page loaded, on top of what the Sheet already says.
  const [ok, setOk] = useState<Record<string, boolean>>(() => ({ ...Object.fromEntries(Object.keys(approved).map((k) => [k, true])), cover: cover.approved }));
  const [hers, setHers] = useState<Record<string, boolean>>({});
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState("");
  // The bar at the bottom after every tap: what happened, and Undo for a few seconds.
  const [last, setLast] = useState<(Done & { at: number; id: number }) | null>(null);
  const [undoing, setUndoing] = useState(false);

  const stopOfAsk = useCallback((a: Ask) => stops.find((s) => s.kind === "page" && s.m.pages.some((p) => p.page_number === a.page))?.key ?? "cover", [stops]);
  const asksOn = (s: Stop) => asks.filter((a) => !answered[a.id] && stopOfAsk(a) === s.key);
  const notesOn = (s: Stop) => notes.filter((n) => (s.kind === "cover" ? n.page === "cover" : s.kind === "page" && s.m.pages.some((p) => p.page_number === n.page)));
  const stateOf = (s: Stop): State => {
    if (s.kind === "end") return "";
    if (asksOn(s).length) return "ask";
    if (s.kind === "cover") return !cover.artId ? "" : ok.cover ? "done" : "todo";
    const w = wordPage(s.m);
    const wordsOk = !words(w) || !!w.text_final || !!hers[w.page_id];
    const pics = s.m.pages.filter((p) => p.art_id);
    if (teamSuggestion(w, rewriteSince) && !hers[w.page_id]) return "ask";
    if (!pics.length) return wordsOk ? "" : "todo";
    return wordsOk && pics.every((p) => ok[p.page_number]) ? "done" : "todo";
  };
  const left = stops.filter((s) => ["ask", "todo"].includes(stateOf(s)));

  const [mode, setMode] = useState<Mode>(() => (MODES.some(([m]) => m === startMode) ? (startMode as Mode) : pages.some((p) => p.art_id) || cover.artId ? "pages" : "script"));
  const [i, setI] = useState(() => {
    const wanted = start ? stops.findIndex((s) => s.key === start || (s.kind === "page" && s.m.pages.some((p) => p.page_number === start))) : -1;
    if (wanted >= 0) return wanted;
    const next = stops.findIndex((s) => ["ask", "todo"].includes(stateOf(s)));
    return next >= 0 ? next : stops.length - 1;
  });
  const stop = stops[Math.min(i, stops.length - 1)];
  const stage = useRef<HTMLDivElement>(null);

  // Turning the page never jumps the screen. Only if the book has scrolled out of sight (a phone,
  // after reading down the page) is it brought back to the top of the book, not the top of the site.
  const show = useCallback((k: number) => {
    setI(Math.min(stops.length - 1, Math.max(0, k)));
    requestAnimationFrame(() => {
      const el = stage.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.7) el.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }, [stops.length]);
  const go = useCallback((d: number) => show(i + d), [i, show]);

  useEffect(() => {
    if (mode !== "pages") return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, go]);

  // The address keeps the page she's on, so a refresh or the back button returns to it.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("book", productId);
    url.searchParams.set("page", stop.kind === "page" ? stop.m.pages[0].page_number : stop.key);
    if (mode === "pages") url.searchParams.delete("view"); else url.searchParams.set("view", mode);
    window.history.replaceState(null, "", url);
  }, [productId, stop, mode]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!last || undoing) return;
    const t = setTimeout(() => setLast(null), 9000);
    return () => clearTimeout(t);
  }, [last, undoing]);
  /** After a tap: say what happened, offer Undo, and stay or move on. */
  const did = (d: Done, at: number) => { setLast({ ...d, at, id: Date.now() }); router.refresh(); };
  const takeBack = async () => {
    if (!last) return;
    setUndoing(true);
    const ok = await last.undo();
    setUndoing(false);
    if (ok) { last.revert?.(); show(last.at); setLast(null); setToast("Undone ✓"); router.refresh(); }
    else { setLast(null); setToast("Couldn't undo that. The team may already have it; send them a note."); }
  };

  const thumbs: Thumb[] = stops.map((s) => s.kind === "cover" ? { key: s.key, label: "Cover", ids: [cover.artId], state: stateOf(s) }
    : s.kind === "end" ? { key: s.key, label: "Finish", ids: [], icon: left.length ? "⚑" : "✓" }
    : { key: s.key, label: s.m.spread ? `${s.m.pages[0].page_number}–${s.m.pages[1].page_number}` : s.m.pages[0].page_number, ids: s.m.pages.map((p) => p.art_id), wide: s.m.spread, state: stateOf(s) });
  const nav = { prev: () => go(-1), next: () => go(1), canPrev: i > 0, canNext: i < stops.length - 1 };
  const afterAnswer = (ids: string[]) => setAnswered((a) => ({ ...a, ...Object.fromEntries(ids.map((id) => [id, true])) }));
  /** Words on the page that faces this one, so the count can warn before the team has to ask. */
  const facingWords = (m: Moment) => {
    if (m.spread) return 0;
    const n = Number(m.pages[0].page_number);
    const other = pages.find((p) => Number(p.page_number) === (n % 2 === 0 ? n + 1 : n - 1));
    return other ? countWords(words(other)) : 0;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div role="tablist" aria-label="How to work on the book" className="flex gap-1 rounded-full bg-[#efe7d8] p-1">
          {MODES.map(([m, label]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`min-h-10 rounded-full px-4 text-sm transition md:px-5 ${mode === m ? "bg-white font-semibold text-[var(--ink)] shadow-sm" : "text-[var(--quiet)] hover:text-[var(--ink)]"}`}>{label}</button>
          ))}
        </div>
        <p aria-live="polite" className="text-sm text-[var(--quiet)]">
          {toast ? <span className="font-semibold text-emerald-700">{toast}</span>
            : left.length ? <>{left.length} {left.length > 1 ? "pages" : "page"} to look at</> : pages.length ? "Every page is checked" : ""}
        </p>
      </div>

      {mode === "script" && (
        <Manuscript productId={productId} title={title} moments={moments} canWrite={canWrite} rewriteSince={rewriteSince} scriptAskIds={scriptAskIds} wordLimit={wordLimit}
          facingWords={facingWords} onHers={(id) => setHers((h) => ({ ...h, [id]: true }))} onOpen={(key) => { setMode("pages"); show(stops.findIndex((s) => s.key === key)); }}
          onApproved={(d) => did(d, i)} />
      )}

      {mode === "pictures" && (
        <Gallery stops={stops} cover={cover} stateOf={stateOf} picsOk={ok} onOpen={(k) => { setMode("pages"); show(k); }} />
      )}

      {mode === "pages" && (
        <div ref={stage} className="mx-auto flex w-full scroll-mt-20 flex-col gap-3" style={{ maxWidth: "max(34rem, calc((100vh - 21rem) * 2 + 8rem))" }}>
          <div className="flex items-center justify-between gap-3 md:justify-center">
            <TurnButton dir="prev" onClick={nav.prev} disabled={!nav.canPrev} className="md:hidden" />
            <p className="text-center font-serif text-lg font-semibold">
              {stop.kind === "cover" ? "The front cover" : stop.kind === "end" ? "The end" : stop.label}
              {stop.kind === "page" && <span className="ml-2 font-sans text-sm font-normal text-[var(--quiet)]">of {pages.length}</span>}
              {stateOf(stop) === "done" && <span className="ml-2 rounded-full bg-emerald-600/10 px-2 py-0.5 align-middle font-sans text-xs font-semibold text-emerald-700">✓ Checked</span>}
            </p>
            <TurnButton dir="next" onClick={nav.next} disabled={!nav.canNext} className="md:hidden" />
          </div>

          {stop.kind === "page" && (
            <PageStop key={`${stop.key}-${wordPage(stop.m).updated_at ?? ""}`} productId={productId} m={stop.m} canWrite={canWrite} checked={stateOf(stop) === "done"} rewriteSince={rewriteSince} approvedPics={ok}
              asks={asksOn(stop)} notes={notesOn(stop)} nav={nav} facing={facingWords(stop.m)} wordLimit={wordLimit}
              onDone={(pics, pageId, askIds, d) => {
                setOk((o) => ({ ...o, ...Object.fromEntries(pics.map((n) => [n, true])) }));
                setHers((h) => ({ ...h, [pageId]: true }));
                afterAnswer(askIds);
                did({ ...d, revert: () => {
                  setOk((o) => ({ ...o, ...Object.fromEntries(pics.map((n) => [n, false])) }));
                  setHers((h) => ({ ...h, [pageId]: false }));
                  setAnswered((a) => ({ ...a, ...Object.fromEntries(askIds.map((id) => [id, false])) }));
                } }, i);
                go(1);
              }}
              onSent={(askIds, d) => { afterAnswer(askIds); did({ ...d, revert: () => setAnswered((a) => ({ ...a, ...Object.fromEntries(askIds.map((id) => [id, false])) })) }, i); go(1); }} />
          )}
          {stop.kind === "cover" && (
            <CoverStop productId={productId} title={title} author={author} cover={{ ...cover, approved: !!ok.cover }} canWrite={canWrite} asks={asksOn(stop)} notes={notesOn(stop)} nav={nav}
              onDone={(askIds, d) => { setOk((o) => ({ ...o, cover: true })); afterAnswer(askIds); did({ ...d, revert: () => { setOk((o) => ({ ...o, cover: cover.approved })); setAnswered((a) => ({ ...a, ...Object.fromEntries(askIds.map((id) => [id, false])) })); } }, i); go(1); }}
              onSent={(askIds, d) => { afterAnswer(askIds); did({ ...d, revert: () => setAnswered((a) => ({ ...a, ...Object.fromEntries(askIds.map((id) => [id, false])) })) }, i); go(1); }} />
          )}
          {stop.kind === "end" && (
            <EndStop productId={productId} left={left} canWrite={canWrite} nav={nav} scriptAsks={scriptAskIds.length}
              drafts={moments.map(wordPage).filter((p) => words(p) && !p.text_final && !hers[p.page_id]).map((p) => p.page_number)}
              onOpen={(key) => show(stops.findIndex((s) => s.key === key))} onApproved={(d) => did(d, i)} />
          )}

          <Filmstrip thumbs={thumbs} current={i} onPick={show} />
        </div>
      )}

      {last && (
        <div role="status" className="fixed inset-x-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-full bg-[#221c1a] py-2 pl-5 pr-2 text-white shadow-[0_16px_32px_-12px_rgb(0_0_0/0.6)] md:bottom-6">
          <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-sm font-bold">✓</span>
          <span className="min-w-0 flex-1 truncate text-[15px]">{last.label}</span>
          <button type="button" onClick={takeBack} disabled={undoing} className="min-h-10 shrink-0 rounded-full bg-white/15 px-4 text-[15px] font-semibold hover:bg-white/25 disabled:opacity-50">{undoing ? "Undoing…" : "Undo"}</button>
        </div>
      )}
    </div>
  );
}

type Nav = { prev: () => void; next: () => void; canPrev: boolean; canNext: boolean };

/** A question from the team, on the page it is about. */
function TeamAsk({ a }: { a: Ask }) {
  return (
    <div className="rounded-xl border border-amber-300/70 bg-[#fff6d6] p-3 shadow-[0_6px_14px_-10px_rgb(120_80_0/0.6)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-800">The team asks</p>
      <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[var(--ink)]">{a.title}</p>
      {a.detail && <p className="mt-1 text-sm leading-snug text-[#5d5340]">{a.detail}</p>}
    </div>
  );
}

/** Her own notes on this page that the team hasn't finished yet, so she can see they landed. */
function HerNotes({ notes }: { notes: Note[] }) {
  if (!notes.length) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs text-[#7a6f5c]">
      {notes.slice(-2).map((n) => <li key={n.id}><span className="font-semibold">You asked:</span> “{n.text}” <span className="whitespace-nowrap">· the team is on it</span></li>)}
    </ul>
  );
}

/** The two big buttons under the book, and the box that opens when something's wrong. */
function Actions({ canWrite, pending, yes, onYes, no, onNo, asking, askLabel, askHint, what, setWhat, onSend, onCancel, msg, extra }: {
  canWrite: boolean; pending: boolean; yes: string; onYes: () => void; no: string; onNo: () => void;
  asking: boolean; askLabel: string; askHint: string; what: string; setWhat: (v: string) => void; onSend: () => void; onCancel: () => void; msg: string; extra?: ReactNode;
}) {
  if (!canWrite) return <p className="py-3 text-center text-sm text-[var(--quiet)]">You&apos;re looking at this book. Only Clara and Kyle can change it.</p>;
  return (
    <div className="sticky bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-20 mx-auto w-full max-w-xl rounded-[26px] bg-white/85 p-2 shadow-[0_10px_30px_-18px_rgb(60_40_20/0.6)] ring-1 ring-black/5 backdrop-blur md:static md:bg-transparent md:p-0 md:shadow-none md:ring-0 md:backdrop-blur-none">
      {asking ? (
        <div className="flex flex-col gap-2 md:rounded-[22px] md:bg-white md:p-3 md:shadow-[0_10px_30px_-18px_rgb(60_40_20/0.6)] md:ring-1 md:ring-black/5">
          <label htmlFor="studio-what" className="px-1 text-[15px] font-semibold">{askLabel}</label>
          <textarea id="studio-what" value={what} onChange={(e) => setWhat(e.target.value)} rows={3} autoFocus placeholder={askHint}
            className="w-full resize-none rounded-xl border border-black/10 bg-white p-3 text-[16px] leading-relaxed outline-none focus:border-orange-400" />
          <div className="flex gap-2">
            <button type="button" disabled={pending || !what.trim()} onClick={onSend} className="min-h-12 flex-1 rounded-full bg-[var(--ink)] px-5 text-[15px] font-semibold text-white disabled:opacity-40">{pending ? "Sending…" : "Send to the team"}</button>
            <button type="button" onClick={onCancel} className="min-h-12 rounded-full bg-black/5 px-5 text-[15px]">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:gap-3">
          <button type="button" disabled={pending} onClick={onYes} className="min-h-14 rounded-full bg-emerald-700 px-2 text-[15px] font-semibold leading-tight text-white shadow-[0_8px_18px_-10px_rgb(4_120_87/0.9)] transition hover:bg-emerald-800 disabled:opacity-50 md:px-4 md:text-[16px]">{pending ? "Saving…" : yes}</button>
          <button type="button" disabled={pending} onClick={onNo} className="min-h-14 rounded-full bg-white px-2 text-[15px] font-semibold leading-tight text-[var(--ink)] shadow-sm ring-1 ring-black/10 transition hover:bg-orange-50 disabled:opacity-50 md:px-4 md:text-[16px]">{no}</button>
        </div>
      )}
      {extra}
      {msg && <p role="alert" className="mt-2 text-center text-sm text-red-700">{msg}</p>}
    </div>
  );
}

function PageStop({ productId, m, canWrite, checked, rewriteSince, approvedPics, asks, notes, nav, facing, wordLimit, onDone, onSent }: {
  productId: string; m: Moment; canWrite: boolean; checked: boolean; rewriteSince: string; approvedPics: Record<string, boolean>; asks: Ask[]; notes: Note[]; nav: Nav;
  facing: number; wordLimit: number;
  onDone: (approvedPages: string[], pageId: string, askIds: string[], d: Done) => void; onSent: (askIds: string[], d: Done) => void;
}) {
  const page = wordPage(m);
  const w = usePageWords(page, canWrite);
  const [msg, setMsg] = useState("");
  const [asking, setAsking] = useState(false);
  const [what, setWhat] = useState("");
  const [zoom, setZoom] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const where = m.spread ? `pages ${m.pages[0].page_number}–${m.pages[1].page_number}` : `page ${page.page_number}`;
  // The team rewrote this page after she made it hers: she chooses, nothing is swapped in on its own.
  const suggestion = teamSuggestion(page, rewriteSince);
  const choosing = !!suggestion && w.text.trim() !== suggestion && w.text.trim() === (page.text_final || "").trim() && w.saved === (page.text_final || "").trim();
  const count = countWords(w.text), total = count + facing, over = total > wordLimit;
  const drawn = m.pages.filter((p) => p.art_id);

  // The box grows with the words; the page around it keeps its size.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [w.text]);

  const looksGood = (value = w.text, again = false, answer = "Looks good.") => start(async () => {
    setMsg("");
    const before = w.saved; // her words on file before this tap ("" = the team's draft)
    if (!(await w.save(value, again))) { setMsg(TRY_AGAIN); return; }
    const newPics = drawn.filter((p) => !approvedPics[p.page_number]).map((p) => p.page_number);
    for (const n of newPics) {
      const r = await approvePage(productId, n, "picture").catch(() => FAIL);
      if (!r.ok) { setMsg(TRY_AGAIN); return; }
    }
    for (const a of asks) {
      const r = await replyRequest(a.id, answer).catch(() => FAIL);
      if (!r.ok) { setMsg(TRY_AGAIN); return; }
    }
    const wordsChanged = value.trim() !== before;
    onDone(drawn.map((p) => p.page_number), page.page_id, asks.map((a) => a.id), {
      label: `${where[0].toUpperCase()}${where.slice(1)}: ${wordsChanged ? "your words saved" : "checked"}${newPics.length ? ", picture approved" : ""}`,
      undo: () => steps([
        ...(wordsChanged ? [() => restorePageText(page.page_id, before)] : []),
        ...newPics.map((n) => () => withdrawApproval(productId, n)),
        ...asks.map((a) => () => undoReply(a.id)),
      ]),
    });
  });

  // With a question open on the page, what she types is her answer to it; otherwise it's a change for the team.
  const send = () => start(async () => {
    const ask = asks[0];
    const r: { ok: boolean; id?: string } = ask
      ? await replyRequest(ask.id, what.trim()).catch(() => FAIL)
      : await sendMessage({ kind: "change", productId, pageNumber: m.pages[0].page_number, body: `Change for ${where}: ${what.trim()}` }).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    setWhat(""); setAsking(false);
    onSent(ask ? [ask.id] : [], {
      label: ask ? "Your answer went to the team" : "Your note went to the team",
      undo: () => (ask ? undoReply(ask.id) : r.id ? withdrawMessage(r.id) : Promise.resolve(FAIL)).then((x) => x.ok),
    });
  });

  return (
    <>
      {asks.length > 0 && <div className="flex flex-col gap-2 md:hidden">{asks.map((a) => <TeamAsk key={a.id} a={a} />)}</div>}
      <OpenBook {...nav} onSwipe fold={m.spread ? 32 : 50} crease={m.spread ? 66 : 50}
        left={
          <div className="flex h-full flex-col gap-3 p-5 md:p-[7%]">
            <div className="hidden flex-col gap-3 md:flex">{asks.map((a) => <TeamAsk key={a.id} a={a} />)}</div>
            <div className="flex flex-1 flex-col justify-center">
              <textarea ref={box} value={w.text} onChange={(e) => { w.setText(e.target.value); setMsg(""); }} disabled={!canWrite} rows={2} spellCheck
                aria-label={`The words on ${where}`} placeholder={canWrite ? "No words on this page. Tap here to add some." : "No words on this page."}
                className={`w-full resize-none overflow-hidden rounded-lg border border-dashed border-transparent bg-transparent p-2 font-serif leading-relaxed text-[var(--ink)] outline-none transition placeholder:text-base placeholder:italic placeholder:text-[#a89c86] hover:border-[#d8ccb4] focus:border-orange-300 focus:bg-white/70 disabled:opacity-100 ${m.spread ? "text-[18px]" : "text-[20px]"}`} />
              {choosing && (
                <div className="mt-3 rounded-xl bg-white/85 p-3 ring-2 ring-violet-300">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-violet-700">New words from the team</p>
                  <p className="mt-1 whitespace-pre-line font-serif text-[17px] leading-relaxed">{suggestion}</p>
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <HerNotes notes={notes} />
              <p className="flex flex-wrap items-center justify-between gap-x-3 px-1 text-xs text-[#8d826f]">
                <span>{!canWrite ? "" : w.pending ? "Saving…" : w.note || (w.hers ? "Your words. Tap them to change them." : count ? "The team's draft. Change anything, or tap Looks good to make it yours." : "")}</span>
                {count > 0 && <span className={over ? "font-semibold text-amber-700" : ""}>{over ? `${total} words on these two pages. About ${wordLimit} fit.` : `${count} words`}</span>}
              </p>
            </div>
          </div>
        }
        right={drawn.length ? (
          <button type="button" onClick={() => setZoom(true)} aria-label="See the picture large" className="flex h-full w-full cursor-zoom-in items-center">
            {m.spread
              ? <span className="grid w-full grid-cols-2">{m.pages.map((p) => <Pic key={p.page_id} id={p.art_id} className="aspect-square w-full" />)}</span>
              : <Pic id={m.pages[0].art_id} className="aspect-square w-full md:aspect-auto md:h-full" />}
          </button>
        ) : (
          <PictureIdea productId={productId} page={m.pages[0].page_number} where={where} plan={page.art_brief ?? ""} canWrite={canWrite} onSent={(d) => onSent([], d)} />
        )} />
      {zoom && <Lightbox ids={drawn.map((p) => p.art_id)} onClose={() => setZoom(false)} />}

      <Actions canWrite={canWrite} pending={pending} msg={msg}
        yes={choosing ? "✓ Use the new words" : checked && !w.changed ? "✓ Looks good · next" : "✓ Looks good"}
        onYes={() => (choosing ? (w.setText(suggestion), looksGood(suggestion, false, "Used the new words.")) : looksGood())}
        no={choosing ? "Keep my words" : asks.length ? "Answer the team" : "Something's wrong"}
        onNo={() => (choosing ? looksGood(w.text, true, "Kept my words.") : setAsking(true))}
        asking={asking} askLabel={asks.length ? asks[0].title : `What should change on ${where}?`} askHint={asks.length ? "Type your answer…" : "Anything: the words, the picture, who's in it…"}
        what={what} setWhat={setWhat} onSend={send} onCancel={() => setAsking(false)}
        extra={choosing && !asking ? <button type="button" disabled={pending} onClick={() => setAsking(true)} className="mt-1 min-h-10 w-full text-sm text-[var(--quiet)] underline">Something&apos;s wrong</button> : undefined} />
    </>
  );
}

function CoverStop({ productId, title, author, cover, canWrite, asks, notes, nav, onDone, onSent }: {
  productId: string; title: string; author: string; cover: Cover; canWrite: boolean; asks: Ask[]; notes: Note[]; nav: Nav;
  onDone: (askIds: string[], d: Done) => void; onSent: (askIds: string[], d: Done) => void;
}) {
  const [msg, setMsg] = useState("");
  const [asking, setAsking] = useState(false);
  const [what, setWhat] = useState("");
  const [zoom, setZoom] = useState(false);
  const [pending, start] = useTransition();

  const looksGood = () => start(async () => {
    setMsg("");
    const approving = !!cover.artId && !cover.approved;
    const todo: (() => Promise<{ ok: boolean }>)[] = [];
    if (approving) todo.push(() => approveCover(productId));
    if (cover.askId) todo.push(() => answerItem(cover.askId, "Approve"));
    for (const a of asks) todo.push(() => replyRequest(a.id, "Looks good."));
    if (!(await steps(todo))) { setMsg(TRY_AGAIN); return; }
    onDone(asks.map((a) => a.id), {
      label: approving ? "Front cover approved" : "Front cover checked",
      undo: () => steps([
        ...(approving ? [() => withdrawApproval(productId, "cover")] : []),
        ...(cover.askId ? [() => unanswerItem(cover.askId)] : []),
        ...asks.map((a) => () => undoReply(a.id)),
      ]),
    });
  });

  const send = () => start(async () => {
    const text = what.trim();
    const ask = asks[0];
    const r: { ok: boolean; id?: string } = ask ? await replyRequest(ask.id, text).catch(() => FAIL)
      : cover.askId ? await answerItem(cover.askId, "Changes", text).catch(() => FAIL)
      : await sendMessage({ kind: "change", productId, pageNumber: "cover", body: `Change for the front cover: ${text}` }).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    setWhat(""); setAsking(false);
    onSent(ask ? [ask.id] : [], {
      label: ask ? "Your answer went to the team" : "Your note went to the team",
      undo: () => (ask ? undoReply(ask.id) : cover.askId ? unanswerItem(cover.askId) : r.id ? withdrawMessage(r.id) : Promise.resolve(FAIL)).then((x) => x.ok),
    });
  });

  return (
    <>
      {asks.length > 0 && <div className="flex flex-col gap-2 md:hidden">{asks.map((a) => <TeamAsk key={a.id} a={a} />)}</div>}
      <OpenBook {...nav} onSwipe
        left={
          <div className="flex h-full flex-col gap-3 p-5 md:p-[7%]">
            <div className="hidden flex-col gap-3 md:flex">{asks.map((a) => <TeamAsk key={a.id} a={a} />)}</div>
            <div className="flex flex-1 flex-col justify-center text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a3957b]">The front cover</p>
              <p className="mt-2 font-serif text-[26px] font-semibold leading-tight">{title}</p>
              {author && <p className="mt-2 font-serif text-[15px] italic text-[#7a6f5c]">by {author}</p>}
              <p className="mt-4 text-sm text-[#8d826f]">{!cover.artId ? "The cover hasn't been drawn yet." : cover.approved ? "You said yes to this cover." : "This is the cover sketch. Is it the one?"}</p>
            </div>
            <HerNotes notes={notes} />
          </div>
        }
        right={
          <button type="button" onClick={() => cover.artId && setZoom(true)} aria-label="See the cover large" className={`flex h-full w-full items-center ${cover.artId ? "cursor-zoom-in" : "cursor-default"}`}>
            <Pic id={cover.artId} waiting="The cover is coming" className="aspect-square w-full md:aspect-auto md:h-full" />
          </button>
        } />
      {zoom && <Lightbox ids={[cover.artId]} onClose={() => setZoom(false)} />}
      {(cover.artId || asks.length > 0) ? (
        <Actions canWrite={canWrite} pending={pending} msg={msg} yes={cover.approved && !asks.length ? "✓ Looks good · next" : "✓ Looks good"} onYes={looksGood}
          no={asks.length ? "Answer the team" : "Something's wrong"} onNo={() => setAsking(true)}
          asking={asking} askLabel={asks.length ? asks[0].title : "What should change on the front cover?"} askHint={asks.length ? "Type your answer…" : "Anything: the picture, the title, the colours…"}
          what={what} setWhat={setWhat} onSend={send} onCancel={() => setAsking(false)} />
      ) : <p className="py-3 text-center text-sm text-[var(--quiet)]">Nothing to check here yet. Turn the page to start reading.</p>}
    </>
  );
}

function EndStop({ productId, left, drafts, scriptAsks, canWrite, nav, onOpen, onApproved }: {
  productId: string; left: Stop[]; drafts: string[]; scriptAsks: number; canWrite: boolean; nav: Nav; onOpen: (key: string) => void; onApproved: (d: Done) => void;
}) {
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  const approve = () => start(async () => {
    const r: { ok: boolean; ids?: string[] } = await approveWords(productId).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    setSent(true); setSure(false);
    onApproved({ label: "The words went to the team as final", undo: async () => { const ok = await steps((r.ids ?? []).map((id) => () => unanswerItem(id))); if (ok) setSent(false); return ok; } });
  });
  return (
    <OpenBook {...nav} onSwipe
      left={
        <div className="flex h-full flex-col justify-center gap-3 p-6 text-center md:p-[9%]">
          <p className="font-serif text-[30px] font-semibold">The end</p>
          {left.length ? (
            <>
              <p className="text-[15px] text-[#5d5340]">{left.length} {left.length > 1 ? "pages still need" : "page still needs"} a look:</p>
              <div className="flex flex-wrap justify-center gap-2">
                {left.map((s) => <button key={s.key} type="button" onClick={() => onOpen(s.key)} className="min-h-10 rounded-full bg-white px-4 text-sm font-semibold text-orange-800 shadow-sm ring-1 ring-orange-200 hover:bg-orange-50">{s.label}</button>)}
              </div>
            </>
          ) : <p className="text-[15px] text-[#5d5340]">You&apos;ve been through every page.</p>}
        </div>
      }
      right={
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-white/40 p-6 text-center md:p-[9%]">
          {sent ? <p className="text-[17px] font-semibold text-emerald-800">Thank you. The team takes it from here.</p>
            : scriptAsks > 0 && canWrite ? (
              <>
                {sure ? (
                  <>
                    <p className="text-[15px] font-semibold text-[#3f362c]">This tells the team your words are final. Ready?</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button type="button" disabled={pending} onClick={approve} className="min-h-12 rounded-full bg-emerald-700 px-6 text-[15px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{pending ? "Saving…" : "Yes, they're final"}</button>
                      <button type="button" disabled={pending} onClick={() => setSure(false)} className="min-h-12 rounded-full bg-white px-6 text-[15px] font-semibold ring-1 ring-black/10">Not yet</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-[15px] text-[#5d5340]">When the words are the way you want them:</p>
                    <button type="button" disabled={pending} onClick={() => setSure(true)} className="min-h-14 rounded-full bg-emerald-700 px-7 text-[16px] font-semibold text-white shadow-[0_8px_18px_-10px_rgb(4_120_87/0.9)] hover:bg-emerald-800 disabled:opacity-50">✓ I&apos;m happy with the words</button>
                  </>
                )}
                {drafts.length > 0 && <p className="text-xs text-amber-800">Page{drafts.length > 1 ? "s" : ""} {drafts.join(", ")} {drafts.length > 1 ? "are" : "is"} still the team&apos;s draft. Only your words get printed.</p>}
              </>
            ) : <p className="text-[15px] text-[#5d5340]">{left.length ? "Tap a page to finish it. Everything you've done so far is saved." : "Nothing else to do here. The team is working on the rest."}</p>}
          <Link href={`/review?book=${productId}`} className="mt-1 text-sm font-semibold text-orange-800 underline">Read the book cover to cover →</Link>
          {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
        </div>
      } />
  );
}

/** Every picture at once, the cover first. Tap one to open its page. */
function Gallery({ stops, cover, stateOf, picsOk, onOpen }: { stops: Stop[]; cover: Cover; stateOf: (s: Stop) => State; picsOk: Record<string, boolean>; onOpen: (k: number) => void }) {
  const chip = (drawn: boolean, approved: boolean, ask: boolean) =>
    !drawn ? <span className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] text-[var(--quiet)]">Being drawn</span>
      : ask ? <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-semibold text-white">Waiting on you</span>
      : approved ? <span className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">✓ Approved</span>
      : <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[11px] font-semibold text-orange-800">Needs a look</span>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {stops.map((s, k) => {
        if (s.kind === "end") return null;
        const ids = s.kind === "cover" ? [cover.artId] : s.m.pages.map((p) => p.art_id);
        const drawn = ids.some(Boolean);
        const approved = s.kind === "cover" ? !!picsOk.cover : s.m.pages.filter((p) => p.art_id).every((p) => picsOk[p.page_number]);
        const wide = s.kind === "page" && s.m.spread;
        return (
          <button key={s.key} type="button" onClick={() => onOpen(k)} aria-label={s.label}
            className={`group overflow-hidden rounded-2xl bg-white text-left shadow-[0_10px_24px_-18px_rgb(60_40_20/0.7)] ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:ring-orange-300 ${wide ? "col-span-2" : ""}`}>
            <span className={`grid ${wide ? "grid-cols-2" : ""}`}>{ids.map((id, n) => <Pic key={n} id={id} className="aspect-square w-full" />)}</span>
            <span className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-sm font-semibold">{s.kind === "cover" ? "Front cover" : s.label}</span>
              {chip(drawn, approved, stateOf(s) === "ask")}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * A page with no picture yet (a new book): the right page is where she says what the picture
 * should show, in her own words. It goes to the team as a picture note for that page (they write
 * it into the picture plan), and she can take it back with Undo.
 */
function PictureIdea({ productId, page, where, plan, canWrite, onSent }: {
  productId: string; page: string; where: string; plan: string; canWrite: boolean; onSent: (d: Done) => void;
}) {
  const [idea, setIdea] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  // The team's plan, without its notes to the artist (canon ids, text zones): just the scene.
  const scene = plan.replace(/\([^)]*\)/g, "").split(/(?<=\.)\s/)[0]?.trim() ?? "";
  const send = () => start(async () => {
    const r: { ok: boolean; id?: string } = await sendMessage({ kind: "change", productId, pageNumber: page, body: `Picture idea for ${where}: ${idea.trim()}` }).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    setIdea("");
    onSent({ label: "Your picture idea went to the team", undo: () => (r.id ? withdrawMessage(r.id) : Promise.resolve(FAIL)).then((x) => x.ok) });
  });
  return (
    <div className="flex h-full min-h-64 flex-col justify-center gap-3 bg-[#f3ebdc] p-5 md:p-[7%]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#a3957b]">No picture yet</p>
      {scene && !/^NO TEXT/i.test(plan) && <p className="font-serif text-[15px] italic leading-snug text-[#7a6f5c]">The team plans: {scene}</p>}
      {canWrite ? (
        <>
          <label htmlFor={`idea-${page}`} className="text-[15px] font-semibold text-[#3f362c]">What should the picture show?</label>
          <textarea id={`idea-${page}`} value={idea} onChange={(e) => { setIdea(e.target.value); setMsg(""); }} rows={3}
            placeholder="e.g. Miss Marilyn waving from the plane window, Grandma waving back"
            className="w-full resize-none rounded-xl border border-black/10 bg-white/90 p-3 text-[16px] leading-relaxed outline-none focus:border-orange-400" />
          <button type="button" disabled={pending || !idea.trim()} onClick={send} className="min-h-11 self-start rounded-full bg-[var(--ink)] px-5 text-[15px] font-semibold text-white disabled:opacity-40">{pending ? "Sending…" : "Send to the artist"}</button>
          {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
        </>
      ) : <p className="text-sm text-[#8d826f]">Being drawn.</p>}
    </div>
  );
}
