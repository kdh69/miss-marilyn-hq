import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookPage } from "@/components/BookPage";
import { PrintButton } from "@/components/PrintButton";
import { bookLayout, getSnapshot } from "@/lib/data";
import { notHers } from "@/lib/layout";
import { canSee, viewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

/**
 * The book's pages at their print size, one per sheet: 8.625 × 8.75 in with bleed. The browser's
 * "Save as PDF" (or `npm run layout`, which drives Chrome) turns this into the PDF.
 *   /print/MM-B02          a proof: pages still in the draft's words show them, flagged
 *   /print/MM-B02?final=1  the print file: only Clara's words; refuses while any page isn't hers
 * #mm-layout carries the state for the layout script: ready, or blocked with the page numbers.
 */
export default async function PrintBook({ params, searchParams }: { params: Promise<{ book: string }>; searchParams: Promise<{ final?: string }> }) {
  const [{ book }, { final }, s, v] = await Promise.all([params, searchParams, getSnapshot(), viewer()]);
  if (!canSee(v.view, "/review")) redirect("/");
  const product = s.products.find((p) => p.product_id === book);
  if (!product) notFound();
  const isFinal = final === "1";
  const blocked = isFinal ? notHers(s.pages.filter((p) => p.product_id === book)) : [];
  const pages = blocked.length ? [] : bookLayout(s, book, isFinal);

  return (
    <div className="print-root">
      <style>{`
        @page { size: 8.625in 8.75in; margin: 0; }
        @media print { .no-print { display: none !important; } html, body { background: #fff !important; } .print-sheets { gap: 0 !important; padding: 0 !important; } .print-sheet { box-shadow: none !important; } }
        .print-sheet { width: min(8.625in, calc(100vw - 32px)); break-after: page; page-break-after: always; box-shadow: 0 18px 40px -26px rgb(60 40 20 / 0.5); }
        .print-sheet:last-child { break-after: auto; page-break-after: auto; }
        @media print { .print-sheet { width: 8.625in; } .print-sheet .bp { width: 8.625in; height: 8.75in; } }
      `}</style>
      <div id="mm-layout" data-status={blocked.length ? "blocked" : "ready"} data-pages={blocked.length ? blocked.join(",") : String(pages.length)} hidden />

      <header className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-black/5 bg-white/90 px-4 py-3 backdrop-blur md:px-8">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-700">{isFinal ? "Print file" : "Proof"} · {pages.length || "—"} pages · 8.5 × 8.5 in with bleed</p>
          <p className="font-serif text-xl font-semibold">{product.title}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/review?book=${book}`} className="text-sm text-[var(--quiet)] underline">Back to the book</Link>
          {!blocked.length && <PrintButton />}
        </div>
      </header>

      {blocked.length ? (
        <p className="no-print mx-auto max-w-xl p-8 text-center text-[15px]">
          The print file uses only Clara&apos;s words, and page{blocked.length > 1 ? "s" : ""} {blocked.join(", ")} {blocked.length > 1 ? "are" : "is"} still the team&apos;s draft.
          The <Link href={`/print/${book}`} className="underline">proof</Link> shows the whole book meanwhile.
        </p>
      ) : (
        <div className="print-sheets flex flex-col items-center gap-8 px-4 py-8">
          {pages.map((p) => <section key={p.pageId} className="print-sheet"><BookPage page={p} proof={!isFinal} /></section>)}
        </div>
      )}
    </div>
  );
}
