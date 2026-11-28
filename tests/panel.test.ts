import { describe, expect, it } from "vitest";
import { askPage, askParts, noteText, textZone } from "../apps/web/lib/labels";

describe("askParts: a question from the team, as Clara sees it", () => {
  it("uses the first line as the short ask and the rest as the detail", () => {
    expect(askParts("Pages 22–23: too many words\nYour words come to 78.\nAbout 50 fit.", "22"))
      .toEqual({ title: "Pages 22–23: too many words", detail: "Your words come to 78. About 50 fit." });
  });
  it("keeps a short one-line question whole", () => expect(askParts("Should Grandpa Otter wear glasses?")).toEqual({ title: "Should Grandpa Otter wear glasses?", detail: "" }));
  it("titles an old one-paragraph question by its page", () => {
    const old = "Page 24 of Book 1 (the last page): tap Words & pictures, open Book 1 and go to page 24. This page will show a real photo of Miss Marilyn.";
    expect(askParts(old, "24")).toEqual({ title: "Page 24: a question from the team", detail: old });
    expect(askParts(old, "cover").title).toBe("The front cover: a question from the team");
    expect(askParts(old).title).toBe("A question from the team");
  });
});

describe("askPage: where a question opens", () => {
  it("is its page number when it has one", () => expect(askPage({ page_number: "22", body: "x" })).toBe("22"));
  it("is the cover for an old cover question with no page", () => expect(askPage({ page_number: "", body: "The front cover of Book 1: tap Words & pictures…" })).toBe("cover"));
  it("is the whole book otherwise", () => expect(askPage({ page_number: "", body: "Who is the author?" })).toBe(""));
});

describe("noteText: her note without the panel's prefix", () => {
  it("drops the page prefix", () => {
    expect(noteText("Change for pages 8–9: remove the letter C")).toBe("remove the letter C");
    expect(noteText("Change for page 18: please add Gussie")).toBe("please add Gussie");
    expect(noteText("Change for the front cover: bigger title")).toBe("bigger title");
  });
  it("leaves any other note alone", () => expect(noteText("Papa should look happier here.")).toBe("Papa should look happier here."));
});

describe("textZone: where a page's words print", () => {
  it("reads the zone from the picture plan", () => {
    expect(textZone("Sneeze moment. Text zone: top band.")).toBe("top");
    expect(textZone("Two-page picture with p15: one picture across both pages, left text zone, fold 8% clear.")).toBe("left");
    expect(textZone("Wide playground; calm side column for the words")).toBe("left");
  });
  it("puts the words along the bottom when the plan doesn't say", () => expect(textZone("Papa pushes the swing.")).toBe("bottom"));
});
