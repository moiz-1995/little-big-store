import type { Metadata } from "next";
import Link from "next/link";
import {
  ExternalLink,
  FolderTree,
  Lock,
  NotebookPen,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { AdminPage, AdminCard, EmptyState } from "@/components/admin/shell";
import { adminRepo as repo } from "@/lib/repositories";
import type { Category, World } from "@/lib/domain/types";

export const metadata: Metadata = {
  title: "Categories",
};

/**
 * The two worlds, in the order the owner thinks about them. Kept here rather
 * than derived from the list so an empty world still gets a heading and an
 * empty state instead of quietly disappearing off the screen.
 */
const WORLDS: { id: World; heading: string; sub: string }[] = [
  {
    id: "little",
    heading: "Little — school and kids",
    sub: "Preschool through secondary. Bags, boxes, bottles and the stationery list.",
  },
  {
    id: "big",
    heading: "Big — work, travel and home",
    sub: "Students, offices, trips, and the bags mums and dads actually carry.",
  },
];

export default async function AdminCategoriesPage() {
  // Read through `repo` rather than the demo lists directly, so this screen
  // keeps working untouched on the day the real database is switched on.
  const [categories, live, notLive] = await Promise.all([
    repo.categories.list(),
    repo.products.list(),
    repo.products.list({ status: "draft" }),
  ]);

  const liveCount = new Map<string, number>();
  for (const p of live) liveCount.set(p.categoryId, (liveCount.get(p.categoryId) ?? 0) + 1);

  const draftCount = new Map<string, number>();
  for (const p of notLive) draftCount.set(p.categoryId, (draftCount.get(p.categoryId) ?? 0) + 1);

  const bare = categories.filter((c) => (liveCount.get(c.id) ?? 0) === 0).length;

  return (
    <AdminPage
      title="Categories"
      description="Categories are the shelves of your shop. Every product sits on exactly one, and customers use them to narrow down what they are looking for."
      actions={<AddCategoryAction />}
    >
      <ComingWithTheDatabase />

      {categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No categories set up yet"
          body="Categories arrive with your shop when it is first set up. If this screen stays empty, tell us and we will put your shelves back."
        />
      ) : (
        <>
          <p className="mt-6 text-[0.875rem] text-muted-foreground">
            <span data-numeric className="font-medium text-foreground">
              {categories.length}
            </span>{" "}
            categories in total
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

          <div className="mt-4 space-y-6">
            {WORLDS.map((world) => {
              const rows = categories.filter((c) => c.world === world.id);
              return (
                <AdminCard key={world.id} title={world.heading} description={world.sub}>
                  {rows.length === 0 ? (
                    <EmptyState
                      icon={FolderTree}
                      title={`Nothing on the ${world.id === "little" ? "Little" : "Big"} side yet`}
                      body="When categories are added to this side of the shop they will be listed here, with a count of what is live in each."
                    />
                  ) : (
                    <CategoryTable
                      world={world.id}
                      rows={rows}
                      liveCount={liveCount}
                      draftCount={draftCount}
                    />
                  )}
                </AdminCard>
              );
            })}
          </div>
        </>
      )}
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */

/**
 * Disabled on purpose. A form that took the owner's typing and threw it away
 * on the next page load would be worse than no form at all, so the button
 * stays off and says exactly when it turns on.
 */
function AddCategoryAction() {
  return (
    <div className="max-w-[15rem]">
      <button
        type="button"
        disabled
        aria-describedby="add-category-note"
        title="Adding categories starts working when your shop gets its database."
        className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase opacity-45"
      >
        <Plus className="size-4" aria-hidden="true" />
        Add category
        <Lock className="size-3.5" aria-hidden="true" />
      </button>
      <p id="add-category-note" className="mt-2 text-[0.75rem] text-muted-foreground">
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
            Category names, their short lines and their shop links are fixed while your shop
            is still running on practice information. Adding, renaming and reordering all
            arrive together, with the same update that makes your changes permanent.
          </p>

          <p className="mt-4 text-[0.875rem] font-medium">What you can do today</p>
          <ul className="mt-2 space-y-2 text-[0.875rem] text-muted-foreground">
            <li className="flex items-start gap-2.5">
              <ExternalLink className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Tap any category name below to open it on your shop and see exactly what a
                customer sees.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <FolderTree className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Spot the bare shelves. A category with nothing live in it still shows in the
                shop and looks empty —{" "}
                <Link
                  href="/admin/products"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  publish a product into it
                </Link>{" "}
                or leave it out of your menu for now.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <NotebookPen className="mt-[3px] size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Keep a list of the names and short lines you want changed. Write it on paper
                or send yourself a WhatsApp message — nothing typed on this screen would be
                kept yet.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function CategoryTable({
  world,
  rows,
  liveCount,
  draftCount,
}: {
  world: World;
  rows: Category[];
  liveCount: Map<string, number>;
  draftCount: Map<string, number>;
}) {
  const th =
    "py-2 text-[0.6875rem] font-semibold tracking-[0.12em] text-muted-foreground uppercase";

  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">
        {world === "little" ? "Little" : "Big"} categories, with the short line shown on the
        shop and how many products are live in each.
      </caption>
      <thead>
        <tr className="border-b border-border">
          <th scope="col" className={`${th} pr-3`}>
            Category
          </th>
          <th scope="col" className={`${th} hidden pr-3 md:table-cell`}>
            Shop link
          </th>
          <th scope="col" className={`${th} hidden pr-3 md:table-cell`}>
            Short line on the shop
          </th>
          <th scope="col" className={`${th} pl-3 text-right`}>
            Live
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => {
          const liveHere = liveCount.get(c.id) ?? 0;
          const draftHere = draftCount.get(c.id) ?? 0;
          return (
            <tr key={c.id} className="border-b border-border align-top last:border-0">
              <td className="py-2 pr-3">
                <Link
                  href={`/shop?category=${c.slug}`}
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

                {/* Narrow screens carry the link and the short line inside this cell
                    instead of adding columns, so the page never scrolls sideways. */}
                <div className="pb-3 md:hidden">
                  <p className="font-mono text-[0.75rem] break-all text-muted-foreground">
                    /shop?category={c.slug}
                  </p>
                  {c.blurb && (
                    <p className="mt-1 text-[0.8125rem] text-muted-foreground">{c.blurb}</p>
                  )}
                </div>
              </td>

              <td className="hidden py-4 pr-3 align-middle md:table-cell">
                <span className="font-mono text-[0.75rem] break-all text-muted-foreground">
                  {c.slug}
                </span>
              </td>

              <td className="hidden py-4 pr-3 align-middle text-[0.875rem] text-muted-foreground md:table-cell">
                {c.blurb ?? <span className="text-muted-foreground/60">No short line set</span>}
              </td>

              <td className="py-4 pl-3 text-right align-middle">
                <span data-numeric className="text-[0.9375rem] font-medium">
                  {liveHere}
                </span>
                {/* Owner protection: a shelf customers can reach but find bare. */}
                {liveHere === 0 && (
                  <p className="mt-0.5 text-[0.75rem] font-medium text-mango-deep">Empty</p>
                )}
                {draftHere > 0 && (
                  <p className="mt-0.5 text-[0.75rem] text-muted-foreground">
                    <span data-numeric>{draftHere}</span> not published
                  </p>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
