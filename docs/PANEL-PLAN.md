# Panel redesign: Clara's view and Kyle's view

Goal: phone and desktop equally good. Not a phone layout stretched to a desktop, and not a
desktop layout squeezed onto a phone. Each screen is laid out for both: the phone gets a bottom
tab bar, one column, a sticky save button and stacked rows; the desktop gets a sidebar, the
editor beside the art, tables, and keyboard arrows to move between pages.

Why: the old panel was a long scroll of cards with no clear next step. Only four of the eight
tabs fit on a phone, the Today page spent a whole screen on stat tiles before anything Clara
could act on, and the book editor sat below a grid of six page thumbnails. Clara's priorities,
in order, are: **write and edit books → see progress → jot ideas → accounts, socials and a
to-do list → money**. The panel reads in that order on every screen size.

Status: everything below is built (branch `panel-view-toggle`), including the follow-up pass
in section 11. What's left is polish from real use: Clara's first session on her phone will
tell us which words still read wrong.

The view toggle (done): Kyle's sidebar has a *Viewing as: Clara / Kyle* switch. It changes what
is rendered, never who is writing; server actions always use the signed-in identity. Clara never
sees the switch. Preview mode (no sign-in) defaults to Clara's view.

## 1. Two views, one app

| | Clara's view | Kyle's view |
| --- | --- | --- |
| Bottom tabs (phone) / sidebar (web) | **Books · Progress · Ideas · To-do · Money** | **Books · Progress · Inbox · System · Money** |
| Home | Books, with a "Needs you" strip on top | Inbox (routing, QC escalations, spend, halts) |
| Language | Plain words, no IDs, no status codes | IDs, task statuses, log, config |
| Writes | Book text, answers, notes, ideas, photos | Everything Clara can, plus routing, pause/resume, accounts |

Clara's "Needs you" strip replaces the Today page. It is one row per item: what it is, one button.
When empty it says so in one line and gets out of the way. Today's content moves into the
tabs where it belongs: approvals and questions attach to the book they are about, photos
attach to the request that asked for them, "Tell the team" becomes Ideas.

## 2. Books (the command center)

**Shelf** (`/books`): one tile per book with cover art or a placeholder, the stage in plain
words ("Writing · 4 of 12 pages are yours"), and a "Needs you" badge if anything is waiting.
Tap to open. Clara can **Start a new book**: title, who it's about, lesson, age range. That
writes a `book_plan` request (kind `idea`, product_id blank) for the Orchestrator; the Sheet's
`products` row is created by the backend after Kyle OKs it, so the panel still never writes
`tasks`.

**Book** (`/books/[id]`), phone layout top to bottom:
1. Title, stage, one-line status ("Art for pages 3–6 is being drawn").
2. "Needs you" for this book: approvals and questions, inline, one button each.
3. **Page strip**: horizontal, thumb-sized, with a dot on pages already in her words.
   Swipe or tap to move. Arrows + page counter ("Page 4 of 12").
4. **The page**: art large, then her text, then a save button that is always visible (sticky on
   phones). Autosave on blur after a short delay; "Saved" confirmation; conflict message if a
   bot changed the row (`Core.update` returns false).
5. "Show the AI draft" collapsed below her words. "Use the draft" copies it in.
6. "Note on this page" and the page's conversation, collapsed by default.
7. Book-wide: "Tell the team about this book" and the thread, collapsed.

Web gets the same order, with the art and her words side by side and the page full width;
the book thread sits below it. The data model does not change: `pages.text_final*` stays Clara's, `text_draft` the AI's.

Smaller editor wins: bigger type (17px) in the textarea, no "Sign in to edit" copy in her view
(preview mode says "Preview only"), save errors in words she can act on.

## 3. Progress

One list, grouped by book, each book a card with a stage track:
**Story → Art → Layout → Publish → On sale**, the current stage lit (cover art counts as Art,
cover layout as Layout). Under it,
at most three lines: what's happening now, what's waiting on her, what's next. Stage comes from
`tasks.task_type` and status, mapped in `lib/data.ts` (`STAGES` already exists; label it).
No task table, no log in Clara's view. Kyle's Progress keeps the open-task table and log, plus
QC results and attempts.

## 4. Ideas

A notepad: a big text box at the top ("Jot an idea"), then her ideas newest first, each with
where it went ("Kyle saw it", "Team is on it", "Became: Book 2"). Backed by `requests` with
kind `idea` (and `rule` for "always do this", shown as a second tab "House rules"). Scout's
research shows here as "Ideas from the team" cards she can accept ("Make this a book" → an
`idea` request citing the `research_id`). Dismiss is left out: it would mean the panel writing
the `research` tab, which the panel rules don't allow. Scout's own review marks it instead.
The Trends tab goes away in her view.

## 5. To-do, accounts and socials

**To-do**: her open items in date order, each one tappable to where she does it (a book, an
account, a photo request). Sources: `mom_queue` items without an answer, `requests` to her
without a reply, `accounts` owned by Clara with status `todo`/`in_progress`, and `content` rows
scheduled this week. A checkbox finishes what the panel is allowed to finish (`mom_queue`
Done, request reply, Clara's own accounts). This needs one new write: Clara may set status on
accounts she owns (today only Kyle can).

**Accounts & socials**: same page, lower half. Per service: a two-letter tile (no brand
logos), status, an "Open" link to the service's sign-in page (a small map in `lib/labels.ts`;
the accounts tab has no URL column), and the login email. Grouped "Set up now / Later" instead of phase
codes. Passwords stay out, as now.

**Schedule**: the content calendar (`content` rows approved or scheduled) as a week strip at
the top of To-do.

## 6. Money

Unchanged in substance, simpler in words: "Sales so far", "Spent so far", "Profit", then per
book. Bot spend today moves to Kyle's view only. Shows "Sales start after launch" until the KDP
and Etsy imports land.

## 7. Kyle's view

Technical and dense is fine. Inbox = messages to route + escalations + QC fails + halts +
spend. System = pause/resume, config, backend health (last tick from `log`), integrity notes.
Books and Progress reuse Clara's components with IDs and statuses turned on.

## 8. Mobile shell

- Bottom tab bar on phones (five tabs, icons + labels), sidebar on web. Toggle lives in a
  small account sheet (tap the avatar) on phones, in the sidebar on web.
- Sticky page header with the back link and the one primary action.
- Cards flatten to full-width sections with 16px gutters; no two-column grids under 768px.
- Minimum tap target 44px; inputs 16px+ so iOS doesn't zoom.
- No horizontal page scroll anywhere; tables become stacked rows on phones.

## 9. Build order (all done)

1. **Shell**: bottom tabs, role-based tab sets, account sheet, Today removed. Old routes
   (`/messages`, `/next`, `/trends`, `/accounts`) redirect to their new homes.
2. **Book editor**: page strip + single page + sticky save + autosave + draft toggle.
3. **Needs you strip** on the shelf and inside each book.
4. **Progress** stage track per book.
5. **Ideas** notepad + Scout cards.
6. **To-do + Accounts** with Clara's account write (owner check in `setAccountStatus`) and the
   week strip.
7. **Money** copy pass.
8. **New book** flow (one `idea` request row).

## 10. Phone vs desktop checklist

| | Phone | Desktop |
| --- | --- | --- |
| Navigation | bottom tab bar, 6 tabs, icons + labels | sidebar, same 6 |
| Account / view switch | avatar → sheet | bottom of sidebar |
| Book editor | art, then words, Save rides above the tab bar while unsaved | art beside words, Save inline, ← → keys change page |
| Tables | stacked label/value rows | real tables |
| Header actions | stack under the title | sit to the right of the title |
| Inputs | 16px so iOS doesn't zoom | inherit |
| Sideways scroll | none (checked) | none (checked) |

## 11. Follow-up pass

- **Untouched drafts are never saved as her words.** A page with only the AI draft saves only
  after she edits it or taps "Use the draft". Before this fix, the editor autosaved the draft
  as `text_final` two seconds after opening the page.
- **No lost words.** Switching pages (arrows, strip, swipe) saves what she typed; closing the
  browser tab with unsaved words asks first; a failed save keeps her words and says so.
- **Swipe** the art left or right to turn pages on a phone.
- **Sticky back bar** on phones: "← All books" and the title stay under the top bar.
- **To-do ticks** close Done-type asks (photos, rewrite) and her own accounts. Approvals and
  publish asks have no tick: they open the book, so she sees what she is OK-ing.
- **Accounts** grouped "Set up now / Later", with Open links.
- **Her notes say where they went**: "Kyle saw it", "Sent to the team", "Team is on it".
- **New book** asks for an age range. The book thread is collapsed under "Talk to the team".
- **Kyle**: QC result and attempts in Progress; recent backend notes on System.

## 12. Overview tab (added after review)

The old Today page was missed: a single screen that says what's up. It's back as **Overview**,
the first tab and the home page for both views (six tabs now; labels still fit on a 375px
phone). It replaces "Books is home" from section 1.

- **Clara:** greeting and one line; four numbers (needs you, books going, pages in her words,
  sales); *Keep writing* → opens her next draft-only page directly (`/books/[id]?page=N`);
  "Needs you"; *Tell the team*; photos; each book's stage track; coming up; Scout's latest.
- **Kyle:** to route, stuck, on Clara, bots today; his questions; *Tell the bots*; books;
  coming up; latest activity and last backend tick.
- On phones the numbers are one compact strip, so *Keep writing* and "Needs you" are on the
  first screen. On desktop they are the big tiles, with what-to-do on the left and
  where-things-are on the right.
- The Books shelf drops its "Needs you" strip (it lives on Overview and inside each book) and
  links back to Overview when something is waiting.

## 13. Merged with main (family view, costs rule)

Main gained a family role and a costs rule while this was being built. Both hold in this design:

- **Family** (Google `:family` or the family password) sees Overview, Books and Progress, read-only:
  no message boxes, no page editing, no ideas, to-do, inbox, system or money.
- **Costs are Kyle's.** Clara's Money tab shows sales only; costs, profit and bot spend are on Kyle's.
- Every write still goes through `editor()`; `viewer()` only decides what is shown.

## 14. Clara's flow (after talking it through with her)

Clara's panel now follows how a book actually gets made. Her tabs are the steps:

**Overview → Ideas → Script → Illustrations → Building → Full book review**

- **Overview:** *Up next*, one line per book with the action for its step (approve the script,
  approve the cover, look over the layout, give the final OK), then what needs her, Tell the team,
  photos, every book's step track (tap a step to jump there), coming up, Scout.
- **Ideas** is the HQ for every idea, not just books: Book, Printable, Merch, Social, Business or
  Anything. The kind leads the text ("Merch idea: …") so the team and the filters know what it is;
  no new columns. A book idea asks for a working title, lesson and ages and becomes a book. The
  Orchestrator prompt says what to do with each kind.
- **Script:** the whole script on one screen, page by page, each page editable in her words
  (autosave; the untouched draft is never saved as hers). Approving the script (the story's
  `rewrite` ask → Done) is what starts the illustrations. "Drop it" is hidden here so a whole
  story can't be cancelled by a mis-tap. A warning shows how many pages are still the draft's
  words, because only her words print.
- **Script, after Clara's first look:** the book's series and number head it ("Ollie's Firsts ·
  Book 1"). Two tabs: *Page by page* (each page: the picture plan, her words in a tall box, *Save &
  approve*; a saved page folds to a thin "✓ Approved" line with Edit) and *All text* (the whole
  script in one box split by "Page N" lines; saving sends back only the pages she changed, and a
  missing "Page N" line blocks the save). Each page has *Suggest the picture*: her idea goes to the
  team as a note on that page ("Picture idea for page 3: …") and shows under the picture plan.
- **Illustrations, same treatment:** book number and a cover thumbnail head it. Two tabs: *Page by
  page* (each picture large, her words beside it, the picture plan, *Approve picture* or *Ask for a
  change*; an approved picture folds to a thin "✓ Approved" line with a thumbnail and Edit) and
  *All pictures* (every picture at once, ✓ on approved ones; tap one to open its page). A picture
  approval is a done note in `requests` ("Picture approved for page 3."), so it needs no new column
  and gives the team no work; a newer picture on that page clears it. A change request goes to the
  team as "Picture change for page 3: …". Sample mode shows placeholder pictures for Ollie pages 1–8.
- **Building, same treatment:** book number and cover at the top, the layout approval, then *Page
  by page* (each page as it will print: the picture with her words set beneath it, draft-only words
  flagged because they won't print; *Approve page* or *Ask for a layout change*; approved pages fold
  to a thin "✓ Approved" line) and *Whole book* (every finished page at once). A page's layout
  approval ("Layout approved for page 3.") clears if its picture, her words or the interior PDF
  change after it. Illustrations and Building share one component (`PageTabs`, picture or layout mode).
- **Illustrations:** pages drawn so far, the cover, and the cover approval. Tap a page to look
  closer or ask for a change.
- **Building** and **Full book review** use the book page view (picture + her words, page by
  page), as on a book's own page. Building adds what's being put together, the print files and
  the layout approval; Review adds a checklist (all pages hers, all drawn, layout approved) and the
  final OK — nothing publishes without it.
- Each step page has a row of books: the ones on this step first, a dot where one needs her.
- Tab badges count what's waiting on each step. All books, Progress, To-do & accounts and Money
  moved to **More** (sidebar on desktop, the avatar sheet on a phone).
- Kyle keeps his tabs; the steps are under his More. Family doesn't see the step pages.
- A book's step is the earliest step with open work; tasks outside the steps (a photo request)
  don't move it. Steps and their task types live in `STAGE_TRACK` in `apps/web/lib/labels.ts`.

## 15. Full book review, and the steps tied together

- **Full book review, same treatment:** book number and cover, then a checklist built from every
  earlier step — pages in her words (Script), pictures approved (Illustrations), finished pages
  approved and layout approved (Building). Each unfinished line links back to its step. The final
  OK sits under it; if steps are unfinished it says so, but the call is hers. Two tabs: *Read it*
  (the book from the cover, one printed page at a time: arrows, swipe, ← →; a "Something to
  change on this page?" note that goes to the team) and *Whole book* (every page at once; tap one
  to read from there).
- **Back / Next step** at the bottom of every step page, for the same book (Script → Illustrations
  → Building → Full book review → the whole book).
- **Up next** on the Overview sees the per-page work too: "Approve 7 pictures", "Look over 11
  finished pages", "Read the whole book, start to finish".

The flow end to end: an idea (Ideas) → the team plans it → Script (her words, approve) →
Illustrations (approve pictures and the cover) → Building (approve each finished page and the
layout) → Full book review (read it, final OK) → published. Every approval is hers; nothing
publishes without the final OK.

## 16. The studio (2026-11-28): how Clara makes a book, and the one place she does it

Sections 12 to 15 gave every step its own page. In use that was too many places: Clara couldn't
tell Building from Full book review, the team's questions read like instructions for the website,
and the cover wasn't a page she could open. This replaces them for her view. Kyle's ask: it should
feel like book-writing software he could sell.

**How she makes a book, and where:**

| What she does | Where | What she sees |
| --- | --- | --- |
| Has an idea | Ideas | a box to type in |
| Writes the words | Words & pictures → **Script** | only the words, every page down one sheet; saves as she types |
| Goes through the pages | Words & pictures → **Edit pages** | the open book: words left, picture right, the front cover first; two buttons |
| Looks over the pictures | Words & pictures → **Pictures** | every picture at once; tap one to open its page |
| Reads the finished book, gives the final OK | **Read the book** | the book as it opens in a reader's hands, words on the pictures |
| Shares it | Social (and Launch under More) | posts ready to paste |

Her menu is Home · Ideas · Words & pictures · Read the book · Social. Building has no tab of
hers: it is the team's work, and its one decision (the layout) sits on Read the book with the
final OK. `/build` still exists for Kyle; for Clara it and `/books/[id]` redirect.

**Rules of the studio** (`components/Studio.tsx`, `Manuscript.tsx`, `BookReader.tsx`, `book.tsx`):

- **The book never moves.** The open book keeps the shape of two square pages whatever is on
  them, the arrows sit beside it and the buttons under it, so turning a page changes nothing else
  on screen. Nothing scrolls the window to the top.
- **One strip of pages, the cover first**, then every page or two-page picture, then Finish. A
  green tick is checked, an orange dot is waiting on her. The address keeps the page
  (`/script?book=MM-B02&page=22`), so a link from Home lands on it.
- **Two buttons everywhere:** Looks good (the words become hers, the picture is approved, the
  team's question on that page is answered) and Something's wrong (one box). The cover works the
  same way (`approveCover`: a "Cover approved." note under page `cover`).
- **The team's questions sit on the page they're about.** A question is a short first line plus a
  sentence of detail (`askParts` in `lib/labels.ts`; the Orchestrator's file says how to write
  one). Home lists the first line only and opens that page. With a question open, Looks good
  replies "Looks good." and the second button becomes Answer the team.
- **Her notes come back to her:** a change she asked for shows on that page as "You asked: … · the
  team is on it" until the team closes it.
- **The panel counts words.** Two facing pages over the format's limit (`maxWordsPerSpread`) say so
  on the page, so the team doesn't have to ask.
- **Every tap says what it did and can be undone** (2026-11-28, after Clara's first full pass): a
  dark bar at the bottom, "Page 6: your words saved, picture approved · Undo", for about nine
  seconds. Undo puts her words back as they were (even to the team's draft), writes a "Picture
  approval withdrawn" or "Cover approval withdrawn" note that outranks the approval, reopens a
  question she answered, withdraws a note the team hasn't started, or un-answers a card the backend
  hasn't acted on (`restorePageText`, `withdrawApproval`, `undoReply`, `withdrawMessage`,
  `unanswerItem` in `app/actions.ts`).
- **"I'm happy with the words" asks once more** ("This tells the team your words are final.
  Ready?") and then offers Undo; it answers only story tasks still waiting on her.
- **A page with many words makes the book taller**, never cuts them off or scrolls inside the page
  (page 24 on 2026-11-28).
- **One "I'm happy with the words"** on the Finish stop and under the script answers every open
  story ask for the book (`approveWords`), so two rewrites waiting at once are one tap.
- **Read the book is the print file.** Page 1 alone on the right facing the blank inside cover,
  then 2–3, 4–5…, each page drawn by the same template as the PDF (next section).

Not built yet: choosing between several versions of one picture (the Pictures view shows the
current one).

## 17. Print pages: one template for the proof and the PDF (2026-11-28)

Kyle: "the pdf version should look good… what's a more professional, best-in-class way to show
this?" Answer: the panel and the print file share one set of page templates, so Clara proofs the
exact pages KDP gets.

- **Rules:** `lib/layout.ts` decides each page's template from the Sheet: page 1 title (title,
  series line, author, a small soft-edged picture), page 2 dedication and copyright on plain paper,
  story pages with the picture to the edges and the words on a soft glow in the plan's text zone,
  "Layout: vignette" pages with the picture floating over the words, and the last page Meet the
  Real Miss Marilyn (a photo print and her sentences). "ACHOO!" lines are set large in Fredoka.
- **Drawing:** `components/BookPage.tsx` and the `.bp` styles in `app/globals.css`, every size in
  inches (`--in`), so a page is exact at 8.625 × 8.75 in with bleed and scales on screen.
- **Where it shows:** Read the book (cropped to the trim), `/print/<id>` (every page at print size;
  "Print or save as PDF" makes a proof file from the browser), and `npm run layout -- <id> --final`
  (Chrome writes the interior PDF and preflight checks it; refuses until every page is hers).
- **Print rule:** no blur, mask or filter on a page; Chrome writes them at 72 DPI.

Still to do: the cover wrap from the same idea (front, spine, back), and a proof copy from KDP before
publishing.

## 18. How a book gets made (Kyle, 2026-11-28, after Clara finished Book 1)

1. **Idea.** Clara jots it in Ideas. The Orchestrator turns it into a book plan.
2. **First script, in her voice.** The story writer drafts it from her earlier books' final words
   (producer agent, "Write in Clara's voice"; `docs/knowledge/story.md` "Clara's voice"). It
   arrives in Words & pictures → Script, with no pictures yet.
3. **She makes it hers.** Script view, or Edit pages, where a page with no picture has a box on the
   right: "What should the picture show?" Her idea goes to the artist as a picture note for that
   page, with Undo. Then "I'm happy with the words".
4. **Pictures.** Sketches, then her Looks good page by page, then finals within Kyle's cap.
5. **Polish.** One quality and grammar pass on her words (a "polish" story task): spelling,
   punctuation, capitals and quote marks only, offered page by page as "Use the new words / Keep my
   words".
6. **Read the book.** She reads the print pages cover to cover and gives the final OK; the interior
   PDF is made from the same pages (`npm run layout -- <id> --final`).

Book 2 (Miss Marilyn Flies to See Her Grandparents, MM-B01, paused) starts at step 2: its old
script is rewritten in Book 1's voice before any pictures.

## 19. Marketing, run like a book (Kyle, 2026-11-28)

- **Kyle owns the marketing plan.** Its card shows in his view (Home, Social), never Clara's
  (`needsYou` in `lib/data.ts`: a marketing_plan card is Kyle's, every other card is Clara's).
- **Clara checks each post** on Social, one at a time like a book page (`components/PostCheck.tsx`):
  the picture and the words as they'll go out, Looks good or Something's wrong, Undo. Her answers
  are notes ("Post approved C-0012.", "Change for post C-0012: …"). When every post in the week has
  one, the week's card is answered for her: Approve if she liked them all (the backend then marks
  the posts approved and they show under Today), otherwise Changes with her notes, and the Marketer
  fixes only those posts.
- **Our pages** (`/accounts`, under More, and a button on Social): every public page the business
  has, one big Open button each. It opens the page itself once its address is saved (the accounts
  tab's `link` column, added 11-28), otherwise that site's sign-in. Instagram, TikTok, the Facebook
  page and YouTube got account rows (A26–A29) on 11-28.

## Rules kept

- The panel still writes only `mom_queue` answers, `requests`, `pages.text_final*`, photos, and
  (Kyle) pause and accounts. Adding "Clara can update her own accounts" is the one new write.
- Nothing publishes or spends without her Approve in `mom_queue`.
- Status words come from one map in `lib/data.ts`, not from strings scattered in pages.
