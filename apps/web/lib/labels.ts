/** Plain-English words for Sheet codes. Safe for client components (no server imports). */

/** Pages Clara makes hers: every page with words. A picture-only page has nothing to rewrite. */
export const hasWords = (p: Record<string, string>) => !!(p.text_final || p.text_draft || "").trim();

export const WHO: Record<string, string> = {
  mom: "Clara", kyle: "Kyle", orchestrator: "Team", story_producer: "Story writer", illustrator: "Artist",
  builder: "Layout", publisher: "Publisher", growth: "Marketing", scout: "Scout", quality_checker: "Quality Checker", backend: "System",
};

export const KIND: Record<string, string> = { note: "Note", change: "Change", idea: "Idea", question: "Question", rule: "House rule" };

export const REQUEST_STATUS: Record<string, string> = { new: "New", seen: "Seen", in_progress: "Team is on it", done: "Done", wont_do: "Not doing" };

/** Task status → what Clara reads. Kyle's view shows the raw code next to it. */
export const TASK_STATUS: Record<string, string> = {
  todo: "Queued", in_progress: "Working on it", blocked: "On hold", ready_for_qc: "Waiting for a check", in_qc: "Being checked",
  qc_fail: "Fixing", escalated: "Kyle is looking", awaiting_mom: "Needs you", changes_requested: "Making your changes",
  approved: "Approved", publishing: "Publishing", done: "Done", cancelled: "Cancelled",
};

export const TASK_TYPE: Record<string, string> = {
  book_plan: "Book plan", story_draft: "Story", art_page: "Page art", art_cover: "Cover art", interior_layout: "Inside layout",
  cover_wrap: "Cover layout", printable_set: "Printables", kdp_packet: "Amazon listing", etsy_listing: "Etsy listing",
  social_batch: "Social posts", email: "Email", lead_magnet: "Freebie", photo_request: "Photos of Miss M", dryrun: "Test run",
  marketing_plan: "Marketing plan",
};

export const PRODUCT_STATUS: Record<string, string> = { concept: "Idea", in_production: "In the works", paused: "On pause", live: "On sale", retired: "Retired" };

export const MOM_ITEM: Record<string, string> = { approve: "Approve", photos: "Send photos", rewrite: "Make the words yours", kdp_publish: "OK to publish" };

export const ACCOUNT_STATUS: Record<string, string> = { todo: "To do", in_progress: "In progress", waiting: "Waiting", done: "Done", not_needed: "Not needed" };

export const CHANNEL: Record<string, string> = {
  KDP: "Amazon KDP", ETSY: "Etsy", SHOPIFY: "Shopify", POD: "Print on demand", AMZ_MERCH: "Amazon Merch",
  PINTEREST: "Pinterest", INSTAGRAM: "Instagram", TIKTOK: "TikTok", FACEBOOK: "Facebook", EMAIL: "Email",
};

/**
 * How a book gets made, as Clara works it: Idea → Script → Illustrations → Building → Full book
 * review → Launch. Each step owns some task types and has its own page in her panel.
 */
export const STAGE_TRACK: { key: string; label: string; short: string; href: string; types: string[]; blurb: string }[] = [
  { key: "idea", label: "Idea", short: "Idea", href: "/ideas", types: ["book_plan"], blurb: "Jot it down; the team turns it into a plan." },
  { key: "script", label: "Words & pictures", short: "Script", href: "/script", types: ["story_draft"], blurb: "Where the book gets written: the script, then every page with its picture." },
  { key: "art", label: "Illustrations", short: "Art", href: "/script", types: ["art_page", "art_cover"], blurb: "The approved script gets its pictures. Look them over and approve the cover." },
  { key: "build", label: "Building", short: "Build", href: "/build", types: ["interior_layout", "cover_wrap", "printable_set"], blurb: "Words and pictures are put together into the printed book and its cover." },
  { key: "review", label: "Read the book", short: "Read", href: "/review", types: ["kdp_packet", "etsy_listing"], blurb: "The book the way a reader will hold it, cover to cover. Your final OK goes here." },
  { key: "launch", label: "Launch", short: "Launch", href: "/launch", types: ["marketing_plan", "social_batch"], blurb: "Put the book up for sale with the copy ready to paste, and get its marketing plan going." },
];

/** The marketing plan's sections (plans.section), in the order the panel shows them. */
export const PLAN_SECTION: [key: string, label: string][] = [
  ["goal", "Goals"], ["audience", "Who it's for"], ["pillar", "What we post about"], ["platform", "Each platform"],
  ["launch", "Launch timeline"], ["hashtags", "Hashtags"], ["kpi", "How we'll know it's working"],
];
export const CONTENT_TYPE: Record<string, string> = { pin: "Pin", reel: "Reel", carousel: "Carousel", short: "Short video", post: "Post", story: "Story", email: "Email", lead_magnet: "Freebie" };
export const LISTING_STATUS: Record<string, string> = { draft: "Being written", packet_ready: "Waiting for a check", approved: "Ready to post", publishing: "Publishing", live: "Live", paused: "Paused", error: "Problem", retired: "Retired" };
export const stageOfType = (type = "") => STAGE_TRACK.find((st) => st.types.includes(type));

export const when = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

/** Where to sign in for a service, matched on its name in the accounts tab. No passwords, just the door. */
const ACCOUNT_URLS: [match: string, url: string][] = [
  ["instagram", "https://www.instagram.com/"],
  ["tiktok", "https://www.tiktok.com/"],
  ["facebook page", "https://www.facebook.com/"],
  ["youtube", "https://studio.youtube.com/"],
  ["business gmail", "https://mail.google.com"],
  ["github", "https://github.com"],
  ["google cloud", "https://console.cloud.google.com"],
  ["anthropic", "https://console.anthropic.com"],
  ["claude", "https://claude.ai/code"],
  ["vercel", "https://vercel.com/dashboard"],
  ["resend", "https://resend.com"],
  ["amazon kdp", "https://kdp.amazon.com"],
  ["etsy developer", "https://www.etsy.com/developers/your-apps"],
  ["etsy shop", "https://www.etsy.com/your/shops/me/dashboard"],
  ["meta business", "https://business.facebook.com"],
  ["pinterest business", "https://www.pinterest.com/business/hub/"],
  ["shopify", "https://admin.shopify.com"],
  ["amazon merch", "https://merch.amazon.com"],
];
export const accountUrl = (service = "") => ACCOUNT_URLS.find(([m]) => service.toLowerCase().includes(m))?.[1] ?? "";

/**
 * The business's public pages, in the order Clara thinks of them, matched on the accounts tab's
 * service name. Each opens the account's own page (its link) or, until there is one, its sign-in.
 */
export const OUR_PAGES: { match: string; name: string; what: string; icon: string }[] = [
  { match: "instagram", name: "Instagram", what: "Posts, reels and stories", icon: "IG" },
  { match: "tiktok", name: "TikTok", what: "Short videos", icon: "TT" },
  { match: "facebook page", name: "Facebook", what: "The Miss Marilyn page", icon: "FB" },
  { match: "pinterest", name: "Pinterest", what: "Pins that lead to the shop", icon: "Pi" },
  { match: "youtube", name: "YouTube", what: "Read-alongs and shorts", icon: "YT" },
  { match: "etsy shop", name: "Etsy shop", what: "Printables and digital books", icon: "Et" },
  { match: "amazon kdp", name: "Amazon (KDP)", what: "The paperbacks", icon: "Am" },
  { match: "business gmail", name: "Business email", what: "Where every account's mail goes", icon: "@" },
];

/** Accounts phases, folded into the two groups Clara needs. */
export const SET_UP_NOW = ["now", "phase_0"];

/** Kinds of idea. The prefix leads the request text so the team (and the filters) know what it is. */
export const IDEA_KINDS: { id: string; label: string; emoji: string; prefix: string; placeholder: string }[] = [
  { id: "book", label: "Book", emoji: "📖", prefix: "New book idea: ", placeholder: "What happens in it? A line or two is plenty." },
  { id: "printable", label: "Printable", emoji: "🖍️", prefix: "Printable idea: ", placeholder: "Coloring pages, activity sheets, a chart…" },
  { id: "merch", label: "Merch", emoji: "👕", prefix: "Merch idea: ", placeholder: "A shirt, a mug, a plush Miss Marilyn…" },
  { id: "social", label: "Social", emoji: "📣", prefix: "Social idea: ", placeholder: "A post, a reel, something to share…" },
  { id: "business", label: "Business", emoji: "💼", prefix: "Business idea: ", placeholder: "A shop, a partner, a price, a plan…" },
  { id: "other", label: "Anything", emoji: "💡", prefix: "", placeholder: "Anything at all — the team sorts it out." },
];

/** Which kind an idea is, from how its text starts. */
export function ideaKind(body = "") {
  return IDEA_KINDS.find((k) => k.prefix && body.toLowerCase().startsWith(k.prefix.trim().toLowerCase()))?.id ?? "other";
}

/** Series names for each product line. */
export const LINE: Record<string, string> = { OL: "Ollie's Firsts", MM: "The Adventures of Miss Marilyn" };

/** "Ollie's Firsts · Book 1" — the series and book number, when the Sheet has them. */
export const bookNumber = (p?: Record<string, string>) =>
  p ? [LINE[p.line] ?? p.line, p.series_no ? `Book ${p.series_no}` : ""].filter(Boolean).join(" · ") : "";

/** Miss M's Bible: the canon tab's kinds, as section titles and as "add" choices. */
export const CANON_KIND: Record<string, string> = { character: "Characters", place: "Places", prop: "Things", moment: "Moments", style: "The look" };
export const CANON_KIND_ONE: Record<string, string> = { character: "A character", place: "A place", prop: "A thing", moment: "A moment", style: "The look" };

/**
 * The page a question from the team is about: its page number, "cover" for the front cover, or ""
 * for the whole book. Older cover questions have no page number, so the first words decide.
 */
export const askPage = (r: Record<string, string>) => r.page_number || (/^the (front )?cover\b/i.test((r.body ?? "").trim()) ? "cover" : "");

/**
 * A question from the team, split for the panel: one short line Clara can act on ("Fix pages 22–23:
 * too many words") and the rest. The Orchestrator writes the short line first, on a line of its own.
 * An older one-paragraph question gets a plain title from the page it is about.
 */
export function askParts(body = "", pageNumber = ""): { title: string; detail: string } {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const tidy = (t: string) => t.replace(/[.:]$/, "");
  if (lines.length > 1 && lines[0].length <= 70) return { title: tidy(lines[0]), detail: lines.slice(1).join(" ") };
  if (lines.length === 1 && lines[0].length <= 70) return { title: tidy(lines[0]), detail: "" };
  const where = pageNumber === "cover" ? "The front cover" : pageNumber ? `Page ${pageNumber}` : "";
  return { title: where ? `${where}: a question from the team` : "A question from the team", detail: lines.join(" ") };
}

/** Her note as she typed it, without the "Change for page 8–9:" the panel puts in front. */
export const noteText = (body = "") => body.replace(/^(?:Change|Picture change|Picture idea|Layout change) for (?:the front cover|pages? [\d–-]+):\s*/i, "");

/**
 * Where a page's words print, from its picture plan ("text zone: top band", "side column"…).
 * The plan names the calm part of the picture; without one the words sit along the bottom.
 */
export function textZone(brief = ""): "top" | "bottom" | "left" | "right" {
  if (/\btop (?:band|text)|text zone[^.]{0,24}\btop\b/i.test(brief)) return "top";
  if (/\bright (?:column|text zone)|text zone[^.]{0,24}\bright\b/i.test(brief)) return "right";
  if (/\b(?:left|side) (?:column|text zone)|text zone[^.]{0,24}\bleft\b/i.test(brief)) return "left";
  return "bottom";
}
