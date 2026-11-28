/**
 * npm run layout -- <product_id> [--final] [--out <file.pdf>] [--url <panel>]
 * Makes the book's interior PDF from the panel's print pages (/print/<id>), the same page templates
 * Read the book shows, so the proof Clara reads and the file KDP gets can't drift apart. Chrome
 * prints each page at 8.625 × 8.75 in with bleed and embeds the fonts; then the KDP preflight runs.
 *
 *   --final  only Clara's words (text_final); refuses while any page with words isn't hers yet
 *   --url    the panel to print from (default http://localhost:3000: run `npm run web` first;
 *            sign-in must be off there, as it is on a laptop without AUTH_SECRET)
 *   --out    where to write the PDF (default .mm-work/layout/<id>-proof.pdf or -interior.pdf)
 * CHROME overrides the browser path (Chrome or Edge; Chromium on Linux).
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { python } from "./lib/python";

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PREFLIGHT = fileURLToPath(new URL("../preflight/preflight.py", import.meta.url));

/** The first browser that exists: CHROME, then Chrome, Edge or Chromium where they usually live. */
export function findChrome(): string {
  const candidates = [
    process.env.CHROME,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].filter(Boolean) as string[];
  const found = candidates.find((c) => existsSync(c));
  if (!found) throw new Error("No Chrome, Edge or Chromium found. Install one, or set CHROME to its path.");
  return found;
}

async function main() {
  const args = process.argv.slice(2);
  const id = args.find((a) => !a.startsWith("--") && !/^(https?:|.*\.pdf$)/.test(a));
  const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const final = args.includes("--final");
  if (!id || !/^[A-Z]{2}-[A-Z]\d{2}$/.test(id)) throw new Error("usage: npm run layout -- <product_id, e.g. MM-B02> [--final] [--out file.pdf] [--url http://localhost:3000]");
  const base = (flag("--url") ?? "http://localhost:3000").replace(/\/$/, "");
  const url = `${base}/print/${id}${final ? "?final=1" : ""}`;
  const out = resolve(ROOT, flag("--out") ?? `.mm-work/layout/${id}-${final ? "interior" : "proof"}.pdf`);

  // Is the panel up, and is the book ready to print?
  const res = await fetch(url, { redirect: "manual" }).catch(() => null);
  if (!res) throw new Error(`The panel isn't answering at ${base}. Start it with \`npm run web\` and run this again.`);
  if (res.status >= 300) throw new Error(`${url} answered ${res.status}: sign-in is on there. Print from a panel without AUTH_SECRET (a laptop's \`npm run web\`).`);
  const html = await res.text();
  const state = html.match(/id="mm-layout" data-status="(\w+)" data-pages="([^"]*)"/);
  if (!state) throw new Error(`${url} isn't the print page (no #mm-layout). Is the panel up to date?`);
  if (state[1] === "blocked") throw new Error(`Not ready to print: page${state[2].includes(",") ? "s" : ""} ${state[2]} ${state[2].includes(",") ? "are" : "is"} still the team's draft. Clara's words only (L: interiors print text_final).`);

  // Fetch every picture once, one at a time, so the panel has them on disk before Chrome asks for all at once.
  const ids = [...new Set([...html.matchAll(/src="\/api\/asset\/([-\w]+)"/g)].map((m) => m[1]))];
  for (const [k, pic] of ids.entries()) {
    const r = await fetch(`${base}/api/asset/${pic}`).catch(() => null);
    if (!r?.ok) throw new Error(`Picture ${pic} didn't load (${r?.status ?? "no answer"}); the PDF would have a hole. Try again.`);
    await r.arrayBuffer();
    process.stdout.write(`\rPictures: ${k + 1} of ${ids.length}`);
  }
  if (ids.length) process.stdout.write("\n");

  await mkdir(dirname(out), { recursive: true });
  const chrome = findChrome();
  // Its own profile, so it runs beside an open Chrome window; Chrome's own warnings on stderr don't count, the file does.
  const profile = await mkdtemp(join(tmpdir(), "mm-layout-"));
  await rm(out, { force: true });
  await run(chrome, [
    "--headless=new", "--disable-gpu", `--user-data-dir=${profile}`, "--disable-extensions", "--no-first-run", "--hide-scrollbars",
    "--no-pdf-header-footer", "--run-all-compositor-stages-before-draw", "--virtual-time-budget=30000",
    `--print-to-pdf=${out}`, url,
  ], { timeout: 300_000, maxBuffer: 64 * 1024 * 1024 }).catch((e) => { if (!existsSync(out)) throw e; });
  await rm(profile, { recursive: true, force: true }).catch(() => {});
  if (!existsSync(out)) throw new Error("Chrome didn't write the PDF.");
  const size = (await stat(out)).size;
  console.log(`${final ? "Interior" : "Proof"} PDF: ${out} (${state[2]} pages, ${(size / 1e6).toFixed(1)} MB)`);

  // The same KDP checks the QC gate runs.
  const check = await run(python, [PREFLIGHT, "interior", out]).then((r) => r.stdout, (e) => `${e.stdout ?? ""}${e.stderr ?? ""}`);
  console.log(check.trim() || "preflight: no output");
}

main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
