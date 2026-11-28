import "server-only";
import { headersOf, tabDef, type Row } from "@mm/core";
import type { Snapshot } from "./data";

/**
 * Shown until the Sheet is connected, so the panel renders from day one.
 * Every row uses the real schema headers and dropdown values; dates are relative to today.
 */
const NY = "America/New_York";
const day = (offset = 0) => new Date(Date.now() + offset * 864e5).toLocaleDateString("en-CA", { timeZone: NY });
const ago = (hours: number) => new Date(Date.now() - hours * 36e5).toISOString().replace(/\.\d+Z$/, "Z");
const rows = (xs: Record<string, string>[]) => xs as Row[];

/** Deterministic "random" so the sample looks the same on every load. */
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const task = (task_id: string, product_id: string, task_type: string, title: string, owner: string, status: string, due: number, extra: Record<string, string> = {}) =>
  ({ task_id, product_id, task_type, title, owner, status, priority: "P2", due_date: day(due), updated_at: ago(Math.abs(due) + 2), ...extra });

const OLLIE_TEXT = [
  "Ollie the otter lived by the bend in the river.",
  "One morning, Mama's tummy was round as a river stone.",
  "\"A baby is coming,\" said Papa. Ollie's whiskers drooped.",
  "Would there be room on the rock for one more otter?",
  "Ollie swam away to think. The river was quiet and cold.",
  "Grandpa Otter floated by. \"When you came, the rock grew bigger,\" he said.",
  "\"Rocks don't grow,\" said Ollie. Grandpa just smiled.",
  "Ollie found the smoothest shell in the whole river.",
  "That night the baby came, tiny and squeaky and wet.",
  "\"For you,\" Ollie whispered. The baby squeaked hello.",
  "Mama scooted over. Papa scooted over. There was room after all.",
  "And Ollie learned that love, like the river, always makes more room.",
];
const OLLIE_ART = [
  "Ollie floating on his back at sunrise", "Mama otter, round belly, gentle smile", "Papa explaining; Ollie looking unsure",
  "The family rock, a little crowded", "Ollie alone in grey-blue water", "Grandpa Otter drifting by on a log",
  "Close-up: Grandpa's knowing smile", "Ollie diving for shells, sunlight through water", "Night scene, the tiny new baby",
  "Ollie handing the shell to the baby", "The whole family squeezing onto the rock", "Wide sunset over the river bend",
];

export function sample(): Snapshot {
  const r = rand(7);
  const transactions: Row[] = [];
  for (let d = 75; d >= 0; d--) {
    if (r() < (d > 40 ? 0.25 : 0.5)) {
      const qty = r() < 0.2 ? 2 : 1;
      const gross = 4.99 * qty;
      const fees = +(gross * 0.095 + 0.45).toFixed(2);
      transactions.push({ txn_id: `X-${day(-d).replace(/-/g, "")}-${transactions.length}`, date: day(-d), channel: "ETSY", txn_type: "sale", sku: "OL-P01-PRT", qty: String(qty), gross_usd: gross.toFixed(2), fees_usd: fees.toFixed(2), net_usd: (gross - fees).toFixed(2) } as Row);
    }
  }
  const costs: Row[] = [
    { cost_id: "C-today-1", date: day(), category: "ai_credits", vendor: "Image API", amount_usd: "5.10", estimated: "TRUE", role: "illustrator" },
    { cost_id: "C-today-2", date: day(), category: "qc_api", vendor: "Anthropic", amount_usd: "1.30", estimated: "FALSE", role: "backend" },
    { cost_id: "C-s1", date: day(-62), category: "software", vendor: "Canva", amount_usd: "14.99", product_id: "" },
    { cost_id: "C-s2", date: day(-31), category: "software", vendor: "Canva", amount_usd: "14.99", product_id: "" },
    { cost_id: "C-s3", date: day(-1), category: "software", vendor: "Canva", amount_usd: "14.99", product_id: "" },
    { cost_id: "C-l1", date: day(-58), category: "listing_fees", vendor: "Etsy", amount_usd: "0.20", product_id: "OL-P01" },
    { cost_id: "C-l2", date: day(-28), category: "listing_fees", vendor: "Etsy", amount_usd: "0.20", product_id: "OL-P01" },
    { cost_id: "C-p1", date: day(-9), category: "print_proof", vendor: "Amazon KDP", amount_usd: "6.48", product_id: "OL-B01" },
  ] as Row[];
  for (let d = 70; d >= 1; d--) {
    if (r() < 0.55) costs.push({ cost_id: `C-ai-${d}`, date: day(-d), category: "ai_credits", vendor: "Image API", amount_usd: (1 + r() * 6).toFixed(2), estimated: "TRUE", product_id: r() < 0.6 ? "OL-B01" : "MM-B01" } as Row);
  }

  return {
    _sample: true,
    products: rows([
      { product_id: "OL-B01", line: "OL", series_no: "1", title: "Ollie and the New Baby", lesson_theme: "welcoming a sibling", age_range: "3-6", status: "in_production" },
      { product_id: "MM-B01", line: "MM", series_no: "1", title: "The Adventures of Miss Marilyn: Book 1", lesson_theme: "being brave somewhere new", age_range: "3-7", status: "in_production" },
      { product_id: "OL-P01", line: "OL", series_no: "", title: "Ollie Coloring Pages", subtitle: "12 printable pages", age_range: "3-8", status: "live" },
      { product_id: "OL-P02", line: "OL", series_no: "", title: "Big Sibling Activity Pack", subtitle: "from Scout's trend", age_range: "3-6", status: "concept" },
    ]),
    skus: rows([
      { sku: "OL-B01-PB", product_id: "OL-B01", format: "PB", trim_size: "8.5x8.5", page_count: "32", list_price: "12.99", print_cost: "3.24", status: "draft" },
      { sku: "MM-B01-PB", product_id: "MM-B01", format: "PB", trim_size: "8.5x8.5", page_count: "32", list_price: "12.99", status: "draft" },
      { sku: "OL-P01-PRT", product_id: "OL-P01", format: "PRT", list_price: "4.99", status: "live" },
    ]),
    listings: rows([
      { listing_id: "L-01", sku: "OL-P01-PRT", channel: "ETSY", status: "live", title: "Ollie the Otter Coloring Pages", price: "4.99", live_url: "" },
      { listing_id: "L-02", sku: "OL-B01-PB", channel: "KDP", status: "approved", task_id: "T-0014", title: "Ollie and the New Baby", subtitle: "A Big Sibling Story for Ages 2–6",
        series: "Ollie's Firsts", author: "Clara M.", price: "12.99",
        description: "Ollie the otter isn't sure there's room on the family rock for a new baby. A gentle, funny read-aloud about making room in your heart, for families expecting a little one.",
        keywords: "new baby sibling book\nbig brother picture book\nbig sister gift\notter picture book\ntoddler new baby\nsibling rivalry kids\nread aloud ages 2-6",
        categories: "Children's Books > Family Life > New Baby\nChildren's Books > Animals > Nature & Wildlife\nChildren's Books > Emotions & Feelings",
        details: "Reading age: 2–6\nAI text: No (owner's own words)\nAI images: Yes\nISBN: Free KDP ISBN\nInk and paper: Premium color, white paper\nTrim: 8.5 x 8.5 in\nBleed: Yes\nCover finish: Glossy\nPrimary marketplace: Amazon.com" },
      { listing_id: "L-03", sku: "OL-P01-PRT", channel: "PINTEREST", status: "live", title: "Coloring pages pin", price: "" },
    ]),
    tasks: rows([
      task("T-0003", "OL-P01", "printable_set", "Ollie coloring pages", "builder", "done", -40),
      task("T-0004", "OL-P01", "etsy_listing", "Etsy listing: coloring pages", "publisher", "done", -36),
      task("T-0006", "OL-B01", "book_plan", "Ollie book plan", "orchestrator", "done", -21),
      task("T-0007", "OL-B01", "story_draft", "Ollie story draft", "story_producer", "done", -17),
      task("T-0009", "OL-B01", "art_page", "Ollie page art (12 pages)", "illustrator", "done", -8),
      task("T-0010", "OL-B01", "art_cover", "Ollie front cover", "illustrator", "done", -5),
      task("T-0012", "OL-B01", "interior_layout", "Ollie interior layout", "builder", "awaiting_mom", 2, { qc_result: "pass" }),
      task("T-0013", "OL-B01", "cover_wrap", "Ollie cover wrap", "builder", "in_progress", 4),
      task("T-0014", "OL-B01", "kdp_packet", "Ollie KDP packet", "publisher", "todo", 6),
      task("T-0015", "MM-B01", "book_plan", "Miss M Book 1 plan", "orchestrator", "done", -6),
      task("T-0016", "MM-B01", "photo_request", "Photos of Miss M playing", "orchestrator", "awaiting_mom", 1),
      task("T-0019", "MM-B01", "story_draft", "Miss M Book 1 story draft", "story_producer", "awaiting_mom", 3, { qc_result: "pass" }),
      task("T-0020", "MM-B01", "art_page", "Miss M character sheet", "illustrator", "blocked", 7, { blocked_reason: "Waiting on photos of Miss M" }),
      task("T-0022", "OL-P01", "social_batch", "Pinterest pins: coloring pages", "growth", "qc_fail", 1, { qc_notes: "Two pins have text cut off at the edge" }),
      task("T-0023", "OL-P02", "printable_set", "Big Sibling Activity Pack", "builder", "todo", 9),
      task("T-0024", "OL-B01", "social_batch", "Ollie launch posts", "growth", "ready_for_qc", 5),
      task("T-0025", "", "email", "Welcome email for the list", "growth", "escalated", 3, { qc_notes: "Mentions a discount Clara never approved" }),
      task("T-0029", "OL-B01", "social_batch", "Ollie posts, next week", "growth", "awaiting_mom", 2, { qc_result: "pass" }),
    ]),
    mom_queue: rows([
      { item_id: "M-T-0012-1", task_id: "T-0012", item_type: "approve", summary: "Ollie interior: all 32 pages laid out", qc_summary: "Passed every KDP check: trim, bleed, fonts, page count.", preview_url: "", requested_at: ago(5), answer: "", processed_at: "" },
      { item_id: "M-T-0019-1", task_id: "T-0019", item_type: "rewrite", summary: "Book 1 story: make the words yours", qc_summary: "Story is 410 words, reads at age 4–6. Ready for your voice.", preview_url: "", requested_at: ago(20), answer: "", processed_at: "" },
      { item_id: "M-T-0029-1", task_id: "T-0029", item_type: "approve", summary: "Next week's posts for Ollie: 3 posts", qc_summary: "", preview_url: "", requested_at: ago(2), answer: "", processed_at: "" },
      { item_id: "M-T-0016-1", task_id: "T-0016", item_type: "photos", summary: "Send 5 photos of Miss M playing", qc_summary: "", preview_url: "", requested_at: ago(28), answer: "", processed_at: "" },
    ]),
    // Pages 6–7 share one two-page picture: the words sit on page 6, page 7 has none.
    pages: OLLIE_TEXT.map((line, i) => ({
      page_id: `OL-B01-P${String(i + 1).padStart(2, "0")}`, product_id: "OL-B01", page_number: String(i + 1),
      text_draft: i === 5 ? `${line}\n${OLLIE_TEXT[6]}` : i === 6 ? "" : line,
      art_brief: i === 5 ? `Two-page picture with p7: ${OLLIE_ART[5]}. Text zone: left column.` : i === 6 ? "NO TEXT. Right half of the two-page picture with p6." : i === 2 ? `${OLLIE_ART[i]}. Text zone: top band.` : OLLIE_ART[i],
      characters: i === 5 || i === 6 ? "Ollie, Grandpa" : "Ollie, Mama, Papa", art_asset_id: "",
      text_final: ["Ollie the otter lived where the river bends and the cattails wave.", "", "", "Was there room on the rock for one more otter? Ollie wasn't so sure."][i] ?? "",
      text_final_by: i === 0 || i === 3 ? "mom" : "", text_final_at: "", updated_at: "",
    })) as Row[],
    requests: rows([
      { request_id: "Q-01", created_at: ago(3), from: "orchestrator", to: "mom", product_id: "MM-B01", kind: "question", body: "For Book 1, should Miss M's first adventure be flying to see Nonna and Poppy, or the first day of school?", status: "new", reply: "" },
      { request_id: "Q-02", created_at: ago(26), from: "mom", to: "kyle", product_id: "OL-B01", page_number: "3", kind: "change", body: "Papa should look happier here, not worried.", status: "seen", reply: "" },
      { request_id: "Q-03", created_at: ago(30), from: "mom", to: "kyle", kind: "idea", body: "What about a Halloween coloring page with Miss M in a pumpkin costume?", status: "new", reply: "" },
      { request_id: "Q-04", created_at: ago(50), from: "mom", to: "orchestrator", kind: "rule", body: "Miss M's collar is always red, in every book.", status: "done", reply: "Got it — added to the series bible.", reply_by: "orchestrator" },
      { request_id: "Q-05", created_at: ago(70), from: "orchestrator", to: "mom", product_id: "OL-B01", kind: "question", body: "Should Grandpa Otter wear glasses?", status: "done", reply: "Yes! Little round ones.", reply_by: "mom" },
      { request_id: "Q-06", created_at: ago(10), from: "mom", to: "orchestrator", product_id: "OL-B01", page_number: "1", kind: "note", body: "Picture approved for page 1.", status: "done", reply: "" },
      { request_id: "Q-07", created_at: ago(4), from: "mom", to: "orchestrator", product_id: "OL-B01", page_number: "1", kind: "note", body: "Layout approved for page 1.", status: "done", reply: "" },
      // The team's questions sit on the page they're about: a short line first, then the detail.
      { request_id: "R-0001", created_at: ago(6), from: "orchestrator", to: "mom", product_id: "OL-B01", page_number: "cover", kind: "question", body: "The front cover: is this the one?\nIt's the sketch Kyle liked best. Looks good means yes.", status: "new", reply: "" },
      { request_id: "R-0002", created_at: ago(5), from: "orchestrator", to: "mom", product_id: "OL-B01", page_number: "4", kind: "question", body: "Page 4: keep \"one more otter\"?\nThe same three words end page 11 too. Looks good keeps both.", status: "new", reply: "" },
    ]),
    research: rows([
      { research_id: "R-01", date: day(), topic: "Sibling printables", research_type: "trend", finding: "Searches for new-sibling activity pages are rising this month.", numbers: "+38% in 30 days", confidence: "med", suggested_action: "A Big Sibling activity pack to sell next to the Ollie book", status: "new" },
      { research_id: "R-02", date: day(-1), topic: "\"otter coloring pages\"", research_type: "keyword", finding: "Low competition on Etsy; most results are generic sea animals.", numbers: "1.2K searches/mo · 140 listings", confidence: "high", suggested_action: "Add 'otter' to the coloring pages title and tags", status: "new" },
      { research_id: "R-03", date: day(-4), topic: "Picture book pricing", research_type: "pricing", finding: "Comparable 32-page paperbacks sell at $10.99–$13.99.", numbers: "median $12.49", confidence: "high", suggested_action: "Keep Ollie at $12.99", status: "reviewed" },
      { research_id: "R-04", date: day(-6), topic: "Holiday dog books", research_type: "idea", finding: "Dog-character Christmas books peak in early November.", numbers: "", confidence: "low", suggested_action: "Consider a short Miss M holiday printable", status: "new" },
    ]),
    content: rows([
      { content_id: "CT-00", product_id: "OL-B01", task_id: "T-0026", channel: "INSTAGRAM", content_type: "carousel", scheduled_for: day(), hook: "Making room on the rock 🦦", status: "approved", asset_ids: "OL-B01-ART-4,OL-B01-ART-11",
        body: "Ollie isn't sure there's room for a new baby. (Sound familiar, big siblings?) Swipe for a peek inside.", hashtags: "#picturebooks #newbaby #bigsibling #readaloud",
        link_url: "https://example.com/ollie?utm_source=instagram&utm_medium=social&utm_campaign=OL-B01", notes: "Carousel: pages 4 then 11. Alt text: an otter family on a river rock." },
      { content_id: "CT-0P", product_id: "OL-B01", task_id: "T-0026", channel: "PINTEREST", content_type: "pin", scheduled_for: day(), hook: "A gentle new-baby book for big siblings", status: "approved", asset_ids: "OL-B01-ART-8",
        body: "Ollie the otter learns that love always makes more room. A read-aloud for ages 2–6.", hashtags: "#newbabybook #siblinggift",
        link_url: "https://example.com/ollie?utm_source=pinterest&utm_medium=social&utm_campaign=OL-B01", notes: "Board: New Baby Books" },
      { content_id: "CT-10", product_id: "OL-B01", task_id: "T-0029", channel: "INSTAGRAM", content_type: "carousel", scheduled_for: `${day(3)}T14:00:00Z`, hook: "Room on the rock for one more?", status: "draft", asset_ids: "OL-B01-ART-4",
        body: "Ollie wasn't sure there was room for a new baby. Swipe to see what Grandpa told him.", hashtags: "#picturebooks #newbaby #bigsibling", notes: "Carousel: pages 4 then 7." },
      { content_id: "CT-11", product_id: "OL-B01", task_id: "T-0029", channel: "TIKTOK", content_type: "short", scheduled_for: `${day(4)}T18:00:00Z`, hook: "Read along: the shell", status: "draft", asset_ids: "OL-B01-ART-8",
        body: "One page, read aloud. Ollie finds the smoothest shell in the river.", hashtags: "#booktok #readaloud", notes: "Soft piano sound; page-flip at 3 s." },
      { content_id: "CT-12", product_id: "OL-B01", task_id: "T-0029", channel: "PINTEREST", content_type: "pin", scheduled_for: `${day(5)}T14:00:00Z`, hook: "A gentle new-baby book for big siblings", status: "draft", asset_ids: "OL-B01-ART-11",
        body: "Love always makes more room. A read-aloud for ages 2–6.", hashtags: "#newbabybook #siblinggift", notes: "Board: New Baby Books" },
      { content_id: "CT-01", product_id: "OL-P01", channel: "PINTEREST", content_type: "pin", scheduled_for: `${day(1)}T14:00:00Z`, hook: "Free otter coloring page for little ones", status: "scheduled" },
      { content_id: "CT-02", product_id: "OL-P01", channel: "INSTAGRAM", content_type: "reel", scheduled_for: `${day(2)}T16:00:00Z`, hook: "Watch Ollie come to life, crayon by crayon", status: "approved" },
      { content_id: "CT-03", product_id: "", channel: "EMAIL", content_type: "email", scheduled_for: `${day(4)}T13:00:00Z`, hook: "Meet Miss Marilyn (and her red collar)", status: "approved" },
      { content_id: "CT-04", product_id: "OL-B01", channel: "FACEBOOK", content_type: "post", scheduled_for: `${day(6)}T15:00:00Z`, hook: "Ollie's book is almost here — a peek inside", status: "scheduled" },
      { content_id: "CT-05", product_id: "OL-B01", channel: "PINTEREST", content_type: "pin", scheduled_for: `${day(10)}T14:00:00Z`, hook: "Books for a new big brother or sister", status: "approved" },
    ]),
    plans: rows([
      ["goal", "", "Launch month", "Get Ollie into the hands of 30 families expecting a baby."],
      ["audience", "", "Parents expecting a second child", "And grandparents looking for a big-sibling gift."],
      ["pillar", "", "Peeks inside the book", "One page at a time, with what it's about."],
      ["pillar", "", "Big-sibling moments", "Real tips parents can use, no hype."],
      ["platform", "INSTAGRAM", "4 a week", "Carousels and reels, mornings. Link in bio."],
      ["platform", "PINTEREST", "1 pin a day", "To the Amazon page; boards: New Baby Books, Picture Books."],
      ["platform", "FACEBOOK", "3 a week", "Page posts; one parent group a week where promotion is allowed."],
      ["platform", "TIKTOK", "2 a week", "Short page-flip videos with a gentle sound."],
      ["launch", "", "Launch week", "Cover reveal Monday, a post every day, then back to the usual pace."],
      ["hashtags", "INSTAGRAM", "On every post", "#picturebooks #newbaby #bigsibling #readaloud"],
      ["kpi", "", "Saves and link clicks", "Checked every Sunday."],
    ].map(([section, channel, title, detail], i) => ({ plan_id: `MP-${i + 1}`, product_id: "OL-B01", task_id: "T-0027", section, channel, title, detail, sort: String(i + 1), status: "approved" }))),
    // The real seed: Miss M's Bible looks the same in preview as on day one.
    canon: (tabDef("canon").seed ?? []).map((r) => Object.fromEntries(headersOf(tabDef("canon")).map((h, i) => [h, String(r[i] ?? "")])) as Row),
    accounts: rows([
      { account_id: "A01", service: "Business Gmail", owner: "Clara", purpose: "owns every store and social account", phase: "now", status: "todo", two_factor: "TRUE" },
      { account_id: "A02", service: "Password manager", owner: "Clara", purpose: "shared vault with Kyle", phase: "now", status: "todo", two_factor: "TRUE" },
      { account_id: "A03", service: "Claude", owner: "Kyle", purpose: "the team: role agents in Claude Code sessions, plus QC", phase: "now", status: "in_progress", two_factor: "TRUE" },
      { account_id: "A04", service: "GitHub", owner: "Kyle", purpose: "repo, scheduled backend, secrets", phase: "now", status: "done", two_factor: "TRUE" },
      { account_id: "A05", service: "Google Cloud", owner: "Clara", purpose: "Sheet and Drive keys for the backend", phase: "now", status: "todo", two_factor: "TRUE" },
      { account_id: "A06", service: "Vercel", owner: "Kyle", purpose: "hosts this panel", phase: "now", status: "todo", two_factor: "TRUE" },
      { account_id: "A10", service: "LLC + EIN", owner: "Clara", purpose: "the business itself", phase: "phase_0", status: "todo", two_factor: "FALSE" },
      { account_id: "A11", service: "Business bank", owner: "Clara", purpose: "every fee and payout", phase: "phase_0", status: "todo", two_factor: "TRUE" },
      { account_id: "A12", service: "Brand domain", owner: "Clara", purpose: "email and website address", phase: "phase_0", status: "waiting", two_factor: "TRUE" },
      { account_id: "A15", service: "Amazon KDP", owner: "Clara", purpose: "publish paperbacks", phase: "phase_1", status: "todo", two_factor: "TRUE" },
      { account_id: "A16", service: "Etsy shop", owner: "Clara", purpose: "sell printables", phase: "phase_1", status: "done", two_factor: "TRUE" },
      { account_id: "A17", service: "Pinterest business", owner: "Clara", purpose: "pins that link to the shop", phase: "phase_1", status: "done", two_factor: "TRUE", link: "https://www.pinterest.com/" },
      { account_id: "A26", service: "Instagram", owner: "Clara", purpose: "posts, reels, stories", phase: "phase_1", status: "done", two_factor: "TRUE" },
      { account_id: "A27", service: "TikTok", owner: "Clara", purpose: "short videos", phase: "phase_1", status: "todo", two_factor: "TRUE" },
      { account_id: "A18", service: "Meta Business Suite", owner: "Clara", purpose: "Facebook Page + Instagram", phase: "phase_1", status: "todo", two_factor: "TRUE" },
      { account_id: "A20", service: "Etsy developer app", owner: "Clara", purpose: "lets the panel publish listings", phase: "phase_2", status: "waiting", two_factor: "TRUE" },
    ]),
    log: rows([
      { ts: ago(0.5), actor: "builder", task_id: "T-0013", from_status: "todo", to_status: "in_progress", message: "Started the cover wrap" },
      { ts: ago(1.2), actor: "backend", task_id: "T-0022", from_status: "in_qc", to_status: "qc_fail", message: "Two pins have text cut off at the edge" },
      { ts: ago(2), actor: "growth", task_id: "T-0024", from_status: "in_progress", to_status: "ready_for_qc", message: "6 launch posts drafted" },
      { ts: ago(5), actor: "backend", task_id: "T-0012", from_status: "in_qc", to_status: "awaiting_mom", message: "Passed KDP preflight and QC" },
      { ts: ago(6), actor: "builder", task_id: "T-0012", from_status: "in_progress", to_status: "ready_for_qc", message: "32 pages laid out" },
      { ts: ago(9), actor: "backend", task_id: "T-0025", from_status: "in_qc", to_status: "escalated", message: "Mentions a discount Clara never approved" },
      { ts: ago(20), actor: "backend", task_id: "T-0019", from_status: "in_qc", to_status: "awaiting_mom", message: "Story passed QC" },
      { ts: ago(26), actor: "illustrator", task_id: "T-0020", from_status: "in_progress", to_status: "blocked", message: "Needs reference photos of Miss M" },
      { ts: ago(40), actor: "mom", task_id: "T-0010", from_status: "awaiting_mom", to_status: "approved", message: "Love the cover!" },
      { ts: ago(41), actor: "backend", task_id: "T-0010", from_status: "approved", to_status: "done", message: "" },
    ]),
    // Pages 1–8 of Ollie are drawn (placeholder pictures in sample mode); 9–12 are still being drawn. The cover is drawn too.
    assets: rows([...Array.from({ length: 8 }, (_, i) => {
      const n = String(i + 1);
      return { asset_id: `OL-B01-ART-${n}`, task_id: "T-0002", product_id: "OL-B01", asset_type: "page_art", page_number: n, version: "1",
        file_url: `https://drive.google.com/file/d/sample-art-ollie-book-page-${n.padStart(2, "0")}/view`, file_name: `OL-B01 page ${n}`,
        rights_source: "AI", status: "final", created_at: ago(48), updated_at: ago(48) };
    }), { asset_id: "OL-B01-COVER-1", task_id: "T-0010", product_id: "OL-B01", asset_type: "cover_art", page_number: "", version: "1",
      file_url: "https://drive.google.com/file/d/sample-art-ollie-book-cover-12/view", file_name: "OL-B01 cover", rights_source: "AI", status: "final", created_at: ago(40), updated_at: ago(40) }]), transactions, costs,
    config: rows([{ key: "daily_bot_cap_usd", value: "15" }, { key: "daily_qc_cap_usd", value: "5" }, { key: "system_status", value: "RUN" }]),
  } as Snapshot;
}
