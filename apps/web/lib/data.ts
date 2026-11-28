import "server-only";
import { unstable_cache } from "next/cache";
import { Core, type Row } from "@mm/core";
import { CHANNEL, CONTENT_TYPE, STAGE_TRACK, TASK_STATUS, TASK_TYPE, askPage, askParts, bookNumber, hasWords, noteText, stageOfType } from "./labels";
import { layoutBook } from "./layout";
import { sample } from "./sample";

const TABS = ["tasks", "assets", "products", "skus", "listings", "content", "plans", "mom_queue", "pages", "requests", "research", "canon", "accounts", "costs", "transactions", "log", "config"] as const;
type Tab = (typeof TABS)[number];
export type Snapshot = Record<Tab, Row[]> & { _sample?: boolean };

/** One Sheet read per minute across all visitors (spec §9b: 60-second cache). */
export const getSnapshot = unstable_cache(
  async (): Promise<Snapshot> => {
    if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON || !process.env.MM_CORE_SHEET_ID) return sample();
    const core = await Core.load([...TABS]);
    return Object.fromEntries(TABS.map((t) => [t, core.rows(t)])) as unknown as Snapshot;
  },
  ["mm-core-snapshot"],
  { revalidate: 60, tags: ["mm-core-snapshot"] },
);

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
/** Today in New York (YYYY-MM-DD), the day posts are scheduled by; `plus` days ahead. */
export const nyDay = (plus = 0) => new Date(Date.now() + plus * 864e5).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export const STAGES = ["story_draft", "art_page", "art_cover", "interior_layout", "cover_wrap", "kdp_packet"];

const OPEN = (t: Row) => !["done", "cancelled"].includes(t.status);

/** Rough book progress: share of the production chain that's done. */
export function bookProgress(s: Snapshot, productId: string) {
  const tasks = s.tasks.filter((t) => t.product_id === productId && t.status !== "cancelled");
  if (!tasks.length) return { pct: 0, stage: "Not started" };
  const done = tasks.filter((t) => t.status === "done").length;
  const current = tasks.find((t) => t.status !== "done");
  return { pct: Math.round((done / tasks.length) * 100), stage: current ? current.title : "Complete" };
}

/** Where a book is on the Story → Art → Layout → Publish → On sale track, in plain words. */
export function bookStage(s: Snapshot, productId: string) {
  const product = s.products.find((p) => p.product_id === productId);
  const tasks = s.tasks.filter((t) => t.product_id === productId && t.status !== "cancelled");
  const pages = s.pages.filter((p) => p.product_id === productId && hasWords(p));
  const yours = pages.filter((p) => p.text_final).length;
  const stageOf = (type: string) => STAGE_TRACK.findIndex((st) => st.types.includes(type));
  // Only work that belongs to a step moves a book along (a photo request, say, doesn't).
  const stepped = tasks.filter((t) => stageOf(t.task_type) >= 0);
  const open = tasks.filter(OPEN);
  const openStepped = stepped.filter(OPEN);
  const live = product?.status === "live" || s.listings.some((l) => l.sku.startsWith(productId) && l.status === "live");
  // The step the book is on: the earliest step with open work. Nothing open: the step after the
  // last finished one. On sale: past every step.
  const last = STAGE_TRACK.length;
  const index = live ? last : openStepped.length ? Math.min(...openStepped.map((t) => stageOf(t.task_type))) : stepped.length ? Math.min(last - 1, Math.max(...stepped.map((t) => stageOf(t.task_type))) + 1) : 0;
  const waitingOnYou = tasks.filter((t) => t.status === "awaiting_mom");
  const working = open.filter((t) => !["awaiting_mom", "todo"].includes(t.status)).sort((a, b) => stageOf(a.task_type) - stageOf(b.task_type));
  const queued = open.filter((t) => t.status === "todo");
  const name = (t: Row) => TASK_TYPE[t.task_type] ?? t.title;
  const now = live ? "On sale." : working.length ? `${name(working[0])}: ${(TASK_STATUS[working[0].status] ?? working[0].status).toLowerCase()}.` : waitingOnYou.length ? "Waiting on you." : queued.length ? `${name(queued[0])} is next in line.` : tasks.length ? "All done." : "Not started yet.";
  const waiting = waitingOnYou.length ? waitingOnYou.map(name).join(", ") : pages.length && yours < pages.length ? `${pages.length - yours} page${pages.length - yours > 1 ? "s" : ""} still in the draft's words` : "";
  const next = queued.length ? name(queued[0]) : STAGE_TRACK[index + 1]?.label ?? "";
  const done = tasks.filter((t) => t.status === "done").length;
  return { index, key: STAGE_TRACK[index]?.key ?? "done", label: STAGE_TRACK[index]?.label ?? "On sale", now, waiting, next, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, pages: pages.length, yours };
}

export type NeedsYouItem =
  | { kind: "approve"; id: string; productId: string; title: string; item: Row; href: string }
  | { kind: "question"; id: string; productId: string; title: string; request: Row; href: string };

/** The page where this ask is done: its step's page for that book, else the book itself. */
export function stepHref(s: Snapshot, taskId: string, productId: string) {
  const st = stageOfType(s.tasks.find((t) => t.task_id === taskId)?.task_type);
  return st && productId ? `${st.href}?book=${productId}` : productId ? `/books/${productId}` : "/";
}

/** Everything waiting on the person looking: approvals in mom_queue and unanswered questions to them. */
export function needsYou(s: Snapshot, view: string | null): NeedsYouItem[] {
  if (view !== "mom" && view !== "kyle") return []; // family: read-only, nothing waits on them
  const taskProduct = (taskId: string) => s.tasks.find((t) => t.task_id === taskId)?.product_id ?? "";
  // A card whose task was cancelled or finished closes on the backend's next run; it never shows
  // meanwhile. The marketing plan is Kyle's to approve (11-28); every other card, posts included, is Clara's.
  const cardFor = (m: Row) => (s.tasks.find((t) => t.task_id === m.task_id)?.task_type === "marketing_plan" ? "kyle" : "mom");
  const approvals: NeedsYouItem[] = view === "mom" || view === "kyle"
    ? s.mom_queue.filter((m) => !m.answer && !m.processed_at && cardFor(m) === view && OPEN(s.tasks.find((t) => t.task_id === m.task_id) ?? { status: "done" })).map((m) => ({ kind: "approve", id: m.item_id, productId: taskProduct(m.task_id), title: m.summary, item: m, href: stepHref(s, m.task_id, taskProduct(m.task_id)) }))
    : [];
  // A question about a book opens on the page it is about (the cover for the whole book), where she answers it.
  const questions: NeedsYouItem[] = s.requests
    .filter((r) => r.to === view && !r.reply && !["done", "wont_do"].includes(r.status))
    .map((r) => ({ kind: "question", id: r.request_id, productId: r.product_id, title: askParts(r.body, askPage(r)).title, request: r, href: r.product_id ? (view === "mom" ? `/script?book=${r.product_id}&page=${askPage(r) || "cover"}` : `/books/${r.product_id}`) : "/" }));
  return [...approvals, ...questions];
}

/**
 * What the Words & pictures studio needs about a book besides its pages: the front cover and
 * whether she has said yes to it, the team's open questions (each on its page), her own notes the
 * team hasn't finished, and the asks her last button answers.
 */
export function studioData(s: Snapshot, productId: string, view: string | null) {
  const coverAsset = latestAsset(s, productId, ["cover_art"]);
  const open = s.mom_queue.filter((m) => !m.answer && !m.processed_at && OPEN(s.tasks.find((t) => t.task_id === m.task_id) ?? { status: "done" }));
  const tasksOf = (type: string) => new Set(s.tasks.filter((t) => t.product_id === productId && t.task_type === type).map((t) => t.task_id));
  const story = tasksOf("story_draft"), coverArt = tasksOf("art_cover");
  const coverNotes = s.requests.filter((r) => r.product_id === productId && r.page_number === "cover" && /^Cover approv(ed|al withdrawn)/.test(r.body)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const lastCover = coverNotes[coverNotes.length - 1];
  const coverOk = !!lastCover && lastCover.body.startsWith(COVER_APPROVED) && lastCover.created_at >= (coverAsset?.created_at ?? "");
  return {
    cover: { artId: driveId(coverAsset?.file_url), approved: coverOk, askId: open.find((m) => coverArt.has(m.task_id))?.item_id ?? "" },
    asks: needsYou(s, view).flatMap((n) => n.kind === "question" && n.productId === productId
      ? [{ id: n.id, page: askPage(n.request) || "cover", ...askParts(n.request.body, askPage(n.request)) }] : []),
    notes: s.requests
      .filter((r) => r.product_id === productId && ["mom", "kyle"].includes(r.from) && r.kind === "change" && r.page_number && !["done", "wont_do"].includes(r.status))
      .map((r) => ({ id: r.request_id, page: r.page_number, text: noteText(r.body), at: r.created_at })),
    scriptAskIds: open.filter((m) => story.has(m.task_id)).map((m) => m.item_id),
  };
}

/**
 * A book's pages laid out for print (lib/layout.ts): the proof, or with `final` only Clara's words.
 * The photo page uses the newest photo filed for the book's last page, once Clara picks one.
 */
export function bookLayout(s: Snapshot, productId: string, final = false) {
  const product = s.products.find((p) => p.product_id === productId) ?? ({} as Row);
  const pages = bookPages(s, productId);
  const photo = bookPhoto(s, productId);
  const year = (s.tasks.find((t) => t.product_id === productId && t.task_type === "interior_layout")?.due_date || nyDay()).slice(0, 4);
  return layoutBook(pages, product, { final, photoId: driveId(photo?.file_url), year, series: bookNumber(product).replace(" · ", ", ") });
}

/** The newest real photo filed for a book's last page (Meet the Real Miss Marilyn), if any. */
export function bookPhoto(s: Snapshot, productId: string) {
  const last = String(Math.max(0, ...s.pages.filter((p) => p.product_id === productId).map((p) => Number(p.page_number))));
  return [...s.assets].reverse().find((a) => a.product_id === productId && a.asset_type === "photo" && a.page_number === last && a.status !== "superseded");
}

/** The note the panel writes when she says yes to the front cover; a newer cover clears it. */
export const COVER_APPROVED = "Cover approved";

export const bookTitle = (s: Snapshot, productId: string) => s.products.find((p) => p.product_id === productId)?.title ?? productId;

/** `finish` is set only for things the panel may close with a tick: a Done-type ask, or an account the viewer owns. */
export type TodoItem = { id: string; when: string; what: string; where: string; href: string; finish?: { kind: "item" | "account"; id: string } };

/** Clara's to-do list: approvals, questions, her own accounts, this week's posts. Sorted by date, undated last. */
export function todoList(s: Snapshot, view: string | null): TodoItem[] {
  if (view !== "mom" && view !== "kyle") return [];
  const items: TodoItem[] = [];
  for (const n of needsYou(s, view)) {
    const due = n.kind === "approve" ? s.tasks.find((t) => t.task_id === n.item.task_id)?.due_date ?? "" : n.request.created_at.slice(0, 10);
    // Approvals and publish asks need the real button (they can spend or publish); only Done-type asks get a tick.
    const finish = n.kind === "approve" && ["photos", "rewrite"].includes(n.item.item_type) ? { kind: "item" as const, id: n.id } : undefined;
    items.push({ id: n.id, when: due, what: n.title, where: n.productId ? bookTitle(s, n.productId) : "The business", href: n.href, finish });
  }
  const mine = view === "mom" ? "clara" : "kyle";
  for (const a of s.accounts.filter((a) => ["todo", "in_progress", "waiting"].includes(a.status) && a.owner.toLowerCase().includes(mine) && a.phase === "now")) {
    items.push({ id: a.account_id, when: "", what: `Set up ${a.service}`, where: "Accounts", href: view === "mom" ? "/todo#accounts" : "/system#accounts", finish: { kind: "account", id: a.account_id } });
  }
  const posted = marks(s);
  for (const c of postsBetween(s, nyDay(), nyDay(6)).filter((c) => ["approved", "scheduled"].includes(c.status) && !posted.has(c.content_id))) {
    items.push({ id: c.content_id, when: c.scheduled_for.slice(0, 10), what: `Post: ${c.hook || CONTENT_TYPE[c.content_type] || c.content_type}`, where: CHANNEL[c.channel] ?? c.channel, href: "/social" });
  }
  return items.sort((a, b) => (a.when || "9999").localeCompare(b.when || "9999"));
}

export function greeting() {
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** When the backend last ran, from the log. */
export function lastTick(s: Snapshot) {
  return [...s.log].reverse().find((l) => l.actor === "backend")?.ts ?? "";
}

export function spendToday(s: Snapshot) {
  const d = today();
  const sum = (cat: string) => s.costs.filter((c) => c.date === d && c.category === cat).reduce((a, c) => a + (Number(c.amount_usd) || 0), 0);
  const cap = Number(s.config.find((c) => c.key === "daily_bot_cap_usd")?.value || 15);
  return { bots: sum("ai_credits"), qc: sum("qc_api"), cap };
}

/** Drive file ID from any Drive/Docs URL, for the /api/asset proxy. */
export const driveId = (url = "") => url.match(/[-\w]{25,}/)?.[0] ?? "";

/** Pages of one book, with the latest art URL resolved from assets. */
export function bookPages(s: Snapshot, productId: string) {
  const assets = new Map(s.assets.map((a) => [a.asset_id, a]));
  const latestArt = new Map<string, Row>();
  for (const a of s.assets) {
    if (a.product_id === productId && a.asset_type === "page_art" && a.status !== "superseded") latestArt.set(a.page_number, a);
  }
  return s.pages
    .filter((p) => p.product_id === productId)
    .sort((a, b) => Number(a.page_number) - Number(b.page_number))
    .map((p) => {
      const art = assets.get(p.art_asset_id) ?? latestArt.get(p.page_number);
      return { ...p, art_id: driveId(art?.file_url), art_at: art?.created_at ?? "", art_file: art?.file_name ?? "", text: p.text_final || p.text_draft } as Row;
    });
}

/** Books that aren't retired, in series order, paused ones last. */
export const activeBooks = (s: Snapshot) =>
  s.products
    .filter((p) => p.status !== "retired")
    .sort((a, b) => Number(a.status === "paused") - Number(b.status === "paused") || (Number(a.series_no) || 99) - (Number(b.series_no) || 99));

/** Books the team is working on: active and not paused. */
export const workingBooks = (s: Snapshot) => activeBooks(s).filter((p) => p.status !== "paused");

/** The task of a step for a book: the open one if any, else the latest. */
export function stepTask(s: Snapshot, productId: string, key: string) {
  const types = STAGE_TRACK.find((st) => st.key === key)?.types ?? [];
  const ts = s.tasks.filter((t) => t.product_id === productId && types.includes(t.task_type) && t.status !== "cancelled");
  return ts.find((t) => OPEN(t)) ?? ts[ts.length - 1];
}

/** Clara's open ask (mom_queue) for a step of a book, if there is one. */
export function stepAsk(s: Snapshot, productId: string, key: string) {
  const types = STAGE_TRACK.find((st) => st.key === key)?.types ?? [];
  const ids = new Set(s.tasks.filter((t) => t.product_id === productId && types.includes(t.task_type) && OPEN(t)).map((t) => t.task_id));
  return s.mom_queue.find((m) => ids.has(m.task_id) && !m.answer && !m.processed_at);
}

/** Latest file of some types for a book (cover art, interior PDF…), from assets. */
export function latestAsset(s: Snapshot, productId: string, types: string[]) {
  return [...s.assets].reverse().find((a) => a.product_id === productId && types.includes(a.asset_type) && a.status !== "superseded");
}

/**
 * What Clara does next on each book, in her words, and where she does it. One line per book,
 * following the steps: approve what's waiting, else keep making the script hers, else see what's new.
 */
export function upNext(s: Snapshot) {
  // Pages that are ready to look at (they have a picture) but Clara hasn't approved yet.
  const unapproved = (id: string, what: "picture" | "layout") => {
    const ok = pageApprovals(s, id, what);
    return bookPages(s, id).filter((p) => p.art_id && !ok[p.page_number]).length;
  };
  const done = marks(s);
  // Paused books don't get an "Up next" line.
  return workingBooks(s).map((p) => {
    const id = p.product_id;
    const st = bookStage(s, id);
    const pages = s.pages.filter((x) => x.product_id === id).sort((a, b) => Number(a.page_number) - Number(b.page_number));
    const draftOnly = pages.find((x) => hasWords(x) && !x.text_final);
    const ask = (key: string) => stepAsk(s, id, key);
    const at = (key: string) => `${STAGE_TRACK.find((x) => x.key === key)!.href}?book=${id}`;
    const toPost = bookListings(s, id).find((l) => l.status === "approved" && !done.has(l.listing_id));
    let line: { step: string; text: string; href: string; mine: boolean };
    if (ask("review")) line = { step: "Review", text: "Read the finished book and give the final OK", href: at("review"), mine: true };
    else if (ask("build")) line = { step: "Build", text: "Look over the layout and approve it", href: at("build"), mine: true };
    else if (ask("art")) line = { step: "Pages", text: "Approve the cover", href: at("art"), mine: true };
    else if (ask("script")) line = { step: "Pages", text: "Read the book page by page, fix any words, then approve them", href: at("script"), mine: true };
    else if (st.key === "script" && draftOnly) line = { step: "Pages", text: `Make the words yours — page ${draftOnly.page_number} is next`, href: at("script"), mine: true };
    else if (st.key === "art" && unapproved(id, "picture")) line = { step: "Pages", text: `Approve ${unapproved(id, "picture")} picture${unapproved(id, "picture") > 1 ? "s" : ""}`, href: at("art"), mine: true };
    else if (st.key === "build" && unapproved(id, "layout")) line = { step: "Build", text: `Look over ${unapproved(id, "layout")} finished page${unapproved(id, "layout") > 1 ? "s" : ""}`, href: at("build"), mine: true };
    else if (ask("launch") && s.tasks.find((t) => t.task_id === ask("launch")!.task_id)?.task_type === "social_batch") line = { step: "Social", text: "Check the next week's posts", href: `/social?book=${id}`, mine: true };
    else if (toPost) line = { step: "Launch", text: `Put it up on ${CHANNEL[toPost.channel] ?? toPost.channel} — the copy is ready to paste`, href: at("launch"), mine: true };
    else if (st.key === "review") line = { step: "Review", text: "Read the whole book, start to finish", href: at("review"), mine: true };
    else if (st.key === "idea") line = { step: "Idea", text: "The team is planning it", href: "/ideas", mine: false };
    else if (st.key === "done") line = { step: "Done", text: "On sale", href: `/books/${id}`, mine: false };
    else line = { step: st.label, text: st.now.replace(/\.$/, ""), href: at(st.key), mine: false };
    return { id, title: p.title, index: st.index, ...line };
  });
}

const APPROVED: Record<"picture" | "layout", string> = { picture: "Picture approved for page", layout: "Layout approved for page" };
const WITHDRAWN: Record<"picture" | "layout", string> = { picture: "Picture approval withdrawn for page", layout: "Layout approval withdrawn for page" };

/**
 * Pages Clara approved, per kind: the picture (Illustrations) or the finished page (Building).
 * An approval is a done note in `requests` ("Layout approved for page 3."). It only counts if it's
 * newer than what it approved: the picture for a picture; the picture, her words and the latest
 * interior PDF for a layout — so she always signs off on what's there now.
 */
export function pageApprovals(s: Snapshot, productId: string, what: "picture" | "layout"): Record<string, string> {
  const pages = new Map(bookPages(s, productId).map((p) => [p.page_number, p]));
  const layoutAt = what === "layout" ? latestAsset(s, productId, ["interior_pdf"])?.created_at ?? "" : "";
  const out: Record<string, string> = {};
  // Her Undo writes a "withdrawn" note; an approval only counts if it's newer than the last one.
  const withdrawn: Record<string, string> = {};
  for (const r of s.requests) if (r.product_id === productId && r.page_number && r.body.startsWith(WITHDRAWN[what]) && r.created_at > (withdrawn[r.page_number] ?? "")) withdrawn[r.page_number] = r.created_at;
  for (const r of s.requests) {
    if (r.product_id !== productId || !r.page_number || !r.body.startsWith(APPROVED[what])) continue;
    if (withdrawn[r.page_number] && r.created_at <= withdrawn[r.page_number]) continue;
    const p = pages.get(r.page_number);
    if (!p?.art_id) continue;
    const since = [p.art_at, what === "layout" ? p.text_final_at : "", layoutAt].filter(Boolean).sort().pop() ?? "";
    if (since && r.created_at < since) continue;
    if (!out[r.page_number] || r.created_at > out[r.page_number]) out[r.page_number] = r.created_at;
  }
  return out;
}

// ---------- Launch and Social ----------

/** The platforms the Social page plans and posts for. */
export const SOCIAL = ["INSTAGRAM", "FACEBOOK", "PINTEREST", "TIKTOK"];

/** "Posted C-0012 <link>" / "Live L-0003 <link>": the note the panel writes when Clara marks one. */
const MARK = /^(Posted|Live) (\S+)(?: (\S+))?/;

/** Clara's posted / live marks by content or listing ID, so pages show them before the backend's next tick. */
export function marks(s: Snapshot) {
  const out = new Map<string, { link: string; at: string }>();
  for (const r of s.requests) {
    const m = r.kind === "note" ? r.body.match(MARK) : null;
    if (m) out.set(m[2], { link: m[3] ?? "", at: r.created_at });
  }
  return out;
}

/** A book's store listings, Amazon first, leaving out retired ones. */
export function bookListings(s: Snapshot, productId: string) {
  const skus = new Set(s.skus.filter((k) => k.product_id === productId).map((k) => k.sku));
  const rank = (ch: string) => ["KDP", "ETSY"].indexOf(ch) + 1 || 9;
  return s.listings
    .filter((l) => (skus.has(l.sku) || l.sku.startsWith(productId)) && l.status !== "retired" && !SOCIAL.includes(l.channel))
    .sort((a, b) => rank(a.channel) - rank(b.channel));
}

/** A book's marketing plan: the approved rows, else the newest draft, in the Marketer's order. */
export function bookPlan(s: Snapshot, productId: string) {
  const rows = s.plans.filter((p) => p.product_id === productId && p.status !== "retired");
  const approved = rows.filter((p) => p.status === "approved");
  const latest = rows[rows.length - 1]?.task_id;
  const pick = approved.length ? approved : rows.filter((p) => p.task_id === latest);
  return { approved: approved.length > 0, rows: [...pick].sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0)) };
}

/**
 * The team's posts waiting for Clara's OK, one week's batch per open social_batch card, and what she
 * has said about each post so far: "Post approved C-0012." or "Change for post C-0012: …" notes.
 */
export function postsToCheck(s: Snapshot, productId?: string) {
  const open = s.mom_queue.filter((m) => !m.answer && !m.processed_at);
  return s.tasks
    .filter((t) => t.task_type === "social_batch" && t.status === "awaiting_mom" && (!productId || t.product_id === productId))
    .flatMap((t) => {
      const card = open.find((m) => m.task_id === t.task_id);
      if (!card) return [];
      const posts = s.content.filter((c) => c.task_id === t.task_id && c.status !== "killed").sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for));
      const said: Record<string, { ok: boolean; note: string }> = {};
      for (const r of s.requests.filter((r) => r.product_id === t.product_id && r.created_at >= card.requested_at)) {
        const ok = r.body.match(/^Post approved (\S+?)\.?$/), change = r.body.match(/^Change for post (\S+?): ([\s\S]*)$/);
        if (ok) said[ok[1]] = { ok: true, note: "" };
        if (change && r.status !== "wont_do") said[change[1]] = { ok: false, note: change[2] };
        if (/^Post approval withdrawn (\S+?)\.?$/.test(r.body)) delete said[r.body.match(/^Post approval withdrawn (\S+?)\.?$/)![1]];
      }
      return [{ task: t, card, posts, said }];
    });
}

/** Social posts scheduled from `from` to `to` (New York days, inclusive), not killed, in posting order. */
export function postsBetween(s: Snapshot, from: string, to: string, productId?: string) {
  return s.content
    .filter((c) => SOCIAL.includes(c.channel) && c.status !== "killed" && (!productId || c.product_id === productId))
    .filter((c) => c.scheduled_for.slice(0, 10) >= from && c.scheduled_for.slice(0, 10) <= to)
    .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for) || SOCIAL.indexOf(a.channel) - SOCIAL.indexOf(b.channel));
}

/** The picture or video a post uses: its first asset that has a Drive file. */
export function postMedia(s: Snapshot, c: Row) {
  const ids = (c.asset_ids ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const a = ids.map((id) => s.assets.find((x) => x.asset_id === id)).find((x) => x?.file_url);
  return a ? { id: driveId(a.file_url), video: a.asset_type === "social_video" || /\.(mp4|mov)$/i.test(a.file_name), name: a.file_name || a.asset_id } : undefined;
}
