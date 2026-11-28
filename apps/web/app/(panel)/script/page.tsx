import { redirect } from "next/navigation";
import format from "../../../../../formats/picture-book.json";
import { BookPicker } from "@/components/BookPicker";
import { MessageBox } from "@/components/MessageBox";
import { pickBook } from "@/components/StepShell";
import { Studio } from "@/components/Studio";
import { Card, Empty } from "@/components/ui";
import { activeBooks, bookPages, bookPhoto, driveId, getSnapshot, pageApprovals, stepTask, studioData, workingBooks } from "@/lib/data";
import { TASK_STATUS, bookNumber } from "@/lib/labels";
import { canSee, viewer } from "@/lib/viewer";

/**
 * Words & pictures: the studio where a book gets written. One book open at a time, three ways to
 * work on it (Edit pages, Script, Pictures; see `Studio`). Links from Home land on the page they
 * are about: /script?book=MM-B02&page=22.
 */
export default async function WordsAndPictures({ searchParams }: { searchParams: Promise<{ book?: string; page?: string; view?: string }> }) {
  const [{ book, page, view }, s, v] = await Promise.all([searchParams, getSnapshot(), viewer()]);
  if (!canSee(v.view, "/script")) redirect("/");
  // The book asked for, else the one being written, else the first one on the shelf.
  const id = pickBook(s, "script", book) ?? workingBooks(s)[0]?.product_id ?? activeBooks(s)[0]?.product_id;
  const product = s.products.find((p) => p.product_id === id);
  if (!id || !product) {
    return (
      <div className="flex flex-col gap-4">
        <header className="px-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-700">Words &amp; pictures</p>
          <h1 className="font-serif text-3xl font-semibold">No book is being written right now</h1>
        </header>
        <BookPicker s={s} view={v.view} href="/script" />
        <Card><Empty>Start one in Ideas, or pick a book above to open it here.</Empty></Card>
      </div>
    );
  }

  // The photo page shows Clara's real photo, once there is one.
  const photo = driveId(bookPhoto(s, id)?.file_url);
  const last = String(Math.max(0, ...s.pages.filter((p) => p.product_id === id).map((p) => Number(p.page_number))));
  const pages = bookPages(s, id).map((p) => (photo && p.page_number === last ? { ...p, art_id: photo } : p));
  const task = stepTask(s, id, "script");
  const data = studioData(s, id, v.view);
  // A rewrite in progress: drafts the Producer writes after this are offered on pages already hers.
  const rewriteSince = s.tasks.filter((t) => t.product_id === id && t.task_type === "story_draft" && !["done", "cancelled"].includes(t.status))
    .map((t) => t.created_at).sort().pop() ?? "";
  const status = !task ? "The team hasn't started the words yet."
    : task.status === "awaiting_mom" || task.status === "done" ? ""
    : `The team is working on the words: ${(TASK_STATUS[task.status] ?? task.status).toLowerCase()}.`;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 px-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-700">Words &amp; pictures{bookNumber(product) ? ` · ${bookNumber(product)}` : ""}</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight">{product.title}</h1>
          {status && <p className="mt-1 text-[15px] text-[var(--quiet)]">{status}</p>}
        </div>
        <BookPicker s={s} view={v.view} href="/script" selected={id} />
      </header>

      <Studio key={id} productId={id} title={product.title} author={product.author_name ?? ""} pages={pages} approved={pageApprovals(s, id, "picture")}
        cover={data.cover} asks={data.asks} notes={data.notes} scriptAskIds={data.scriptAskIds} rewriteSince={rewriteSince}
        wordLimit={format.maxWordsPerSpread} canWrite={v.canWrite} start={page} startMode={view} />

      {v.canWrite && (
        <details className="group rounded-2xl bg-white/60 px-4 py-2 ring-1 ring-black/5">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold">
            <span>Tell the team something about the whole book</span><span className="text-[var(--quiet)] transition group-open:rotate-90">›</span>
          </summary>
          <div className="pb-2"><MessageBox productId={id} defaultKind="change" kinds={["change", "note", "question"]} placeholder="e.g. Make Papa funnier all the way through" /></div>
        </details>
      )}
    </div>
  );
}
