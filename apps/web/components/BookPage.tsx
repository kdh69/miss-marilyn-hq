import type { CSSProperties } from "react";
import type { LaidPage } from "@/lib/layout";

/**
 * One page of the book, drawn the way it prints. The same template draws the print file (/print, at
 * 8.625 × 8.75 in with bleed) and Read the book (scaled to the screen, cropped to the trim), so what
 * Clara proofs is what prints. Every size is in inches through --in (see .bp in globals.css), so it
 * scales without changing. The rules for which template a page gets are in lib/layout.ts.
 */
export function BookPage({ page, crop = false, proof = false }: { page: LaidPage; crop?: boolean; proof?: boolean }) {
  const sheet = (
    <div className={`bp bp-${page.side} bp-k-${page.kind}`} data-page={page.n}>
      {page.kind === "full" && page.artId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="bp-art" src={`/api/asset/${page.artId}`} alt="" decoding="sync" />
      )}
      {(page.kind === "vignette" || page.kind === "title") && page.artId && (
        // eslint-disable-next-line @next/next/no-img-element
        <div className="bp-vframe"><img src={`/api/asset/${page.artId}`} alt="" decoding="sync" /></div>
      )}
      {page.kind === "full" && !page.artId && <div className="bp-art bp-noart">The picture is coming</div>}
      <div className="bp-trimbox">
        {page.kind === "full" && <Words page={page} />}
        {page.kind === "vignette" && <Words page={page} />}
        {page.kind === "title" && page.title && (
          <div className="bp-title">
            <p className="bp-title-name">{page.title.title}</p>
            {page.title.series && <p className="bp-title-series">{page.title.series}</p>}
            {page.title.author && <p className="bp-title-author">by {page.title.author}</p>}
          </div>
        )}
        {page.kind === "front" && page.front && (
          <div className="bp-front">
            {page.front.dedication && <p className="bp-dedication">{page.front.dedication}</p>}
            <div className="bp-copyright">{page.front.copyright.map((l, i) => <p key={i}>{l}</p>)}</div>
          </div>
        )}
        {page.kind === "photo" && page.photo && (
          <div className="bp-photo">
            <p className="bp-photo-heading">{page.photo.heading}</p>
            <div className="bp-photo-frame">
              {page.photo.photoId
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={`/api/asset/${page.photo.photoId}`} alt="Miss Marilyn" />
                : <span>Clara&apos;s photo of Miss Marilyn goes here</span>}
            </div>
            <div className="bp-photo-words">{page.lines.map((l, i) => <p key={i}>{l.text}</p>)}</div>
          </div>
        )}
      </div>
      {proof && page.draft && <span className="bp-flag">Draft words: not Clara&apos;s yet</span>}
    </div>
  );
  if (!crop) return sheet;
  // On screen: only the trimmed page, the bleed cut away as the printer will.
  return <div className={`bp-crop bp-crop-${page.side}`}>{sheet}</div>;
}

/** The words on a picture page: on its calm part (full) or under the picture (vignette). */
function Words({ page }: { page: LaidPage }) {
  if (!page.lines.length) return null;
  const style = { "--lines": page.lines.length } as CSSProperties;
  return (
    <div className={`bp-words bp-zone-${page.kind === "vignette" ? "under" : page.zone} ${page.draft ? "bp-draft" : ""}`} style={style}>
      {page.lines.map((l, i) => <p key={i} className={l.sound ? "bp-sound" : undefined}>{l.text}</p>)}
    </div>
  );
}

/** The inside of a cover, opposite page 1 or after the last page: KDP prints nothing there. */
export function InsideCover({ side, crop = true }: { side: "left" | "right"; crop?: boolean }) {
  const sheet = <div className={`bp bp-${side} bp-inside`}><span>{side === "left" ? "Inside of the front cover" : "Inside of the back cover"}</span></div>;
  return crop ? <div className={`bp-crop bp-crop-${side}`}>{sheet}</div> : sheet;
}
