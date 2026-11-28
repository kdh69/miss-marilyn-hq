# Picture-book layout
Last reviewed: 2026-11-28

How the best picture books map their pages, set their words and use the page turn, and what KDP
needs, so our books read like them. Researched 2026-11-28 for Kyle ("we need to do a way better
job researching the best children's books"). Outside advice is labelled unproven until a book of
ours confirms it; KDP and the Copyright Office are official.

## Rules

- Page 1 is a right-hand page facing the blank inside of the front cover: a single title page (title, series line, author, small vignette), never half of a two-page picture. [official, checked 2026-11-28] [KDP front matter](https://kdp.amazon.com/en_US/help/topic/GDDYZG2C7RVF5N9J)
- Every book carries a copyright block: © holder and year, "All rights reserved", ISBN line, credits, in Andika 9–10 pt. Book 1 sets it under the dedication on p2. [official, checked 2026-11-28] [Circular 3](https://copyright.gov/circs/circ03.pdf)
- From Book 2, start the story on pp. 2–3 and move the copyright and dedication to the foot of p24 (or under the title on p1): that gives 11 full story spreads instead of 10 and a half. Book 1 keeps its map, because moving pages now means redrawing. [unproven, checked 2026-11-28] [Raven 2020](https://hadleyhouse.substack.com/p/designing-a-childrens-book)
- End every page on a full stop: never split a sentence across a page turn, and no "…" the next page doesn't pay off. [unproven, checked 2026-11-28] [Bluemle, PW 2018](https://blogs.publishersweekly.com/blogs/shelftalker/?p=26422), [Gecko Press 2024](https://geckopress.com/earning-the-turn/)
- Put the setup on a right-hand (odd) page and the payoff after the turn on the next even page: each "Achoo" tickle on the right, "ACHOO!" overleaf. [unproven, checked 2026-11-28] [Neolemon](https://www.neolemon.com/blog/picture-book-pacing-emotion)
- Vary the rhythm: mix two-page pictures with single-page pairs, and plan one quiet, low-word page just before the big moment. [unproven, checked 2026-11-28] [Hinz 2020](https://picturebookbuilders.com/?p=376437)
- Give the last line room: short, alone, on calm art or cream on p23. [unproven, checked 2026-11-28] [Bluemle, PW 2018](https://blogs.publishersweekly.com/blogs/shelftalker/?p=26422)
- Set the words in a calm area the picture leaves open (sky, grass, a wall), the same zone for the same kind of page; a cream panel over the art is the fallback, not the default. [unproven, checked 2026-11-28] [Raven 2020](https://hadleyhouse.substack.com/p/designing-a-childrens-book)
- Keep faces, paws and words out of the middle of a two-page picture (the fold) and inside KDP's margins. [official, checked 2026-11-28] [KDP paperback setup](https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6)
- Make the interior with `npm run layout -- <id> --final`: the print pages are the same templates as the panel's Read the book, Chrome writes 8.625 × 8.75 in pages with the fonts embedded, and preflight runs. Book 1's proof on 2026-11-28: 24 pages, 62 MB, 90 s; the two finals at full resolution, the sketches at 80 to 117 DPI (finals fix that). [proven, checked 2026-11-28] [layout.ts](../../apps/backend/src/layout.ts)
- No blur, mask or filter on a print page: Chrome writes them as 72 DPI images (Book 1 proof, 2026-11-28). Soft see-through gradients come out as small inline images; preflight skips those and checks every picture. [proven, checked 2026-11-28] [preflight.py](../../apps/backend/preflight/preflight.py)
- Check the first finished PDF in KDP's Print Previewer before the cover is built; nothing on p24 may depend on being the last physical page (KDP can add blank pages after it). [official, checked 2026-11-28] [KDP blank pages](https://kdp.amazon.com/en_US/help/topic/GUU6HFZG3BZ5GRTY)

## Page maps

| Page | Book 1 (as planned) | Book 2 onward (recommended) |
|---|---|---|
| Inside front cover | blank | blank |
| 1 (right) | title page | title page (dedication line optional) |
| 2 | dedication + copyright block | story spread 1 starts (pp. 2–3) |
| 3–23 | story | story spreads to pp. 22–23; last line alone on p23 |
| 24 (left) | Meet the Real Miss Marilyn | Meet the Real Miss Marilyn + copyright block in small type |
| Inside back cover | blank | blank |

- A 32-page book usually gives 12 story spreads after endpapers, title and copyright; separate endpapers free about two more. [unproven, checked 2026-11-28] [Reedsy](https://reedsy.com/blog/guide/how-to-self-publish-a-childrens-book/children-book-template/)
- In KDP's order the title page is a right-hand page and the copyright page is the first left-hand page after it, with no page number. [official, checked 2026-11-28] [KDP front matter](https://kdp.amazon.com/en_US/help/topic/GDDYZG2C7RVF5N9J)
- KDP paperbacks don't print on the inside covers (forum evidence only; settle it with our first proof copy). [unproven, checked 2026-11-28] [Adobe forum](https://community.adobe.com/t5/indesign-discussions/amazon-kdp-book-export-issue-first-page-on-the-left-side-stays-on-the-right-side-in-final-export/m-p/14433038)

## Words and type

- Picture books set type anywhere from 12 to 48 pt; our 22 pt Andika, at most 5 lines, is inside that range. [unproven, checked 2026-11-28] [Collett 2022](https://hadleyhouse.substack.com/p/what-type-size-should-i-use)
- Read-aloud classics are short: The Very Hungry Caterpillar about 221 words, Where the Wild Things Are about 335, Goodnight Moon about 130. Our ~328 words with at most 48 on a spread fits. [unproven, checked 2026-11-28] [TeachingBooks](https://library.teachingbooks.net/tb.cgi?tid=7099)
- Reviewers mark self-published books down for words crammed into busy art, dark text on dark art, fussy fonts and characters that change between pages. [unproven, checked 2026-11-28] [ReadItDaddy 2018](https://readitdaddy.blogspot.com/2018/05/zen-and-art-of-self-publishing-part-3.html)
- Complaints about AI picture books: no humour, no tension, flat characters. The words and the page turns carry that, not the pictures. [unproven, checked 2026-11-28] [Futurism 2026](https://futurism.com/artificial-intelligence/parents-horrified-ai-children-book)

## KDP numbers

- Page size with bleed is trim + 0.125 in wide and + 0.25 in tall: 8.625 × 8.75 in for our 8.5 × 8.5 trim, which our files already use. [official, checked 2026-11-28] [KDP paperback setup](https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6)
- For 24 to 150 pages the gutter margin is at least 0.375 in, and with bleed the outside margins at least 0.375 in; our 0.5 in text margin passes. Minimum 24 pages. [official, checked 2026-11-28] [KDP paperback setup](https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6)

## Open questions

- How often do top books set words on the art rather than on plain paper? No study found; compare five bestselling playground or friendship books page by page. [unproven, checked 2026-11-28]
- Does Book 1 follow the turn rules? Check every page end and every Achoo setup against the rules above before the layout task. [unproven, checked 2026-11-28]
