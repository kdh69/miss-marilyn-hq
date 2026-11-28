"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { savePageText } from "@/app/actions";

type Page = Record<string, string>;

/**
 * The words on one page while she works on them. Typing saves on its own two seconds after she
 * stops, and again if she leaves the page sooner, so a quick turn of the page never drops a
 * change. The team's draft sitting in the box is never saved as hers until she says so.
 */
export function usePageWords(page: Page, canWrite: boolean) {
  const first = (page.text_final || page.text_draft || "").trim();
  const [text, setText] = useState(first);
  const [saved, setSaved] = useState((page.text_final || "").trim());
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const changed = text.trim() !== (saved || first);
  const latest = useRef({ text, saved, changed, sending: "" });
  latest.current.text = text;
  latest.current.saved = saved;
  latest.current.changed = changed;

  /** Put `value` on file as her words. `again` re-saves words that are already hers (keeping them over the team's rewrite). */
  const save = useCallback(async (value?: string, again = false) => {
    const v = (value ?? latest.current.text).trim();
    if (!v) return true;
    if (v === latest.current.saved && !again) return true;
    latest.current.sending = v;
    const r = await savePageText(page.page_id, v).catch(() => ({ ok: false, error: "" }));
    latest.current.sending = "";
    if (r.ok) { setSaved(v); setNote("Saved"); } else setNote(r.error || "Didn't save. Check the connection and try again.");
    return r.ok;
  }, [page.page_id]);

  useEffect(() => {
    if (!canWrite || !changed || !text.trim()) return;
    const t = setTimeout(() => start(async () => { await save(text); }), 2000);
    return () => clearTimeout(t);
  }, [text, changed, canWrite, save]);

  useEffect(() => () => {
    const l = latest.current, v = l.text.trim();
    if (canWrite && l.changed && v && v !== l.saved && v !== l.sending) void savePageText(page.page_id, v);
  }, [canWrite, page.page_id]);

  return { text, setText: (v: string) => { setText(v); setNote(""); }, saved, hers: !!saved, changed, note, setNote, pending, start, save };
}

/** How many words are in a piece of text. */
export const countWords = (t = "") => (t.trim().match(/\S+/g) ?? []).length;
