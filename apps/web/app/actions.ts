"use server";
/**
 * Everything the panel can write (spec §9b). Each action re-checks who is signed in.
 * The panel never touches `tasks`: it writes Clara's answers, her page text, her messages
 * and Miss M's Bible (the `canon` tab); the backend and the Orchestrator act on them.
 */
import { revalidateTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { Core, nowIso, startResumableUpload } from "@mm/core";
import { authConfigured, editor, me, type PanelRole } from "@/auth";
import { redirect } from "next/navigation";
import { PREVIEW_COOKIE } from "@/lib/viewer";
import { FAMILY_COOKIE, FAMILY_MAX_AGE, checkFamilyPassword, familyToken } from "@/lib/family";

type Result = { ok: boolean; error?: string };
const NOT_SIGNED_IN: Result = { ok: false, error: "This view is read-only, so changes can't be saved." };
const refresh = () => revalidateTag("mm-core-snapshot");
const stamp = () => nowIso().replace(/\D/g, "").slice(0, 14);

export async function answerItem(itemId: string, answer: "Approve" | "Changes" | "Reject" | "Done", note = ""): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  if (answer === "Changes" && !note.trim()) return { ok: false, error: "Add a note saying what to change." };
  const core = await Core.load(["mom_queue"]);
  const ok = await core.update("mom_queue", itemId, { answer, mom_note: note.trim(), answered_at: nowIso() }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "Someone else just changed this — refresh and try again." };
}

/** A note, change, idea, rule or question — from Clara or Kyle, about the business, a book or a page. */
export async function sendMessage(input: { kind: string; body: string; productId?: string; pageNumber?: string; to?: "mom" | "kyle" | "orchestrator" }): Promise<Result & { id?: string }> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const body = input.body.trim();
  if (!body) return { ok: false, error: "Type a message first." };
  const core = await Core.load(["requests", "config"]);
  const to = input.to ?? (who.role === "mom" ? core.config("requests_default_to") || "kyle" : "orchestrator");
  const now = nowIso();
  const id = `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`;
  await core.append("requests", [{
    request_id: id,
    created_at: now, from: who.role, to, product_id: input.productId ?? "", page_number: input.pageNumber ?? "",
    kind: input.kind, body, status: "new", updated_at: now, updated_by: who.role,
  }]);
  refresh();
  return { ok: true, id };
}

export async function replyRequest(requestId: string, reply: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  if (!reply.trim()) return { ok: false, error: "Type a reply first." };
  const core = await Core.load(["requests"]);
  const ok = await core.update("requests", requestId, { reply: reply.trim(), reply_by: who.role, replied_at: nowIso(), status: "done" }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "That message just changed — refresh and try again." };
}

/** Kyle's triage: forward to the bots, mark seen/done/won't do. */
export async function triageRequest(requestId: string, action: "forward" | "seen" | "done" | "wont_do"): Promise<Result> {
  const who = await me();
  if (who?.role !== "kyle") return { ok: false, error: "Only Kyle can route messages." };
  const core = await Core.load(["requests"]);
  const patch = action === "forward" ? { to: "orchestrator", status: "new" } : { status: action };
  const ok = await core.update("requests", requestId, patch, "kyle");
  refresh();
  return { ok };
}

/**
 * Clara OKs a page's picture (Illustrations) or its finished layout (Building). Recorded as a done
 * note in `requests` (nothing for the team to do), so the panel can show it as approved; a newer
 * picture, newer words or a newer layout file on that page clears it.
 */
export async function approvePage(productId: string, pageNumber: string, what: "picture" | "layout"): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  try {
    const core = await Core.load(["requests"]);
    const now = nowIso();
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`,
      created_at: now, from: who.role, to: "orchestrator", product_id: productId, page_number: pageNumber,
      kind: "note", body: `${what === "layout" ? "Layout" : "Picture"} approved for page ${pageNumber}.`, status: "done", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/**
 * Clara says yes to the front cover on Words & pictures. A done note like a page approval
 * ("Cover approved."), filed under page "cover"; a newer cover picture clears it.
 */
export async function approveCover(productId: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  try {
    const core = await Core.load(["requests"]);
    const now = nowIso();
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`,
      created_at: now, from: who.role, to: "orchestrator", product_id: productId, page_number: "cover",
      kind: "note", body: "Cover approved.", status: "done", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/**
 * "I'm happy with the words": answers every open story ask for the book in one go, so two
 * rewrites waiting at once don't leave her approving the same script twice.
 */
export async function approveWords(productId: string): Promise<Result & { ids?: string[] }> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  try {
    const core = await Core.load(["mom_queue", "tasks"]);
    // Only story tasks still waiting on her: a cancelled rewrite's card closes on its own.
    const story = new Set(core.rows("tasks").filter((t) => t.product_id === productId && t.task_type === "story_draft" && t.status === "awaiting_mom").map((t) => t.task_id));
    const asks = core.rows("mom_queue").filter((m) => story.has(m.task_id) && !m.answer && !m.processed_at);
    let ok = true;
    for (const m of asks) {
      const answer = ["approve", "kdp_publish"].includes(m.item_type) ? "Approve" : "Done";
      ok = (await core.update("mom_queue", m.item_id, { answer, mom_note: "", answered_at: nowIso() }, who.role)) && ok;
    }
    refresh();
    return ok ? { ok, ids: asks.map((m) => m.item_id) } : { ok, error: "Someone else just changed this — refresh and try again." };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

// ---------- Posts (Social): Clara checks the team's week of posts one at a time ----------

/** "Looks good" on one post: a done note, like a picture's approval. */
export async function approvePost(productId: string, contentId: string): Promise<Result> {
  return postNote(productId, `Post approved ${contentId}.`);
}

/** Undo of a post's OK. */
export async function withdrawPostApproval(productId: string, contentId: string): Promise<Result> {
  return postNote(productId, `Post approval withdrawn ${contentId}.`);
}

async function postNote(productId: string, body: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  if (!/^Post (approved|approval withdrawn) [\w-]+\.$/.test(body)) return { ok: false, error: "That post isn't in the Sheet." };
  try {
    const core = await Core.load(["requests"]);
    const now = nowIso();
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`, created_at: now, from: who.role, to: "orchestrator",
      product_id: productId, kind: "note", body, status: "done", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/** The address of one of the business's own pages (an Instagram profile, the Etsy shop): Kyle any, Clara hers. */
export async function setAccountLink(accountId: string, link: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const url = link.trim();
  if (url && !/^https:\/\/\S+$/.test(url)) return { ok: false, error: "Paste the whole address, starting with https://" };
  const core = await Core.load(["accounts"]);
  const row = core.rows("accounts").find((a) => a.account_id === accountId);
  if (!row) return { ok: false, error: "That account isn't in the list." };
  if (who.role !== "kyle" && !row.owner.toLowerCase().includes("clara")) return { ok: false, error: "Only Kyle can change this one." };
  const ok = await core.update("accounts", accountId, { link: url }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "That row just changed — refresh and try again." };
}

// ---------- Undo (Words & pictures): every button there can be taken back for a few seconds ----------

/** Puts a page's words back as they were before her last tap, even to none (the team's draft shows again). */
export async function restorePageText(pageId: string, text: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  try {
    const core = await Core.load(["pages"]);
    const t = text.trim();
    const ok = await core.update("pages", pageId, { text_final: t, text_final_by: t ? who.role : "", text_final_at: t ? nowIso() : "" }, who.role);
    refresh();
    return ok ? { ok } : { ok, error: "That page just changed. Refresh to see it." };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/** Takes back a picture's or the cover's OK: a done note that outranks the approval before it. */
export async function withdrawApproval(productId: string, pageNumber: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  try {
    const core = await Core.load(["requests"]);
    const now = nowIso();
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`,
      created_at: now, from: who.role, to: "orchestrator", product_id: productId, page_number: pageNumber,
      kind: "note", body: pageNumber === "cover" ? "Cover approval withdrawn." : `Picture approval withdrawn for page ${pageNumber}.`, status: "done", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/** Takes back her answer to the team's question; the question is open again. */
export async function undoReply(requestId: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const core = await Core.load(["requests"]);
  const r = core.rows("requests").find((x) => x.request_id === requestId);
  if (!r || r.reply_by !== who.role) return { ok: false, error: "That answer isn't yours to take back." };
  const ok = await core.update("requests", requestId, { reply: "", reply_by: "", replied_at: "", status: "new" }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "The team already picked it up." };
}

/** Takes back a note she just sent, while the team hasn't started on it. */
export async function withdrawMessage(requestId: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const core = await Core.load(["requests"]);
  const r = core.rows("requests").find((x) => x.request_id === requestId);
  if (!r || r.from !== who.role) return { ok: false, error: "That note isn't yours to take back." };
  if (r.status !== "new") return { ok: false, error: "The team already started on it. Send another note instead." };
  const ok = await core.update("requests", requestId, { status: "wont_do" }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "The team already picked it up." };
}

/** Takes back her answer to a card (approve, done), while the backend hasn't acted on it. */
export async function unanswerItem(itemId: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const core = await Core.load(["mom_queue"]);
  const m = core.rows("mom_queue").find((x) => x.item_id === itemId);
  if (!m) return { ok: false, error: "That card is gone." };
  if (m.processed_at) return { ok: false, error: "The team already acted on it. Send them a note instead." };
  const ok = await core.update("mom_queue", itemId, { answer: "", mom_note: "", answered_at: "" }, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "The team already acted on it." };
}

/**
 * Clara posted something (Social) or put a book up for sale (Launch). Recorded as a done note in
 * `requests` ("Posted C-0012 <link>", "Live L-0003 <link>"); the panel shows it at once and the
 * backend marks the content or listings row on its next tick (those columns are backend-only).
 */
export async function markDone(what: "Posted" | "Live", id: string, productId: string, link = ""): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const url = link.trim();
  if (!/^[\w-]+$/.test(id)) return { ok: false, error: "That item isn't in the Sheet." };
  if (url && !/^https?:\/\/\S+$/.test(url)) return { ok: false, error: "That doesn't look like a link. Use the app's Share → Copy link." };
  if (what === "Live" && !url) return { ok: false, error: "Paste the store link first, so the family can find it." };
  try {
    const core = await Core.load(["requests"]);
    const now = nowIso();
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`, created_at: now, from: who.role, to: "orchestrator",
      product_id: productId, kind: "note", body: `${what} ${id}${url ? ` ${url}` : ""}`, status: "done", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/** "Make the next week's posts" / "Write a marketing plan": an ask to the Orchestrator, once per book at a time. */
export async function askMarketing(productId: string, what: "plan" | "posts"): Promise<Result & { note?: string }> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const prefix = what === "plan" ? "Marketing plan:" : "Social idea:";
  try {
    const core = await Core.load(["requests", "products"]);
    const book = core.rows("products").find((p) => p.product_id === productId);
    if (!book) return { ok: false, error: "That book isn't in the Sheet." };
    const open = core.rows("requests").some((r) => r.product_id === productId && r.to === "orchestrator" && r.body.startsWith(prefix) && !["done", "wont_do"].includes(r.status));
    if (open) return { ok: true, note: "Already asked — the team is on it." };
    const now = nowIso();
    const body = what === "plan"
      ? `Marketing plan: ${book.title} (${productId}), asked for from the panel. Create a marketing_plan task for Marketer (rubric marketing_plan).`
      : `Social idea: the next week of posts for ${book.title} (${productId}), asked for from the panel, following its approved marketing plan. One social_batch task for Marketer.`;
    await core.append("requests", [{
      request_id: `Q-${stamp()}-${Math.floor(Math.random() * 90 + 10)}`, created_at: now, from: who.role, to: "orchestrator",
      product_id: productId, kind: "idea", body, status: "new", updated_at: now, updated_by: who.role,
    }]);
    refresh();
    return { ok: true, note: "Asked — the team picks it up on their next run." };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

/** Clara's own words for a page. Stored apart from the AI draft, so the human rewrite is on record. */
export async function savePageText(pageId: string, text: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  if (!text.trim()) return { ok: false, error: "Type some words first." };
  try {
    const core = await Core.load(["pages"]);
    const ok = await core.update("pages", pageId, { text_final: text.trim(), text_final_by: who.role, text_final_at: nowIso() }, who.role);
    refresh();
    return ok ? { ok } : { ok, error: "A bot just updated this page — refresh to see it, then save again." };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet. Your words are still here — tap Save again in a minute." };
  }
}

// ---------- Miss M's Bible (the `canon` tab: how the series always looks) ----------

const CANON_KINDS = ["character", "place", "prop", "moment", "style"];
type CanonInput = { name: string; look: string; notes?: string; kind?: string; referenceIds?: string; retired?: boolean };

function cleanCanon(input: CanonInput): Result & { row?: Record<string, string> } {
  const name = input.name.trim(), look = input.look.trim();
  if (!name) return { ok: false, error: "Give it a name first." };
  if (!look) return { ok: false, error: "Describe how it looks: the team draws it from these words." };
  const row: Record<string, string> = { name, look, notes: (input.notes ?? "").trim() };
  if (input.kind !== undefined) {
    if (!CANON_KINDS.includes(input.kind)) return { ok: false, error: "Pick what kind of thing it is." };
    row.kind = input.kind;
  }
  if (input.referenceIds !== undefined) {
    const ids = input.referenceIds.split(/[\s,]+/).filter(Boolean);
    if (ids.some((id) => !/^[AP]-[\w-]+$/.test(id))) return { ok: false, error: "Pictures are listed by their ID, like A-T0025-40." };
    row.reference_ids = ids.join(", ");
  }
  if (input.retired !== undefined) row.status = input.retired ? "retired" : "active";
  return { ok: true, row };
}

/** Clara (or Kyle) updates an entry. The team reads the new words on its next run. */
export async function saveCanon(canonId: string, input: CanonInput): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const clean = cleanCanon(input);
  if (!clean.row) return clean;
  try {
    const core = await Core.load(["canon"]);
    if (!core.rows("canon").some((c) => c.canon_id === canonId)) return { ok: false, error: "That entry isn't in the bible any more — refresh." };
    const ok = await core.update("canon", canonId, clean.row, who.role);
    refresh();
    return ok ? { ok } : { ok, error: "Someone just changed this entry — refresh to see it, then save again." };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet. Your words are still here — tap Save again in a minute." };
  }
}

/** A new character, place, prop, moment or style rule for the whole series (or one book). */
export async function addCanon(input: CanonInput & { kind: string; appliesTo?: string }): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const clean = cleanCanon(input);
  if (!clean.row) return clean;
  const appliesTo = (input.appliesTo ?? "series").trim() || "series";
  if (appliesTo !== "series" && !/^[A-Z]{2}-[A-Z]\d{2}$/.test(appliesTo)) return { ok: false, error: "That book isn't in the list." };
  try {
    const core = await Core.load(["canon"]);
    const last = Math.max(0, ...core.rows("canon").map((c) => Number(c.canon_id.match(/^CN-(\d+)$/)?.[1] ?? 0)));
    await core.append("canon", [{
      canon_id: `CN-${String(last + 1).padStart(2, "0")}`, kind: clean.row.kind, name: clean.row.name, look: clean.row.look,
      reference_ids: clean.row.reference_ids ?? "", notes: clean.row.notes, applies_to: appliesTo, status: "active",
      updated_at: nowIso(), updated_by: who.role,
    }]);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't reach the Sheet — try again in a minute." };
  }
}

// ---------- Photos & videos (Clara → MM Brand/photos/inbox) ----------

const PHOTO_TYPES = /^(image\/(jpeg|png|heic|heif|webp)|video\/(mp4|quicktime))$/;
const MAX_UPLOAD = 500 * 1024 * 1024;

/** Step 1: get a one-time Drive upload URL; the browser sends the file straight to Google. */
export async function startPhotoUpload(name: string, mimeType: string, size: number): Promise<Result & { uploadUrl?: string }> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  if (!PHOTO_TYPES.test(mimeType)) return { ok: false, error: `${name}: only photos (JPG, PNG, HEIC) and videos (MP4, MOV)` };
  if (size > MAX_UPLOAD) return { ok: false, error: `${name} is over 500 MB` };
  const core = await Core.load(["config"]);
  const folderId = core.config("drive_photos_inbox_id");
  if (!folderId) return { ok: false, error: "Photo folder isn't set in config (drive_photos_inbox_id)." };
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  try {
    const safe = name.replace(/[^\w.\- ]+/g, "_").slice(0, 80);
    const uploadUrl = await startResumableUpload({ folderId, name: `${stamp()}_${who.role}_${safe}`, mimeType, size, origin });
    return { ok: true, uploadUrl };
  } catch (e) {
    const m = String((e as Error).message);
    if (/do not have storage/i.test(m)) {
      return { ok: false, error: "Photo uploads aren't switched on yet (Kyle is finishing the Google Drive setup). For now, add photos in Drive: MM Brand → photos." };
    }
    return { ok: false, error: `Upload couldn't start: ${m.slice(0, 120)}` };
  }
}

/** Step 2: record the uploaded file as a photo/video asset (rights_source=photo). */
export async function registerPhoto(fileId: string, name: string, mimeType: string, taskId = ""): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const core = await Core.load(["assets"]);
  const n = core.rows("assets").filter((a) => a.asset_id.startsWith(`P-${stamp().slice(0, 8)}`)).length + 1;
  const now = nowIso();
  await core.append("assets", [{
    asset_id: `P-${stamp().slice(0, 8)}-${String(n).padStart(3, "0")}`, task_id: taskId, product_id: "", sku: "",
    asset_type: mimeType.startsWith("video/") ? "video" : "photo", version: "1",
    file_url: `https://drive.google.com/file/d/${fileId}/view`, file_name: name,
    rights_source: "photo", rights_note: `Clara's own photo of Miss Marilyn, uploaded via panel by ${who.role}`,
    made_with: "camera", status: "final", created_by: who.role, created_at: now, updated_at: now, updated_by: who.role,
  }]);
  refresh();
  return { ok: true };
}

// ---------- Family view (shared password, read-only) ----------

export async function familySignIn(form: FormData): Promise<void> {
  const ok = await checkFamilyPassword(String(form.get("password") ?? ""));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 800)); // slows guessing
    redirect("/signin?family=wrong");
  }
  (await cookies()).set(FAMILY_COOKIE, await familyToken(), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: FAMILY_MAX_AGE });
  redirect("/");
}

export async function familySignOut(): Promise<void> {
  (await cookies()).delete(FAMILY_COOKIE);
  redirect("/signin");
}

// ---------- "Viewing as" (Kyle, and preview mode) ----------

/**
 * Flips whose view is shown: Clara's or Kyle's. Sets a cookie only; never touches the Sheet.
 * Allowed in preview mode and for Kyle; writes still act as whoever is really signed in.
 */
export async function previewAs(role: PanelRole): Promise<Result> {
  if (authConfigured() && (await me())?.role !== "kyle") return { ok: false, error: "Only Kyle can switch views." };
  (await cookies()).set(PREVIEW_COOKIE, role === "kyle" ? "kyle" : "mom", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  return { ok: true };
}

// ---------- Kyle-only controls ----------

export async function setSystemStatus(value: "RUN" | "HALT"): Promise<Result> {
  const who = await me();
  if (who?.role !== "kyle") return { ok: false, error: "Only Kyle can pause or resume the bots." };
  const core = await Core.load(["config", "log"]);
  const ok = await core.update("config", "system_status", { value }, "kyle");
  await core.log("kyle", "", "", "", `system_status set to ${value} from the panel`);
  refresh();
  return { ok };
}

/** Kyle can update any account; Clara can mark the ones she owns (status only). */
export async function setAccountStatus(accountId: string, status: string, loginEmail?: string): Promise<Result> {
  const who = await editor();
  if (!who) return NOT_SIGNED_IN;
  const core = await Core.load(["accounts"]);
  const row = core.rows("accounts").find((a) => a.account_id === accountId);
  if (!row) return { ok: false, error: "That account isn't in the list." };
  if (who.role !== "kyle" && (!row.owner.toLowerCase().includes("clara") || loginEmail !== undefined)) return { ok: false, error: "Only Kyle can change this one." };
  const patch: Record<string, string> = { status };
  if (loginEmail !== undefined) patch.login_email = loginEmail.trim();
  const ok = await core.update("accounts", accountId, patch, who.role);
  refresh();
  return ok ? { ok } : { ok, error: "That row just changed — refresh and try again." };
}
