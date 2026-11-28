import Link from "next/link";
import { redirect } from "next/navigation";
import { BookPicker } from "@/components/BookPicker";
import { BookReader } from "@/components/BookReader";
import { Approval } from "@/components/NeedsYou";
import { pickBook } from "@/components/StepShell";
import { Card, Empty, Pill } from "@/components/ui";
import { activeBooks, bookLayout, bookPages, driveId, getSnapshot, latestAsset, pageApprovals, stepAsk, stepTask, workingBooks } from "@/lib/data";
import { bookNumber, hasWords } from "@/lib/labels";
import { canSee, viewer } from "@/lib/viewer";

/**
 * Read the book: the book the way a reader will hold it, cover to cover, with the words on the
 * pictures. Under it, what's left before it can print and the two OKs that are Clara's: the
 * layout (when the team has built the print file) and the final "it's ready". Building and the
 * old Full book review are both here; nothing publishes without the final OK.
 */
export default async function ReadTheBook({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const [{ book }, s, v] = await Promise.all([searchParams, getSnapshot(), viewer()]);
  if (!canSee(v.view, "/review")) redirect("/");
  const id = pickBook(s, "review", book) ?? workingBooks(s)[0]?.product_id ?? activeBooks(s)[0]?.product_id;
  const product = s.products.find((p) => p.product_id === id);
  if (!id || !product) return <Card><Empty>No books yet.</Empty></Card>;

  const pages = bookPages(s, id);
  const drawn = pages.filter((p) => p.art_id).length;
  const wordy = pages.filter(hasWords);
  const hers = wordy.filter((p) => p.text_final).length;
  const pics = Object.keys(pageApprovals(s, id, "picture")).length;
  const cover = latestAsset(s, id, ["cover_art"]);
  const layoutAsk = stepAsk(s, id, "build");
  const finalAsk = stepAsk(s, id, "review");
  const layoutOk = stepTask(s, id, "build")?.status === "done";
  const published = stepTask(s, id, "review")?.status === "done";
  const files = [
    { label: "The inside of the book, ready to print (PDF)", a: latestAsset(s, id, ["interior_pdf"]) },
    { label: "The cover, front and back (PDF)", a: latestAsset(s, id, ["cover_pdf"]) },
  ].filter((f) => f.a?.file_url);
  const checks = [
    { ok: wordy.length > 0 && hers === wordy.length, text: hers === wordy.length && hers ? "Every page is in your words" : `${hers} of ${wordy.length} pages are in your words`, href: `/script?book=${id}&view=script` },
    { ok: drawn > 0 && pics === drawn && drawn === pages.length, text: drawn < pages.length ? `${drawn} of ${pages.length} pictures drawn, ${pics} approved` : `${pics} of ${drawn} pictures approved`, href: `/script?book=${id}&view=pictures` },
    { ok: layoutOk, text: layoutOk ? "The print file is built and approved" : files.length ? "The print file is built and waiting for your OK" : "The team builds the print file once the pictures are final", href: "" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 px-1">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-700">Read the book{bookNumber(product) ? ` · ${bookNumber(product)}` : ""}</p>
          <h1 className="font-serif text-3xl font-semibold leading-tight">{product.title}</h1>
        </div>
        <BookPicker s={s} view={v.view} href="/review" selected={id} />
      </header>

      {pages.length ? (
        <BookReader key={id} productId={id} title={product.title} author={product.author_name ?? ""} coverId={driveId(cover?.file_url)} pages={bookLayout(s, id)} canWrite={v.canWrite} />
      ) : <Card><Empty>The pages show up here as soon as the team writes them.</Empty></Card>}

      <Card title={published ? "Final OK given" : "Before it prints"}>
        <ul className="flex flex-col divide-y divide-black/5">
          {checks.map((c) => {
            const row = <><Pill tone={c.ok ? "good" : "quiet"}>{c.ok ? "✓" : "…"}</Pill><span className="min-w-0 flex-1">{c.text}</span>{!c.ok && c.href && <span className="shrink-0 text-sm font-semibold text-orange-800">Open →</span>}</>;
            return <li key={c.text}>{c.href && !c.ok ? <Link href={c.href} className="flex min-h-11 items-center gap-3 py-2 text-[15px]">{row}</Link> : <div className="flex min-h-11 items-center gap-3 py-2 text-[15px]">{row}</div>}</li>;
          })}
        </ul>
        {layoutAsk && <div className="mt-3"><Approval item={layoutAsk} labels={{ yes: "The layout looks right", changes: "Ask for changes" }} /></div>}
        {finalAsk ? <div className="mt-3"><Approval item={finalAsk} labels={{ yes: "Yes, it's ready to publish", changes: "Not yet: ask for changes" }} /></div>
          : !published && <p className="mt-3 text-sm text-[var(--quiet)]">When the print files are ready, your final OK goes here. Nothing is published without it.</p>}
        <a href={`/print/${id}`} target="_blank" rel="noreferrer" className="mt-3 flex min-h-11 items-center justify-between rounded-2xl bg-white/70 px-4 text-[15px] font-semibold text-orange-800 ring-1 ring-black/5">The proof PDF: every page at print size <span aria-hidden>↗</span></a>
        {files.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {files.map((f) => <li key={f.label}><a href={f.a!.file_url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between rounded-2xl bg-white/70 px-4 text-[15px] font-semibold text-orange-800 ring-1 ring-black/5">{f.label} <span aria-hidden>↗</span></a></li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
