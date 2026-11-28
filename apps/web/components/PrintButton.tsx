"use client";

/** Opens the browser's print box, where "Save as PDF" makes the proof file at the book's page size. */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-11 rounded-full bg-[var(--ink)] px-6 text-[15px] font-semibold text-white">
      Print or save as PDF
    </button>
  );
}
