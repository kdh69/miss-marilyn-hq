"use client";
import { useState, useTransition } from "react";
import { setAccountLink } from "@/app/actions";

export type OurPage = { name: string; what: string; icon: string; accountId: string; link: string; signIn: string; status: string };

/**
 * The business's own pages as big tiles: tap one and it opens (the profile itself once its link is
 * saved, otherwise the site's sign-in). "Add the link" saves the page's address for next time.
 */
export function OurPages({ pages, canWrite }: { pages: OurPage[]; canWrite: boolean }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {pages.map((p) => <Tile key={p.name} p={p} canWrite={canWrite} />)}
    </ul>
  );
}

function Tile({ p, canWrite }: { p: OurPage; canWrite: boolean }) {
  const [link, setLink] = useState(p.link);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(p.link);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const href = link || p.signIn;
  const save = () => start(async () => {
    const r = await setAccountLink(p.accountId, draft).catch(() => ({ ok: false, error: "Couldn't reach the panel. Try again." }));
    if (r.ok) { setLink(draft.trim()); setEditing(false); setMsg(""); } else setMsg(r.error ?? "Didn't save");
  });
  return (
    <li className="glass flex flex-col gap-3 rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2a211d] text-[15px] font-semibold text-white">{p.icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold">{p.name}</span>
          <span className="block text-sm text-[var(--quiet)]">{p.what}</span>
        </span>
      </div>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center rounded-full bg-orange-500 px-5 text-[15px] font-semibold text-white shadow-sm hover:bg-orange-400">
          {link ? `Open our ${p.name}` : `Open ${p.name}`} ↗
        </a>
      ) : <p className="text-sm text-[var(--quiet)]">Not set up yet.</p>}
      {!link && p.accountId && <p className="-mt-1 text-xs text-[var(--quiet)]">{p.status === "done" ? "Opens the sign-in page until our page's address is saved." : "Not set up yet: this opens the site to make the account."}</p>}
      {canWrite && p.accountId && (editing ? (
        <div className="flex flex-col gap-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="url" placeholder={`https://… our ${p.name} page`} autoFocus
            className="min-h-11 rounded-full border border-black/10 bg-white px-4 text-[15px] outline-none focus:border-orange-400" />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={save} className="min-h-10 rounded-full bg-[var(--ink)] px-4 text-sm font-semibold text-white disabled:opacity-40">{pending ? "Saving…" : "Save"}</button>
            <button type="button" onClick={() => { setEditing(false); setDraft(link); }} className="min-h-10 rounded-full bg-black/5 px-4 text-sm">Cancel</button>
          </div>
          {msg && <p className="text-sm text-red-700">{msg}</p>}
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="self-start text-sm text-[var(--quiet)] underline">{link ? "Change the link" : "Add our page's link"}</button>
      ))}
    </li>
  );
}
