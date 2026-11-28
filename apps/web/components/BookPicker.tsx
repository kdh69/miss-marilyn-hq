import Link from "next/link";
import { activeBooks, needsYou, type Snapshot } from "@/lib/data";

/**
 * Which book is open, on the pages that work on one book at a time. One book: nothing to pick,
 * so nothing shows. More: a short row, the open one filled in, a dot where something waits on her.
 */
export function BookPicker({ s, view, href, selected }: { s: Snapshot; view: string; href: string; selected?: string }) {
  const books = activeBooks(s);
  if (books.length < 2) return null;
  const waiting = new Set(needsYou(s, view).map((n) => n.productId));
  return (
    <nav aria-label="Books" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" style={{ scrollbarWidth: "none" }}>
      {books.map((b) => (
        <Link key={b.product_id} href={`${href}?book=${b.product_id}`} aria-current={b.product_id === selected ? "page" : undefined}
          className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm transition ${b.product_id === selected ? "bg-[var(--ink)] font-semibold text-white" : "bg-white/70 text-[var(--quiet)] ring-1 ring-black/5 hover:text-[var(--ink)]"}`}>
          {b.title}
          {b.status === "paused" && <span className="text-xs opacity-70">· paused</span>}
          {waiting.has(b.product_id) && b.product_id !== selected && <span className="h-2 w-2 rounded-full bg-orange-500" title="Something is waiting on you" />}
        </Link>
      ))}
    </nav>
  );
}
