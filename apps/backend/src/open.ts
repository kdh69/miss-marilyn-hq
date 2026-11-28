/**
 * npm run open [-- <product_id>]
 * Everything still open, in one list, grouped by who it waits on: Clara, Kyle, money, the team,
 * and old items that look finished (to tidy). Read-only: it changes nothing. Run it before a
 * sweep, before a handoff, or whenever "what's outstanding?" comes up.
 */
import { Core, type Row } from "@mm/core";

const OPEN = (t: Row) => !["done", "cancelled"].includes(t.status);
const short = (s = "", n = 110) => { const one = s.replace(/\s+/g, " ").trim(); return one.length > n ? `${one.slice(0, n - 1)}…` : one; };
const days = (iso = "") => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 864e5) : 0);
const age = (iso = "") => { const d = days(iso); return d >= 1 ? ` (${d} day${d > 1 ? "s" : ""})` : ""; };

async function main() {
  const only = process.argv[2];
  const core = await Core.load(["tasks", "requests", "mom_queue", "products", "pages", "lessons", "config"]);
  const books = new Map(core.rows("products").map((p) => [p.product_id, p]));
  const live = (id = "") => !id || !["paused", "retired"].includes(books.get(id)?.status ?? "");
  const mine = (id = "") => !only || id === only;
  const tasks = core.rows("tasks").filter((t) => OPEN(t) && mine(t.product_id));
  const requests = core.rows("requests").filter((r) => mine(r.product_id) && !["done", "wont_do"].includes(r.status));
  const taskOf = new Map(core.rows("tasks").map((t) => [t.task_id, t]));
  const out: string[] = [];
  const section = (title: string, lines: string[]) => { out.push(`\n${title} (${lines.length})`); out.push(...(lines.length ? lines.map((l) => `  - ${l}`) : ["  nothing"])); };

  // Clara: her cards and the team's questions.
  // A card whose task is already finished or cancelled closes on the backend's next run: not hers.
  const cards = core.rows("mom_queue").filter((m) => !m.answer && !m.processed_at && OPEN(taskOf.get(m.task_id) ?? ({ status: "done" } as Row)) && mine(taskOf.get(m.task_id)?.product_id));
  section("WAITING ON CLARA", [
    ...cards.map((m) => `${m.task_id} ${taskOf.get(m.task_id)?.task_type ?? ""}: ${short(m.summary, 90)}${age(m.requested_at)}`),
    ...requests.filter((r) => r.to === "mom" && !r.reply).map((r) => `${r.request_id} question${r.page_number ? ` p${r.page_number}` : ""}: ${short(r.body.split("\n")[0], 90)}${age(r.created_at)}`),
  ]);

  // Kyle: questions to him, escalations, and holds that name him.
  const toKyle = requests.filter((r) => r.to === "kyle" && !r.reply && !r.task_id && r.status !== "seen");
  const kyleHolds = tasks.filter((t) => live(t.product_id) && (t.status === "escalated" || (t.status === "blocked" && /kyle/i.test(t.blocked_reason) && !/\$|cap|budget|spend/i.test(t.blocked_reason))));
  section("WAITING ON KYLE", [
    ...toKyle.map((r) => `${r.request_id} from ${r.from}${r.page_number ? ` p${r.page_number}` : ""}: ${short(r.body, 100)}${age(r.created_at)}`),
    ...kyleHolds.map((t) => `${t.task_id} ${t.status}: ${short(t.blocked_reason || t.qc_notes || t.title, 120)}`),
  ]);

  // Held work, by what has to happen first: Clara, a code change, or only a picture cap.
  const money = tasks.filter((t) => live(t.product_id) && t.status === "blocked" && /\$|cap|budget|spend/i.test(t.blocked_reason));
  const first = (why = "") => {
    const at = (re: RegExp) => { const m = why.search(re); return m < 0 ? Infinity : m; };
    const clara = at(/Clara'?s? (?:R-\d+|'?Looks good|approval)|wait for Clara|T-0049/i), code = at(/two-page (?:image )?kind|\(Kyle, code\)/i), cap = at(/\$|cap|budget|spend/i);
    return clara < code && clara < cap ? "Clara first" : code < cap ? "code first" : "cap only";
  };
  const order = ["cap only", "Clara first", "code first"];
  section("HELD (what has to happen first)", money.sort((a, b) => order.indexOf(first(a.blocked_reason)) - order.indexOf(first(b.blocked_reason)))
    .map((t) => `[${first(t.blocked_reason)}] ${t.task_id} ${short(t.title, 50)}: ${short(t.blocked_reason, 90)}`));

  // The team: what can move on the next sweep.
  const team = tasks.filter((t) => live(t.product_id) && ["todo", "in_progress", "ready_for_qc", "in_qc", "qc_fail", "changes_requested", "approved"].includes(t.status));
  const toTeam = requests.filter((r) => r.to === "orchestrator" && r.status === "new");
  section("THE TEAM CAN MOVE", [
    ...team.map((t) => `${t.task_id} ${t.status} (${t.owner}): ${short(t.title, 80)}`),
    ...toTeam.map((r) => `${r.request_id} new request: ${short(r.body, 90)}`),
  ]);

  // Tidy: things that look finished or stale.
  const tidy: string[] = [];
  const storyCards = cards.filter((m) => taskOf.get(m.task_id)?.task_type === "story_draft");
  if (storyCards.length > 1) tidy.push(`${storyCards.length} story cards open at once (${storyCards.map((m) => m.task_id).join(", ")}): keep the newest, cancel the rest`);
  for (const r of requests.filter((r) => r.from === "mom" && r.status === "seen" && days(r.created_at) > 7)) tidy.push(`${r.request_id} Clara's note p${r.page_number || "-"} still "seen" after ${days(r.created_at)} days: ${short(r.body, 70)}`);
  for (const r of requests.filter((r) => r.task_id && taskOf.get(r.task_id) && !OPEN(taskOf.get(r.task_id)!))) tidy.push(`${r.request_id} still ${r.status} but its task ${r.task_id} is ${taskOf.get(r.task_id)!.status}`);
  const pages = core.rows("pages").filter((p) => mine(p.product_id) && live(p.product_id));
  for (const p of pages) {
    const words = (p.text_final ?? "").trim();
    if (words && words.length < 3) tidy.push(`${p.page_id}: her words are just "${words}"`);
    if (words && /^NO TEXT/i.test(p.art_brief ?? "")) tidy.push(`${p.page_id}: has words but its picture plan says NO TEXT (would print twice)`);
  }
  const stale = core.rows("lessons").filter((l) => l.status === "active" && /L-\d{4}'?s? .{0,90}\bis wrong\b|in place of L-\d{4}'?s?|replaces L-\d{4}/i.test(l.rule));
  for (const l of stale) tidy.push(`${l.lesson_id} corrects another lesson: retire the one it replaces, or fold both into one`);
  if (days(core.config("last_backup_date")) > 7) tidy.push(`last backup ${core.config("last_backup_date")} (${days(core.config("last_backup_date"))} days ago)`);
  section("TO TIDY", tidy);

  const paused = core.rows("products").filter((p) => p.status === "paused" && mine(p.product_id));
  if (paused.length) out.push(`\nPaused (no work until resumed): ${paused.map((p) => `${p.product_id} ${p.title} (${core.rows("tasks").filter((t) => t.product_id === p.product_id && OPEN(t)).length} tasks held)`).join("; ")}`);
  console.log(`Open items${only ? ` for ${only}` : ""}, ${new Date().toISOString().slice(0, 16)}Z${out.join("\n")}`);
}

main().catch((e) => {
  console.error(e?.response?.data ?? e?.message ?? e);
  process.exit(1);
});
