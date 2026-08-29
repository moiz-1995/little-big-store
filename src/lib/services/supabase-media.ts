/**
 * Real photo storage.
 *
 * This is the feature the owner asked for: a staff member picks a photo on
 * their phone and a customer sees it. `BrowserPreviewMediaService` made that
 * feel real; this makes it true. The wizard's code does not change — it reads
 * every limit and the "only in this tab" warning off the service, and
 * `isEphemeral` is false here, so that warning removes itself.
 *
 * Uploads run in the browser through the signed-in admin's client, so the
 * bucket's RLS policy is what authorises them. The anon key alone must not be
 * able to write; that check belongs in the database, not here.
 */

import { MediaValidationError, type MediaService, type UploadedMedia } from "./media";
import { authedBrowserClient } from "./supabase-auth";

/**
 * Mirrors the limits in `media.ts`, which keeps them module-private. These are
 * the numbers the uploader prints, because it reads them back off this object.
 */
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_BYTES = 8 * 1024 * 1024;

/** The extension comes from the content type, never from the file name — a
 *  photo saved as `.jpg` by a camera app can still be a PNG. */
const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const BUCKET = process.env.NEXT_PUBLIC_SUPABASE_MEDIA_BUCKET || "product-media";

/** Paths never repeat, so an object can be cached until the heat death. */
const CACHE_SECONDS = "31536000";

function slugPart(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  const slug = stem
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "photo";
}

/**
 * `products/2026/08/<uuid>-front-shot.jpg`.
 *
 * The uuid is what makes this collision-proof, and it is why editing the same
 * product twice is safe: the second upload lands on a new key instead of
 * replacing the first. The live product page keeps working while the edit is in
 * progress, no CDN cache serves a stale byte range under a reused URL, and two
 * staff uploading `IMG_0001.jpg` at the same moment do not overwrite each
 * other. The cost is that a replaced photo leaves its predecessor behind —
 * see `revoke` below.
 */
function objectPath(file: File): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const ext = EXTENSION[file.type] ?? "jpg";
  return `products/${year}/${month}/${crypto.randomUUID()}-${slugPart(file.name)}.${ext}`;
}

function readDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const done = (value: { width: number; height: number } | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => done(null);
    img.src = url;
  });
}

function check(file: File) {
  if (!ACCEPTED.includes(file.type)) {
    throw new MediaValidationError(
      `${file.name} is not a photo we can use. Please use a JPG, PNG or WEBP file.`
    );
  }
  if (file.size > MAX_BYTES) {
    throw new MediaValidationError(`${file.name} is too large. Please use a photo under 8 MB.`);
  }
}

/**
 * A failed upload is not a bad file, but `MediaValidationError` is the only
 * channel the uploader shows the owner verbatim — anything else is reported as
 * "could not be opened", which would be a lie about a storage outage.
 */
function uploadFailed(fileName: string, message: string): MediaValidationError {
  const m = message.toLowerCase();
  if (m.includes("row-level security") || m.includes("unauthorized") || m.includes("jwt")) {
    return new MediaValidationError(
      `${fileName} was not saved because your login has expired. Log in again and pick it once more.`
    );
  }
  if (m.includes("bucket not found")) {
    return new MediaValidationError(
      `${fileName} could not be saved — photo storage is not set up yet. Tell your developer the "${BUCKET}" bucket is missing.`
    );
  }
  if (m.includes("exceeded") || m.includes("payload too large")) {
    return new MediaValidationError(`${fileName} is too large for the store. Please use a smaller photo.`);
  }
  return new MediaValidationError(
    `${fileName} did not finish uploading. Check your connection and try it again.`
  );
}

export class SupabaseStorageMediaService implements MediaService {
  readonly maxFileBytes = MAX_BYTES;
  readonly acceptedTypes = ACCEPTED;
  readonly isEphemeral = false;

  async upload(files: File[]): Promise<UploadedMedia[]> {
    // Every file is checked before any of them is sent. Rejecting the fourth
    // photo after three have landed would leave three unreferenced objects in
    // the bucket that nothing will ever point at.
    for (const file of files) check(file);

    const supabase = authedBrowserClient();
    const storage = supabase.storage.from(BUCKET);
    const uploaded: UploadedMedia[] = [];

    for (const file of files) {
      const path = objectPath(file);

      const { error } = await storage.upload(path, file, {
        contentType: file.type,
        cacheControl: CACHE_SECONDS,
        // The path carries a uuid, so an existing object at this key means
        // something is wrong. Fail loudly rather than overwrite a live photo.
        upsert: false,
      });

      if (error) {
        // Roll the batch back so a half-finished drop does not litter the
        // bucket with objects no product row will ever reference.
        await Promise.all(uploaded.map((m) => this.remove(m).catch(() => {})));
        throw uploadFailed(file.name, error.message);
      }

      const dimensions = await readDimensions(file);
      const {
        data: { publicUrl },
      } = storage.getPublicUrl(path);

      uploaded.push({
        // The object path, not a random token: it is already unique, and it is
        // what `remove()` needs to find the file again without a lookup table.
        id: path,
        url: publicUrl,
        fileName: file.name,
        sizeBytes: file.size,
        width: dimensions?.width,
        height: dimensions?.height,
        ephemeral: false,
      });
    }

    return uploaded;
  }

  /**
   * Releases the local preview — which, once the file is in the bucket, means
   * doing nothing.
   *
   * Deliberately not a delete. `MediaUploader` revokes every picked photo when
   * the screen unmounts, and the wizard revokes on reorder-and-remove; wiring a
   * delete in here would destroy an owner's uploads because they navigated
   * away. Deleting is a decision, so it has its own method, and unreferenced
   * objects are swept server-side against `product_images` instead.
   */
  revoke(media: UploadedMedia): void {
    if (media.ephemeral) {
      try {
        URL.revokeObjectURL(media.url);
      } catch {
        /* already revoked */
      }
    }
  }

  /** Explicit deletion. Best-effort: a photo left in the bucket costs pennies,
   *  a failed save because cleanup threw costs the owner their work. */
  async remove(media: UploadedMedia): Promise<void> {
    if (media.ephemeral) {
      this.revoke(media);
      return;
    }
    await authedBrowserClient().storage.from(BUCKET).remove([media.id]);
  }
}

export const supabaseMediaService: MediaService = new SupabaseStorageMediaService();
