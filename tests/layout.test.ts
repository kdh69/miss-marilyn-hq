import { describe, expect, it } from "vitest";
import { copyrightLine, isSound, layoutBook, notHers, openings, pageKind } from "../apps/web/lib/layout";

const product = { product_id: "MM-B02", title: "Miss Marilyn Makes a Friend", author_name: "Clarette Kiddle" };
const page = (n: number, extra: Record<string, string> = {}) => ({ page_id: `MM-B02-p${n}`, product_id: "MM-B02", page_number: String(n), text_draft: "", text_final: "", art_brief: "", art_id: `art-${n}`, ...extra });

describe("pageKind: which template a page gets", () => {
  it("makes page 1 the title page", () => expect(pageKind(page(1), 24)).toBe("title"));
  it("makes page 2 the dedication and copyright page when it carries them", () => {
    expect(pageKind(page(2, { text_final: "For Gussie.\n\n© 2026. All rights reserved." }), 24)).toBe("front");
    expect(pageKind(page(2, { art_brief: "Quiet cream dedication page" }), 24)).toBe("front");
  });
  it("makes Meet the Real Miss Marilyn the photo page", () => expect(pageKind(page(24, { text_draft: "Meet the Real Miss Marilyn\n\nShe is a real cat!" }), 24)).toBe("photo"));
  it("lets the picture plan choose a vignette", () => expect(pageKind(page(5, { art_brief: "Swings. Layout: vignette." }), 24)).toBe("vignette"));
  it("puts the picture to the edges otherwise", () => expect(pageKind(page(5, { art_brief: "Swings. Text zone: top band." }), 24)).toBe("full"));
});

describe("layoutBook", () => {
  const pages = [
    page(1, { text_final: "Miss Marilyn Makes a Friend\nThe Adventures of Miss Marilyn, Book 1" }),
    page(2, { text_final: "For every sunny day at the playground.\n\nMiss Marilyn Makes a Friend\nAll rights reserved." }),
    page(3, { text_final: "Miss Marilyn sat in the sun.", art_brief: "Window seat. Text zone: top band." }),
    page(4, { text_draft: "The team's words.", art_brief: "Two-page picture with p5: the gate." }),
    page(5, { art_brief: "NO TEXT. Right half of the two-page picture with p4." }),
    page(6, { text_final: "ACHOO!\nMiss Marilyn sneezed." }),
  ];
  const laid = layoutBook(pages, product, { year: "2026" });

  it("sets the title page from the book, with page 1's series line", () => {
    expect(laid[0].title).toEqual({ title: "Miss Marilyn Makes a Friend", series: "The Adventures of Miss Marilyn, Book 1", author: "Clarette Kiddle" });
  });
  it("splits the dedication from the copyright block, and adds the copyright line if it's missing", () => {
    expect(laid[1].front?.dedication).toBe("For every sunny day at the playground.");
    expect(laid[1].front?.copyright.at(-1)).toBe(copyrightLine("2026", "Clarette Kiddle"));
  });
  it("puts odd pages on the right and even pages on the left", () => expect(laid.map((p) => p.side)).toEqual(["right", "left", "right", "left", "right", "left"]));
  it("reads the text zone from the picture plan", () => expect(laid[2].zone).toBe("top"));
  it("marks both halves of a two-page picture", () => expect([laid[3].spread, laid[4].spread]).toEqual(["left", "right"]));
  it("flags a page still in the draft's words in a proof", () => expect([laid[2].draft, laid[3].draft]).toEqual([false, true]));
  it("prints only Clara's words in the final file", () => expect(layoutBook(pages, product, { final: true })[3].lines).toEqual([]));
  it("sets sound words on their own large line", () => expect(laid[5].lines).toEqual([{ text: "ACHOO!", sound: true }, { text: "Miss Marilyn sneezed.", sound: false }]));
  it("lists the pages that keep the print file from being made", () => expect(notHers(pages)).toEqual([4]));
});

describe("openings: how the book opens in a reader's hands", () => {
  it("puts page 1 alone on the right, then 2–3, 4–5…", () => {
    const o = openings([1, 2, 3, 4, 5, 6].map((n) => ({ n })));
    expect(o.map((x) => [x.left?.n, x.right?.n])).toEqual([[undefined, 1], [2, 3], [4, 5], [6, undefined]]);
  });
});

describe("isSound", () => {
  it("knows a sneeze", () => { expect(isSound("ACHOO!")).toBe(true); expect(isSound("A-choo!!")).toBe(true); });
  it("leaves a sentence alone", () => expect(isSound("Achoo, said Gussie.")).toBe(false));
});
