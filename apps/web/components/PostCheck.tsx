"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { answerItem, approvePost, sendMessage, unanswerItem, withdrawMessage, withdrawPostApproval } from "@/app/actions";
import { CHANNEL, CONTENT_TYPE } from "@/lib/labels";
import { Lightbox, Pic, TurnButton } from "./book";

type Row = Record<string, string>;
type Said = Record<string, { ok: boolean; note: string }>;
const FAIL = { ok: false, error: "" };
const TRY_AGAIN = "That didn't save. Check the connection and tap again.";
const day = (iso = "") => (iso ? new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" }) : "");

/**
 * The team's week of posts, checked the way Clara checks a book: one post at a time, the picture and
 * the words as they'll go out, two big buttons, and Undo. When every post has her answer, the week
 * goes back to the team on its own: approved if she liked them all, otherwise with her notes.
 */
export function PostCheck({ productId, bookTitle, cardId, posts, said: saidAtLoad, media, canWrite }: {
  productId: string; bookTitle: string; cardId: string; posts: Row[]; said: Said; media: Record<string, string>; canWrite: boolean;
}) {
  const router = useRouter();
  const [said, setSaid] = useState<Said>(saidAtLoad);
  const [i, setI] = useState(() => Math.max(0, posts.findIndex((p) => !saidAtLoad[p.content_id])));
  const [asking, setAsking] = useState(false);
  const [what, setWhat] = useState("");
  const [msg, setMsg] = useState("");
  const [zoom, setZoom] = useState(false);
  const [sent, setSent] = useState<"" | "approved" | "changes">("");
  const [last, setLast] = useState<{ label: string; undo: () => Promise<boolean>; at: number } | null>(null);
  const [pending, start] = useTransition();
  const p = posts[i];
  const answered = posts.filter((x) => said[x.content_id]).length;

  useEffect(() => {
    if (!last) return;
    const t = setTimeout(() => setLast(null), 9000);
    return () => clearTimeout(t);
  }, [last]);

  /** After her answer on a post: if that was the last one, send the week back to the team. */
  const after = async (next: Said, label: string, undoPost: () => Promise<boolean>) => {
    setSaid(next);
    const all = posts.every((x) => next[x.content_id]);
    let undoWeek = async () => true;
    if (all) {
      const changes = posts.filter((x) => !next[x.content_id].ok);
      const r = changes.length
        ? await answerItem(cardId, "Changes", changes.map((x) => `${CHANNEL[x.channel] ?? x.channel} ${day(x.scheduled_for)} (${x.content_id}): ${next[x.content_id].note}`).join("\n")).catch(() => FAIL)
        : await answerItem(cardId, "Approve").catch(() => FAIL);
      if (!r.ok) { setMsg(TRY_AGAIN); return; }
      setSent(changes.length ? "changes" : "approved");
      undoWeek = async () => (await unanswerItem(cardId).catch(() => FAIL)).ok;
    }
    const at = i;
    setLast({ label: all ? (posts.some((x) => !next[x.content_id].ok) ? "The week went back to the team with your notes" : "The whole week is approved") : label, at, undo: async () => (await undoWeek()) && (await undoPost()) });
    router.refresh();
    if (!all) setI(Math.min(posts.length - 1, posts.findIndex((x, k) => k > i && !next[x.content_id]) >= 0 ? posts.findIndex((x, k) => k > i && !next[x.content_id]) : posts.findIndex((x) => !next[x.content_id])));
  };

  const looksGood = () => start(async () => {
    setMsg("");
    const r = await approvePost(productId, p.content_id).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    await after({ ...said, [p.content_id]: { ok: true, note: "" } }, `${CHANNEL[p.channel] ?? p.channel} post approved`,
      async () => (await withdrawPostApproval(productId, p.content_id).catch(() => FAIL)).ok);
  });

  const send = () => start(async () => {
    setMsg("");
    const note = what.trim();
    const r: { ok: boolean; id?: string } = await sendMessage({ kind: "change", productId, to: "orchestrator", body: `Change for post ${p.content_id}: ${note}` }).catch(() => FAIL);
    if (!r.ok) { setMsg(TRY_AGAIN); return; }
    setWhat(""); setAsking(false);
    await after({ ...said, [p.content_id]: { ok: false, note } }, "Your note on this post went to the team",
      async () => (r.id ? (await withdrawMessage(r.id).catch(() => FAIL)).ok : false));
  });

  const takeBack = () => start(async () => {
    if (!last) return;
    const ok = await last.undo();
    if (ok) {
      const p0 = posts[last.at];
      setSaid((x) => { const n = { ...x }; delete n[p0.content_id]; return n; });
      setSent(""); setI(last.at); setLast(null); router.refresh();
    } else { setLast(null); setMsg("Couldn't undo that. The team may already have it; send them a note."); }
  });

  if (!posts.length) return null;
  const caption = [p.body, p.hashtags].filter(Boolean).join("\n\n");

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-700">Posts to check · {bookTitle}</p>
          <h2 className="font-serif text-2xl font-semibold">{sent === "approved" ? "The week is approved" : sent === "changes" ? "Sent back with your notes" : `Post ${i + 1} of ${posts.length}`}</h2>
        </div>
        <p className="text-sm text-[var(--quiet)]">{answered} of {posts.length} checked</p>
      </div>

      <div className="flex items-center gap-3">
        <TurnButton dir="prev" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} className="hidden md:flex" />
        <article className="book grid flex-1 grid-cols-1 md:grid-cols-2">
          <button type="button" onClick={() => media[p.content_id] && setZoom(true)} className={`relative ${media[p.content_id] ? "cursor-zoom-in" : "cursor-default"}`} aria-label="See the picture large">
            <Pic id={media[p.content_id] ?? ""} waiting="No picture on this post" className="aspect-square w-full md:h-full" />
          </button>
          <div className="flex flex-col gap-3 p-5 md:p-7">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-violet-500/10 px-2.5 py-1 font-semibold text-violet-800">{CHANNEL[p.channel] ?? p.channel}</span>
              <span className="rounded-full bg-black/5 px-2.5 py-1">{CONTENT_TYPE[p.content_type] ?? p.content_type}</span>
              <span className="text-[var(--quiet)]">{day(p.scheduled_for)}</span>
              {said[p.content_id] && <span className={`ml-auto rounded-full px-2.5 py-1 font-semibold ${said[p.content_id].ok ? "bg-emerald-600/10 text-emerald-700" : "bg-amber-500/15 text-amber-800"}`}>{said[p.content_id].ok ? "✓ Looks good" : "You asked for a change"}</span>}
            </div>
            {p.hook && <p className="font-serif text-[20px] font-semibold leading-snug">{p.hook}</p>}
            <p className="whitespace-pre-line text-[16px] leading-relaxed">{caption}</p>
            {p.notes && <p className="rounded-xl bg-orange-500/10 p-3 text-sm text-orange-900"><b>How it goes up:</b> {p.notes}</p>}
            {said[p.content_id] && !said[p.content_id].ok && <p className="text-sm text-amber-800">You said: “{said[p.content_id].note}”</p>}
          </div>
        </article>
        <TurnButton dir="next" onClick={() => setI(Math.min(posts.length - 1, i + 1))} disabled={i === posts.length - 1} className="hidden md:flex" />
      </div>
      {zoom && <Lightbox ids={[media[p.content_id]]} onClose={() => setZoom(false)} />}

      <div className="flex justify-center gap-1.5" aria-hidden>
        {posts.map((x, k) => (
          <button key={x.content_id} type="button" tabIndex={-1} onClick={() => setI(k)}
            className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-orange-500" : said[x.content_id]?.ok ? "w-2 bg-emerald-500" : said[x.content_id] ? "w-2 bg-amber-500" : "w-2 bg-black/15"}`} />
        ))}
      </div>

      {canWrite && !sent && (asking ? (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-2 rounded-[22px] bg-white p-3 shadow-sm ring-1 ring-black/5">
          <label htmlFor="post-what" className="px-1 text-[15px] font-semibold">What should change in this post?</label>
          <textarea id="post-what" value={what} onChange={(e) => setWhat(e.target.value)} rows={3} autoFocus placeholder="The words, the picture, the day…"
            className="w-full resize-none rounded-xl border border-black/10 bg-white p-3 text-[16px] outline-none focus:border-orange-400" />
          <div className="flex gap-2">
            <button type="button" disabled={pending || !what.trim()} onClick={send} className="min-h-12 flex-1 rounded-full bg-[var(--ink)] px-5 text-[15px] font-semibold text-white disabled:opacity-40">{pending ? "Sending…" : "Send to the team"}</button>
            <button type="button" onClick={() => setAsking(false)} className="min-h-12 rounded-full bg-black/5 px-5 text-[15px]">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-3">
          <button type="button" disabled={pending} onClick={looksGood} className="min-h-14 rounded-full bg-emerald-700 px-4 text-[16px] font-semibold text-white shadow-[0_8px_18px_-10px_rgb(4_120_87/0.9)] hover:bg-emerald-800 disabled:opacity-50">{pending ? "Saving…" : "✓ Looks good"}</button>
          <button type="button" disabled={pending} onClick={() => setAsking(true)} className="min-h-14 rounded-full bg-white px-4 text-[16px] font-semibold shadow-sm ring-1 ring-black/10 hover:bg-orange-50 disabled:opacity-50">Something&apos;s wrong</button>
        </div>
      ))}
      {msg && <p role="alert" className="text-center text-sm text-red-700">{msg}</p>}

      {last && (
        <div role="status" className="fixed inset-x-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-full bg-[#221c1a] py-2 pl-5 pr-2 text-white shadow-[0_16px_32px_-12px_rgb(0_0_0/0.6)] md:bottom-6">
          <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-sm font-bold">✓</span>
          <span className="min-w-0 flex-1 truncate text-[15px]">{last.label}</span>
          <button type="button" onClick={takeBack} disabled={pending} className="min-h-10 shrink-0 rounded-full bg-white/15 px-4 text-[15px] font-semibold hover:bg-white/25 disabled:opacity-50">Undo</button>
        </div>
      )}
    </section>
  );
}
