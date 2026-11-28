import { redirect } from "next/navigation";
import { OurPages, type OurPage } from "@/components/OurPages";
import { PageHeader } from "@/components/ui";
import { getSnapshot } from "@/lib/data";
import { OUR_PAGES, accountUrl } from "@/lib/labels";
import { canSee, viewer } from "@/lib/viewer";

/** Our pages: every public page the business has (Instagram, TikTok, the Etsy shop…), one tap to open. */
export default async function Accounts() {
  const [s, v] = await Promise.all([getSnapshot(), viewer()]);
  if (!canSee(v.view, "/accounts")) redirect("/");
  const pages: OurPage[] = OUR_PAGES.map((o) => {
    const a = s.accounts.find((x) => x.service.toLowerCase().includes(o.match));
    return { name: o.name, what: o.what, icon: o.icon, accountId: a?.account_id ?? "", link: a?.link ?? "", signIn: accountUrl(a?.service ?? o.match) || accountUrl(o.match), status: a?.status ?? "" };
  });
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Our pages" sub="Every place Miss Marilyn lives online. Tap one to open it." />
      <OurPages pages={pages} canWrite={v.canWrite} />
      {v.view === "kyle" && <p className="px-1 text-xs text-[var(--quiet)]">Status, owners and setup steps: System → Accounts. A page with no account row can't save a link yet: add the row in the accounts tab (service name containing &quot;{OUR_PAGES.map((o) => o.match).join("\", \"")}&quot;).</p>}
    </div>
  );
}
