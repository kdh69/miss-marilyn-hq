/**
 * How each page of a book is laid out in print. Pure (no Sheet access), so the print pages, Read the
 * book and the tests share one set of rules. The templates that draw them are components/BookPage.tsx.
 *
 * Geometry (KDP, 8.5 × 8.5 in with bleed): each page file is 8.625 × 8.75 in. The 0.125 in bleed is
 * on the top, the bottom and the outside edge only: the right side of a right-hand (odd) page, the
 * left side of a left-hand (even) page. Words stay 0.5 in inside the trim. docs/knowledge/layout.md
 * holds the reasons; formats/picture-book.json the numbers.
 */
import { textZone } from "./labels";
import { partnerOf } from "./spreads";

type Row = Record<string, string>;

export const PAGE = { trim: 8.5, bleed: 0.125, safe: 0.5, width: 8.625, height: 8.75 } as const;

/**
 * title: page 1, the title, series and author over a small quiet picture.
 * front: the dedication and the copyright block on cream, no picture.
 * full: the picture to the edges, the words on its calm part (a two-page picture's halves are full pages).
 * vignette: the picture floats on cream, the words beneath it.
 * photo: Meet the Real Miss Marilyn.
 */
export type PageKind = "title" | "front" | "full" | "vignette" | "photo";
export type Zone = "top" | "bottom" | "left" | "right";

export type LaidPage = {
  n: number;
  pageId: string;
  side: "left" | "right";
  kind: PageKind;
  artId: string;
  /** Lines of words, as they will print. Sound words ("ACHOO!") are set large on their own line. */
  lines: { text: string; sound: boolean }[];
  zone: Zone;
  /** The page shows the team's draft, not Clara's words: fine in a proof, never in the print file. */
  draft: boolean;
  /** Half of a two-page picture, and which half. */
  spread?: "left" | "right";
  title?: { title: string; series: string; author: string };
  front?: { dedication: string; copyright: string[] };
  photo?: { heading: string; photoId: string };
};

/** "ACHOO!", "Achoo!!", "A-CHOO!": a sound word that gets its own large line (style guide section 3). */
export const isSound = (line: string) => /^a+[\s-]*choo+!*$/i.test(line.trim());

const words = (p: Row) => (p.text_final || p.text_draft || "").trim();
const splitLines = (text: string) => text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((t) => ({ text: t, sound: isSound(t) }));

/** Which template a page uses. A picture plan can choose with "Layout: vignette" or "Layout: full". */
export function pageKind(p: Row, total: number): PageKind {
  const n = Number(p.page_number), brief = p.art_brief ?? "", text = words(p);
  if (n === 1) return "title";
  if (/^\s*meet the real\b/i.test(text) || /\bphoto page\b/i.test(brief)) return "photo";
  if (n === 2 && (/©|all rights reserved/i.test(text) || /\bdedication\b/i.test(brief))) return "front";
  const chosen = brief.match(/\blayout:\s*(vignette|full)\b/i)?.[1]?.toLowerCase();
  if (chosen) return chosen as PageKind;
  return n === total && /photo/i.test(brief) ? "photo" : "full";
}

/** The copyright line every book carries (lesson L-0053): "Text © 2026 Clarette Kiddle." */
export const copyrightLine = (year: string, holder: string) => `Text © ${year}${holder ? ` ${holder}` : ""}.`;

/**
 * Every page of a book, laid out. `final`: only Clara's words (text_final), as the print file must;
 * otherwise a proof, where a page still in the draft's words shows them and says so.
 */
export function layoutBook(pages: Row[], product: Row, opts: { final?: boolean; photoId?: string; year?: string; series?: string } = {}): LaidPage[] {
  const sorted = [...pages].sort((a, b) => Number(a.page_number) - Number(b.page_number));
  const total = sorted.length;
  return sorted.map((p) => {
    const n = Number(p.page_number);
    const kind = pageKind(p, total);
    const text = opts.final ? (p.text_final ?? "").trim() : words(p);
    const draft = !opts.final && !(p.text_final ?? "").trim() && !!text;
    const partner = partnerOf(p);
    const spread = partner === n + 1 && n % 2 === 0 ? "left" : partner === n - 1 && n % 2 === 1 ? "right" : undefined;
    const base: LaidPage = {
      n, pageId: p.page_id, side: n % 2 ? "right" : "left", kind, artId: p.art_id ?? "", lines: [], zone: textZone(p.art_brief), draft, spread,
    };
    if (kind === "title") {
      // The title is the book's; a line of page 1 that names the series ("…, Book 1") is the series line.
      const series = text.split(/\n+/).map((l) => l.trim()).find((l) => l && l !== product.title && /\bbook\s+\d+\b/i.test(l));
      return { ...base, title: { title: product.title ?? "", series: series || opts.series || "", author: product.author_name ?? "" } };
    }
    if (kind === "front") {
      const [dedication = "", ...rest] = text.split(/\n\s*\n/).map((b) => b.trim());
      const block = rest.join("\n").split(/\n+/).map((l) => l.trim()).filter(Boolean);
      const copyright = block.some((l) => l.includes("©")) ? block : [...block, copyrightLine(opts.year ?? String(new Date().getFullYear()), product.author_name ?? "")];
      return { ...base, front: { dedication, copyright } };
    }
    if (kind === "photo") {
      const body = text.split(/\n+/).map((l) => l.trim()).filter((l) => l && !/^\[.*\]$/.test(l));
      const heading = /^meet the real/i.test(body[0] ?? "") ? body.shift()! : "Meet the Real Miss Marilyn";
      return { ...base, artId: opts.photoId || base.artId, lines: splitLines(body.join("\n")), photo: { heading, photoId: opts.photoId ?? "" } };
    }
    return { ...base, lines: splitLines(text) };
  });
}

/** Pages whose words would print from the draft: the print file can't be made until they're hers. */
export const notHers = (pages: Row[]) => pages.filter((p) => (p.text_draft ?? "").trim() && !(p.text_final ?? "").trim() && !/^NO TEXT/i.test(p.art_brief ?? "")).map((p) => Number(p.page_number));

/**
 * How the book opens in a reader's hands: page 1 alone on the right, then 2–3, 4–5…, and the last
 * page alone on the left if the count is even.
 */
export function openings<T extends { n: number }>(laid: T[]): { key: string; left?: T; right?: T }[] {
  const by = new Map(laid.map((p) => [p.n, p]));
  const last = Math.max(0, ...by.keys());
  const out: { key: string; left?: T; right?: T }[] = [];
  if (by.has(1)) out.push({ key: "1", right: by.get(1) });
  for (let n = 2; n <= last; n += 2) {
    const left = by.get(n), right = by.get(n + 1);
    if (left || right) out.push({ key: String(n), left, right });
  }
  return out;
}
