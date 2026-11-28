import Link from "next/link";
import { viewer, viewerName } from "@/lib/viewer";
import { MessageBox } from "@/components/MessageBox";
import { NeedsYou, NeedsYouList } from "@/components/NeedsYou";
import { PhotoUpload } from "@/components/PhotoUpload";
import { Card, Empty, PageHeader, StageTrack, StatRow, btn } from "@/components/ui";
import { Table } from "@/components/Table";
import { activeBooks, bookPages, bookStage, driveId, getSnapshot, greeting, lastTick, latestAsset, marks, needsYou, nyDay, postsBetween, spendToday, todoList, upNext } from "@/lib/data";
import { CHANNEL, TASK_TYPE, WHO, hasWords, when } from "@/lib/labels";

const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;

/** Overview: the first screen. What needs you, where everything is, one tap to keep going. */
export default async function Overview() {
  const [s, v, name] = await Promise.all([getSnapshot(), viewer(), viewerName()]);
  const kyle = v.view === "kyle";
  const family = v.view === "family";
  const items = needsYou(s, v.view);
  const titles = Object.fromEntries(s.products.map((p) => [p.product_id, p.title]));
  const books = activeBooks(s);
  const posted = marks(s);
  const toPost = postsBetween(s, nyDay(), nyDay()).filter((c) => ["approved", "scheduled"].includes(c.status) && !posted.has(c.content_id));
  const inWorks = books.filter((p) => p.status === "in_production").length;
  const next = upNext(s).sort((a, b) => Number(b.mine) - Number(a.mine));
  const pagesTotal = s.pages.filter((p) => books.some((b) => b.product_id === p.product_id) && hasWords(p));
  const pagesYours = pagesTotal.filter((p) => p.text_final).length;
  const sales = s.transactions.reduce((a, t) => a + (Number(t.net_usd) || 0), 0);
  const spend = spendToday(s);
  const comingUp = todoList(s, v.view).filter((t) => !items.some((n) => n.id === t.id)).slice(0, 4);
  const scout = [...s.research].reverse().find((r) => r.status === "new");
  const stuck = s.tasks.filter((t) => ["escalated", "qc_fail", "blocked"].includes(t.status));
  const toRoute = s.requests.filter((r) => r.to === "kyle" && !r.reply && !["done", "wont_do"].includes(r.status));
  const onClara = s.mom_queue.filter((m) => !m.answer && !m.processed_at).length;
  const halted = s.config.find((c) => c.key === "system_status")?.value === "HALT";
  const tick = lastTick(s);
  const count = kyle ? toRoute.length + stuck.length : items.length;

  if (v.view === "mom") {
    // Clara: one clear next step, then a short list of the rest. Each line opens the place it's done.
    const start = next.find((n) => n.mine);
    const rest = start ? items.filter((n) => !(n.kind === "approve" && n.href === start.href && n.productId === start.id)) : items;
    // Answered right here: anything about the business rather than a book, and photos (the upload button is here).
    const isHere = (n: (typeof items)[number]) => n.href === "/" || (n.kind === "approve" && n.item.item_type === "photos");
    const here = rest.filter(isHere);
    const elsewhere = rest.filter((n) => !isHere(n));
    const coverOf = (id: string) => driveId(latestAsset(s, id, ["cover_art"])?.file_url) || bookPages(s, id).find((x) => x.art_id)?.art_id || "";
    /** One short line for an ask: what to do, not the team's whole message. */
    const line = (n: (typeof items)[number]) => {
      if (n.kind === "question") return n.title;
      if (n.item.item_type === "photos") return "Send photos of Miss M";
      if (n.item.item_type === "kdp_publish") return "Give the final OK to publish";
      if (n.item.item_type === "rewrite") return "Read the new words";
      return `Look over the ${(TASK_TYPE[s.tasks.find((t) => t.task_id === n.item.task_id)?.task_type ?? ""] ?? "team's work").toLowerCase()}`;
    };
    return (
      <div className="flex flex-col gap-5">
        <header className="px-1">
          <h1 className="font-serif text-3xl font-semibold leading-tight">{greeting()}{name ? `, ${name}` : ""}</h1>
          <p className="mt-1 text-[15px] text-[var(--quiet)]">{start ? "Here's what to do next. Everything else can wait." : count ? `${count} thing${count > 1 ? "s" : ""} to look at when you have a minute.` : "Nothing needs you right now. The team is working."}</p>
          {s._sample && <p className="mt-1 text-xs text-[var(--quiet)]">Sample data — the Sheet isn't connected yet.</p>}
        </header>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="flex flex-col gap-5 lg:col-span-3">
            {start ? (
              <section className="relative overflow-hidden rounded-[28px] bg-[#2a211d] p-6 text-white shadow-[0_30px_50px_-30px_rgb(42_33_29/0.9)] md:p-8">
                <span aria-hidden className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-orange-500/40 blur-3xl" />
                <div className="relative flex items-center gap-6">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-300">Your next step · {start.title}</p>
                    <p className="mt-2 font-serif text-[26px] font-semibold leading-snug md:text-[30px]">{start.text}</p>
                    <Link href={start.href} className="mt-5 inline-flex min-h-12 items-center justify-center rounded-full bg-orange-500 px-7 text-[16px] font-semibold text-white shadow-[0_10px_20px_-10px_rgb(249_115_22/0.9)] transition hover:bg-orange-400">Start →</Link>
                  </div>
                  {coverOf(start.id) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/asset/${coverOf(start.id)}`} alt="" className="hidden h-36 w-36 shrink-0 rotate-3 rounded-lg object-cover shadow-[0_18px_30px_-14px_rgb(0_0_0/0.8)] ring-1 ring-white/20 sm:block" />
                  )}
                </div>
              </section>
            ) : (
              <Card><Empty>All caught up. Nothing needs your OK right now.</Empty></Card>
            )}

            {elsewhere.length > 0 && (
              <Card title="Also waiting on you">
                <ul className="-my-1 flex flex-col divide-y divide-black/5">
                  {elsewhere.map((n) => (
                    <li key={n.id}>
                      <Link href={n.href} className="group flex min-h-14 items-center gap-3 py-2.5">
                        <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${n.kind === "question" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{n.kind === "question" ? "?" : "✓"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-snug group-hover:text-orange-800">{line(n)}</span>
                          {titles[n.productId] && <span className="block truncate text-xs text-[var(--quiet)]">{titles[n.productId]}</span>}
                        </span>
                        <span aria-hidden className="text-[var(--quiet)] transition group-hover:translate-x-0.5">›</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {here.length > 0 && (
              <Card title="The team asks">
                <NeedsYouList items={here} viewer="mom" titles={titles} />
              </Card>
            )}

            {toPost.length > 0 && (
              <Link href="/social" className="glass flex items-center gap-3 rounded-3xl p-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-lg" aria-hidden>📣</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{toPost.length} post{toPost.length > 1 ? "s" : ""} to share today</span>
                  <span className="block truncate text-xs text-[var(--quiet)]">{[...new Set(toPost.map((c) => CHANNEL[c.channel] ?? c.channel))].join(" · ")} · ready to paste</span>
                </span>
                <span className="text-[var(--quiet)]">›</span>
              </Link>
            )}

            <details className="glass group rounded-3xl p-4 md:p-5">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold">
                <span>Tell the team something</span><span className="text-[var(--quiet)] transition group-open:rotate-90">›</span>
              </summary>
              <div className="mt-3"><MessageBox placeholder="Anything — a change, an idea, a question…" /></div>
            </details>
            <details className="glass group rounded-3xl p-4 md:p-5">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold">
                <span>Send photos of Miss M</span><span className="text-[var(--quiet)] transition group-open:rotate-90">›</span>
              </summary>
              <div className="mt-3"><PhotoUpload /></div>
            </details>
          </div>

          <div className="flex flex-col gap-5 lg:col-span-2">
            <Card title="Your books">
              <ul className="-my-1 flex flex-col divide-y divide-black/5">
                {books.map((p) => {
                  const st = bookStage(s, p.product_id);
                  const mine = items.filter((n) => n.productId === p.product_id).length;
                  const cover = coverOf(p.product_id);
                  return (
                    <li key={p.product_id}>
                      <Link href={`/script?book=${p.product_id}`} className="group flex items-center gap-4 py-3">
                        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#f3ebdc] shadow-[0_8px_16px_-10px_rgb(60_40_20/0.7)] ring-1 ring-black/5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {cover && <img src={`/api/asset/${cover}`} alt="" className="h-full w-full object-cover" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-serif text-[17px] font-semibold leading-snug group-hover:text-orange-800">{p.title}</span>
                          <span className={`block text-sm ${mine && p.status !== "paused" ? "font-semibold text-orange-800" : "text-[var(--quiet)]"}`}>{p.status === "paused" ? "Paused for now." : mine ? `${mine} thing${mine > 1 ? "s" : ""} waiting on you` : st.now}</span>
                        </span>
                        <span aria-hidden className="text-[var(--quiet)] transition group-hover:translate-x-0.5">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {!books.length && <Empty>No books yet.</Empty>}
            </Card>
            {scout && (
              <Card>
                <p className="text-xs font-semibold text-violet-600">Idea from the team</p>
                <p className="mt-1 font-semibold">{scout.topic}</p>
                <p className="line-clamp-3 text-sm text-[var(--quiet)]">{scout.finding}</p>
                <Link href="/ideas" className={`${btn.quiet} mt-3 min-h-9 text-sm`}>See it in Ideas</Link>
              </Card>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`${greeting()}${name ? `, ${name}` : ""}`}
        sub={family ? "Here's how the books are coming along." : kyle
          ? `${toRoute.length} to route · ${stuck.length} stuck · ${onClara} waiting on Clara · bots ${halted ? "paused" : "running"}`
          : count ? `${count} thing${count > 1 ? "s" : ""} need${count > 1 ? "" : "s"} you. Everything else is moving.` : "Nothing needs you right now. The team is working."}
      />
      {s._sample && <p className="-mt-2 px-1 text-xs text-[var(--quiet)]">Sample data — the Sheet isn't connected yet.</p>}

      <StatRow stats={kyle ? [
        { label: "To route", short: "To route", value: String(toRoute.length), tone: "accent" },
        { label: "Stuck", short: "Stuck", value: String(stuck.length), tone: stuck.length ? "accent-2" : "ink" },
        { label: "Waiting on Clara", short: "On Clara", value: String(onClara) },
        { label: "Bots today", short: "Bots today", value: usd(spend.bots) },
      ] : [
        family
          ? { label: "Pages written", short: "Pages", value: String(pagesTotal.filter((p) => p.text_final || p.text_draft).length), tone: "accent" }
          : { label: "Waiting on you", short: "Need you", value: String(items.length), tone: "accent" },
        { label: "Books in the works", short: "Books going", value: String(inWorks) },
        { label: "Pages in your words", short: "Your pages", value: `${pagesYours}/${pagesTotal.length}`, tone: "accent-2" },
        family
          ? { label: "Tasks finished", short: "Tasks done", value: String(s.tasks.filter((t) => t.status === "done").length) }
          : { label: "Sales so far", short: "Sales", value: usd(sales) },
      ]} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Left: what to do */}
        {!family && <div className="flex flex-col gap-4 lg:col-span-3">
          {toPost.length > 0 && (
            <Link href="/social" className="glass flex items-center gap-3 rounded-3xl p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-lg" aria-hidden>📣</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{toPost.length} post{toPost.length > 1 ? "s" : ""} to share today</span>
                <span className="block truncate text-xs text-[var(--quiet)]">{[...new Set(toPost.map((c) => CHANNEL[c.channel] ?? c.channel))].join(" · ")} · ready to paste</span>
              </span>
              <span className="text-[var(--quiet)]">›</span>
            </Link>
          )}

          {items.length ? <NeedsYou items={items} viewer={v.view} titles={titles} /> : (
            <Card><Empty>{kyle ? "No questions for you." : "All caught up — nothing needs your OK."}</Empty></Card>
          )}

          <Card title={kyle ? "Tell the bots" : "Tell the team"}>
            <MessageBox to={kyle ? "orchestrator" : undefined} placeholder={kyle ? "Instruction for the Orchestrator…" : "Anything — a change, an idea, a question…"} />
          </Card>

          {!kyle && (
            <Card title="Photos of Miss M">
              <PhotoUpload />
            </Card>
          )}
        </div>}

        {/* Right: where things are */}
        <div className={`flex flex-col gap-4 ${family ? "lg:col-span-5" : "lg:col-span-2"}`}>
          <Card title="Books" action={<Link href="/progress" className="text-sm text-orange-700 underline">Progress</Link>}>
            <div className="flex flex-col gap-4">
              {books.map((p) => {
                const st = bookStage(s, p.product_id);
                return (
                  <div key={p.product_id}>
                    <Link href={`/books/${p.product_id}`} className="font-semibold hover:text-orange-700">{p.title}</Link>
                    <div className="my-2"><StageTrack index={st.index} book={p.product_id} /></div>
                    <p className="text-sm text-[var(--quiet)]">{st.now}{st.waiting && !family ? <span className="text-orange-700"> · {kyle ? "On Clara" : "On you"}: {st.waiting}</span> : ""}</p>
                  </div>
                );
              })}
              {!books.length && <Empty>No books yet.</Empty>}
            </div>
          </Card>

          {!family && <Card title="Coming up" action={<Link href={kyle ? "/inbox" : "/todo"} className="text-sm text-orange-700 underline">{kyle ? "Inbox" : "To-do"}</Link>}>
            {comingUp.length ? (
              <ul className="flex flex-col divide-y divide-black/5">
                {comingUp.map((t) => (
                  <li key={t.id}><Link href={t.href} className="block py-2.5"><span className="block text-[15px]">{t.what}</span><span className="block text-xs text-[var(--quiet)]">{t.where}{t.when ? ` · ${when(t.when)}` : ""}</span></Link></li>
                ))}
              </ul>
            ) : <Empty>Nothing else on the list.</Empty>}
          </Card>}

          {kyle ? (
            <Card title="Latest activity">
              <p className="mb-2 text-xs text-[var(--quiet)]">Last backend tick: {tick ? when(tick) : "none logged yet"}</p>
              <Table rows={[...s.log].reverse().slice(0, 5).map((l) => ({ ...l, ts: when(l.ts), actor: WHO[l.actor] ?? l.actor }))} cols={[["message", "Note"], ["actor", "Who"], ["ts", "When"]]} empty="No activity yet." />
            </Card>
          ) : scout ? (
            <Card className="rotate-[-0.6deg]">
              <p className="text-xs font-semibold text-violet-600">Idea from Scout</p>
              <p className="mt-1 font-semibold">{scout.topic}</p>
              <p className="text-sm text-[var(--quiet)]">{scout.finding}</p>
              <Link href="/ideas" className={`${btn.quiet} mt-3 min-h-9 text-sm`}>See it in Ideas</Link>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
