import type { Metadata } from "next";
import Link from "next/link";
import {
  ExternalLink,
  Layers,
  Lock,
  NotebookPen,
  Plus,
  Star,
  TriangleAlert,
} from "lucide-react";
import { AdminPage, AdminCard, EmptyState } from "@/components/admin/shell";
import { adminRepo as repo } from "@/lib/repositories";
import type { Collection } from "@/lib/domain/types";

export const metadata: Metadata = {
  title: "Collections",
};

/** Plain words for where a collection appears. The owner never sees "both". */
const WHERE: Record<Collection["world"], string> = {
  little: "Little side",
  big: "Big side",
  both: "Both sides",
};

export default async function AdminCollectionsPage() {
  // Read through `repo` rather than the demo lists directly, so this screen
  // keeps working untouched on the day the real database is switched on.
  const [collections, live] = await Promise.all([
    repo.collections.list(),
    repo.products.list(),
  ]);

  const liveCount = new Map<string, number>();
  for (const p of live) {
    for (const id of p.collectionIds) {
      liveCount.set(id, (liveCount.get(id) ?? 0) + 1);
    }
  }

  const featured = collections.filter((c) => c.featured).length;
  const bare = collections.filter((c) => (liveCount.get(c.id) ?? 0) === 0).length;

  return (
    <AdminPage
      title="Collections"
      description="A collection is a group you put together yourself — Back to School, Bundles, Gifts. A product can sit in as many as you like, and each one gets its own page on your shop."
      actions={<AddCollectionAction />}
    >
      <ComingWithTheDatabase />

      {collections.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No collections set up yet"
          body="Collections are put together when your shop is first set up. If this screen stays empty, tell us and we will put your groups back."
        />
      ) : (
        <>
          <p className="mt-6 text-[0.875rem] text-muted-foreground">
            <span data-numeric className="font-medium text-foreground">
              {collections.length}
            </span>{" "}
            collections ·{" "}
            <span data-numeric className="font-medium text-foreground">
              {featured}
            </span>{" "}
            marked to be shown first
            {bare > 0 && (
              <>
                {" · "}
                <span data-numeric className="font-medium text-foreground">
                  {bare}
                </span>{" "}
                with nothing live in them
              </>
            )}
            .
          </p>

          <AdminCard
            className="mt-4"
            title="Every collection"
            description="Tap a name to open that collection on your shop, exactly as a customer sees it."
          >
            <CollectionTable rows={collections} liveCount={liveCount} />
          </AdminCard>
        </>
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Disabled on purpose. Offering a form now would take the owner's wording and
 * lose it on the next page load, so the button stays off and says when it
 * turns on.
 */
function AddCollectionAction() {
  return (
    <div className="max-w-[15rem]">
      <button
        type="button"
        disabled
        aria-describedby="add-collection-note"
        title="Making new collections starts working when your shop gets its database."
        className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase opacity-45"
      >
        <Plus className="size-4" aria-hidden="true" />
        Add collection
        <Lock className="size-3.5" aria-hidden="true" />
      </button>
      <p id="add-collection-note" className="mt-2 text-[0.75rem] text-muted-foreground">
        Switched off for now. It starts working in the same update that makes everything
        you save stay saved.
      </p>
    </div>
  );
}

function ComingWithTheDatabase() {
  return (
    <div className="rounded-lg border border-dashed border-mango-deep/40 bg-mango/10 p-5">
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-mango-deep" aria-hidden="true" />
        <div>
          <h2 className="text-[0.9375rem] font-semibold">
            You can look, but not change — yet
          </h2>
          <p className="mt-1.5 max-w-[62ch] text-[0.875rem] text-muted-foreground">
            Making a new collection, rewriting its wording, choosing which products go in it
            and reordering them all arrive together, with the same update that makes your
            changes permanent. Until then this screen is a clear view of what is already set
            up.
          </p>

          <p className="mt-4 text-[0.875rem] font-medium">What you can do today</p>
          <ul className="mt-2 space-y-2 text-[0.875rem] text-muted-foreground">
            <li className="flex items-start gap-2.5">
              <ExternalLink className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Open each collection on your shop and read the wording out loud. If a line
                sounds wrong to you, it will sound wrong to a customer.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Layers className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Watch for empty ones. A collection with nothing live in it still has a page,
                and a customer who lands on it sees a blank shop —{" "}
                <Link
                  href="/admin/products"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  publish something into it
                </Link>{" "}
                or keep the link out of your posts for now.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <NotebookPen className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Note down the collections you want next — a Ramzan set, a Gifts under 3,000
                group. Keep the list on paper or in a WhatsApp message to yourself; nothing
                typed on this screen would be kept yet.
              </span>
            </li>
          </ul>

          <p className="mt-4 max-w-[62ch] text-[0.8125rem] text-muted-foreground">
            <span className="font-medium text-foreground">About “shown first”:</span> it
            marks the collections meant to lead the shop. The menu across the top of your
            site is still set by hand, so this mark does not move anything on its own yet.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function CollectionTable({
  rows,
  liveCount,
}: {
  rows: Collection[];
  liveCount: Map<string, number>;
}) {
  const th =
    "py-2 text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase";

  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">
        Every collection, with the wording shown on its page, whether it is marked to be
        shown first, and how many products are live in it.
      </caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className={`${th} pr-3`}>
            Collection
          </th>
          <th scope="col" className={`${th} hidden pr-3 md:table-cell`}>
            Shown first
          </th>
          <th scope="col" className={`${th} pl-3 text-right`}>
            Live
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => {
          const count = liveCount.get(c.id) ?? 0;
          return (
            <tr key={c.id} className="border-b border-border align-top last:border-0">
              <td className="py-2 pr-3">
                <Link
                  href={`/shop/${c.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-medium underline-offset-4 hover:underline"
                >
                  {c.name}
                  <ExternalLink
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="sr-only">— open on the shop in a new tab</span>
                </Link>

                <div className="max-w-[52ch] pb-3">
                  <p className="font-display text-[0.9375rem] tracking-[-0.01em]">
                    “{c.headline}”
                  </p>
                  <p className="mt-1 text-[0.875rem] text-muted-foreground">
                    {c.description}
                  </p>
                  <p className="mt-1.5 font-mono text-[0.75rem] break-all text-muted-foreground">
                    /shop/{c.slug}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-border px-2 py-0.5 text-[0.75rem] text-muted-foreground">
                      {WHERE[c.world]}
                    </span>
                    {/* Repeated inline for narrow screens, where the column below is
                        hidden so the page never scrolls sideways. */}
                    {c.featured && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-mango/25 px-2 py-0.5 text-[0.75rem] font-medium text-ink md:hidden">
                        <Star className="size-3" aria-hidden="true" />
                        Shown first
                      </span>
                    )}
                  </div>
                </div>
              </td>

              <td className="hidden py-4 pr-3 align-middle md:table-cell">
                {c.featured ? (
                  <span className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium">
                    <Star className="size-3.5 text-mango-deep" aria-hidden="true" />
                    Yes
                  </span>
                ) : (
                  <span className="text-[0.875rem] text-muted-foreground">No</span>
                )}
              </td>

              <td className="py-4 pl-3 text-right align-middle">
                <span data-numeric className="text-[0.9375rem] font-medium">
                  {count}
                </span>
                {/* Owner protection: a page customers can reach but find blank. */}
                {count === 0 && (
                  <p className="mt-0.5 text-[0.75rem] font-medium text-mango-deep">Empty</p>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
