"use client";

import { useEffect, useRef, useState } from "react";
import { ImageIcon, Loader2, Trash2, TriangleAlert, Upload, X } from "lucide-react";
import { EmptyState } from "@/components/admin/shell";
import {
  MediaValidationError,
  mediaService,
  type UploadedMedia,
} from "@/lib/services/media";
import { cn } from "@/lib/utils";

/**
 * The photo picker.
 *
 * Every fact on this screen — which file types are allowed, how large a photo
 * may be, whether a preview survives the tab closing — is read off
 * `mediaService` rather than typed in here. When real photo storage is
 * connected the limits update themselves and the "only in this tab" warning
 * disappears on its own, because it is drawn from `mediaService.isEphemeral`.
 */

/** "8 MB", "1.4 MB", "620 KB". The owner thinks in phone-photo sizes, not bytes. */
function fileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb >= 10 ? Math.round(mb) : Number(mb.toFixed(1))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "image/jpeg" -> "JPG". Taken from the service so this list can never drift. */
function typeLabel(mime: string): string {
  const sub = (mime.split("/")[1] ?? mime).toUpperCase();
  return sub === "JPEG" ? "JPG" : sub;
}

export function MediaUploader() {
  const [chosen, setChosen] = useState<UploadedMedia[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Keeps the newest list reachable from the tidy-up below without making that
  // tidy-up run (and throw away good previews) every time the list changes.
  const chosenRef = useRef<UploadedMedia[]>([]);
  useEffect(() => {
    chosenRef.current = chosen;
  }, [chosen]);

  // Leaving the screen releases every preview. Without this the browser holds
  // on to the memory for the whole visit.
  useEffect(
    () => () => {
      for (const media of chosenRef.current) mediaService.revoke(media);
    },
    []
  );

  const accepted = mediaService.acceptedTypes;
  const limitLine = `${accepted.map(typeLabel).join(", ")} — up to ${fileSize(
    mediaService.maxFileBytes
  )} each`;

  async function take(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (files.length === 0) return;

    setBusy(true);
    setProblems([]);
    setConfirmingClear(false);

    const added: UploadedMedia[] = [];
    const rejected: string[] = [];

    // Handed over one at a time on purpose. If the owner picks eight photos and
    // one of them is a screenshot that is too large, they keep the other seven
    // and are told plainly about the one that did not make it.
    for (const file of files) {
      try {
        const [media] = await mediaService.upload([file]);
        if (media) added.push(media);
      } catch (err) {
        rejected.push(
          err instanceof MediaValidationError
            ? err.message
            : `${file.name} could not be opened. Try saving it again from your phone and pick it once more.`
        );
      }
    }

    if (added.length > 0) setChosen((prev) => [...prev, ...added]);
    setProblems(rejected);
    setBusy(false);

    // Lets the owner pick the very same photo again after removing it.
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeOne(media: UploadedMedia) {
    mediaService.revoke(media);
    setChosen((prev) => prev.filter((m) => m.id !== media.id));
  }

  function clearAll() {
    for (const media of chosen) mediaService.revoke(media);
    setChosen([]);
    setProblems([]);
    setConfirmingClear(false);
  }

  return (
    <div>
      {/* ---------------- pick ---------------- */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void take(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-md border px-5 py-8 text-center transition-colors",
          dragging ? "border-ink bg-paper-sunk" : "border-border bg-paper/50"
        )}
      >
        <ImageIcon className="mx-auto size-6 text-muted-foreground/60" aria-hidden="true" />
        <p className="mt-3 text-[0.9375rem] font-medium">Pick photos from this device</p>
        <p className="mx-auto mt-1 max-w-[42ch] text-[0.875rem] text-muted-foreground">
          On a phone this opens your camera roll. On a computer you can also drag photos
          straight onto this box.
        </p>

        {/* The file box sits inside its own label, so the whole button is the
            label and the keyboard focus ring is visible on it. */}
        <label
          className={cn(
            "btn-tactile mx-auto mt-5 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-ink px-6 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase",
            "focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring",
            busy && "opacity-70"
          )}
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Opening…
            </>
          ) : (
            <>
              <Upload className="size-4" aria-hidden="true" />
              Choose photos
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={accepted.join(",")}
            disabled={busy}
            onChange={(e) => void take(e.target.files)}
            className="sr-only"
          />
        </label>

        <p className="mt-3 text-[0.8125rem] text-muted-foreground" data-numeric>
          {limitLine}
        </p>
      </div>

      {/* ---------------- what did not work ---------------- */}
      {problems.length > 0 && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-4"
        >
          <p className="text-[0.875rem] font-medium">
            {problems.length === 1
              ? "One photo was not added"
              : `${problems.length} photos were not added`}
          </p>
          <ul className="mt-2 space-y-1.5 text-[0.875rem] text-muted-foreground">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ---------------- the honest bit ---------------- */}
      {mediaService.isEphemeral && (
        <div className="mt-4 rounded-md border border-dashed border-mango-deep/40 bg-mango/10 p-4">
          <div className="flex items-start gap-3">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0 text-mango-deep"
              aria-hidden="true"
            />
            <p className="max-w-[68ch] text-[0.875rem] text-muted-foreground">
              <span className="font-medium text-foreground">
                These previews live only in this browser tab.
              </span>{" "}
              Nothing has been sent anywhere, nothing is attached to a product, and nobody
              else can see them. Close this tab or reload the page and the list below
              empties itself. A permanent home for photos arrives with the same update that
              makes your other changes stay saved.
            </p>
          </div>
        </div>
      )}

      {/* ---------------- picked so far ---------------- */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[0.9375rem] font-semibold">
            Picked so far
            {chosen.length > 0 && (
              <>
                {" — "}
                <span data-numeric>{chosen.length}</span>{" "}
                {chosen.length === 1 ? "photo" : "photos"}
              </>
            )}
          </h3>

          {chosen.length > 0 && !confirmingClear && (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="inline-flex h-11 items-center gap-2 rounded-md px-3 text-[0.875rem] text-muted-foreground transition-colors hover:bg-paper-sunk hover:text-foreground"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Clear the list
            </button>
          )}
        </div>

        {/* Clearing everything is the only step here that loses work, so it asks
            first and puts the gentler option on the left. */}
        {confirmingClear && (
          <div className="mt-3 rounded-md border border-border bg-paper p-4">
            <p className="text-[0.9375rem] font-medium">
              Clear all <span data-numeric>{chosen.length}</span>{" "}
              {chosen.length === 1 ? "photo" : "photos"} from this list?
            </p>
            <p className="mt-1.5 max-w-[60ch] text-[0.875rem] text-muted-foreground">
              You would have to find them on your device and pick them all over again. If
              only one photo is wrong, remove that one instead — each photo below has its
              own Remove button.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="h-11 rounded-md border border-border bg-white px-4 text-[0.875rem] font-medium transition-colors hover:bg-paper-sunk"
              >
                Keep them — I will remove just one
              </button>
              <button
                type="button"
                onClick={clearAll}
                className="h-11 rounded-md border border-destructive/40 bg-white px-4 text-[0.875rem] font-medium text-destructive transition-colors hover:bg-destructive/10"
              >
                Yes, clear all <span data-numeric>{chosen.length}</span>
              </button>
            </div>
          </div>
        )}

        {chosen.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              icon={ImageIcon}
              title="No photos picked yet"
              body="Use the Choose photos button above and whatever you pick will appear here, at the size and shape your shop would show it."
            />
          </div>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {chosen.map((media) => (
              <li key={media.id} className="rounded-md border border-border bg-white p-2">
                <div className="relative aspect-4/5 overflow-hidden rounded bg-paper-sunk">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a preview
                      that exists only in this browser; the image optimiser cannot
                      read it and never will. */}
                  <img
                    src={media.url}
                    alt={`Preview of ${media.fileName}`}
                    className="absolute inset-0 size-full object-cover"
                  />
                </div>

                <p className="mt-2 truncate text-[0.8125rem] font-medium" title={media.fileName}>
                  {media.fileName}
                </p>
                <p className="mt-0.5 text-[0.75rem] text-muted-foreground" data-numeric>
                  {fileSize(media.sizeBytes)}
                  {media.width && media.height ? ` · ${media.width} × ${media.height}` : ""}
                </p>

                <button
                  type="button"
                  onClick={() => removeOne(media)}
                  className="mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-border text-[0.8125rem] font-medium transition-colors hover:bg-paper-sunk"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  Remove
                  <span className="sr-only"> {media.fileName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
