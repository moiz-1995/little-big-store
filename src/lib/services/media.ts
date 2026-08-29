/**
 * Media service.
 *
 * Phase 1 uses `URL.createObjectURL` so the admin's upload step is genuinely
 * usable — you pick files, you see them, you reorder them, you choose a cover.
 * Nothing leaves the browser and nothing survives a refresh, which is exactly
 * what "no storage connected yet" should feel like.
 *
 * PHASE 2: swap `BrowserPreviewMediaService` for `CloudinaryMediaService` (or
 * `SupabaseStorageMediaService`). `upload()` becomes a real network call that
 * returns a durable URL. The wizard's code does not change.
 */

export interface UploadedMedia {
  id: string;
  url: string;
  fileName: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  /** True while the URL is an object: URL that dies with the tab. */
  ephemeral: boolean;
}

export interface MediaService {
  upload(files: File[]): Promise<UploadedMedia[]>;
  revoke(media: UploadedMedia): void;
  readonly maxFileBytes: number;
  readonly acceptedTypes: string[];
  readonly isEphemeral: boolean;
}

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_BYTES = 8 * 1024 * 1024;

export class MediaValidationError extends Error {}

function readDimensions(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

class BrowserPreviewMediaService implements MediaService {
  readonly maxFileBytes = MAX_BYTES;
  readonly acceptedTypes = ACCEPTED;
  readonly isEphemeral = true;

  async upload(files: File[]): Promise<UploadedMedia[]> {
    const out: UploadedMedia[] = [];

    for (const file of files) {
      if (!ACCEPTED.includes(file.type)) {
        throw new MediaValidationError(
          `${file.name} is not a photo we can use. Please use a JPG, PNG or WEBP file.`
        );
      }
      if (file.size > MAX_BYTES) {
        throw new MediaValidationError(
          `${file.name} is too large. Please use a photo under 8 MB.`
        );
      }

      const url = URL.createObjectURL(file);
      const dims = await readDimensions(url);
      out.push({
        id: `m-${Math.random().toString(36).slice(2, 10)}`,
        url,
        fileName: file.name,
        sizeBytes: file.size,
        width: dims?.width,
        height: dims?.height,
        ephemeral: true,
      });
    }

    return out;
  }

  revoke(media: UploadedMedia) {
    if (media.ephemeral) {
      try {
        URL.revokeObjectURL(media.url);
      } catch {
        /* already revoked */
      }
    }
  }
}

export const mediaService: MediaService = new BrowserPreviewMediaService();

/** Owner-facing guidance shown beside the uploader. Order matters. */
export const PHOTO_GUIDE = [
  { role: "Front", hint: "The whole product, straight on. This is usually your cover photo." },
  { role: "Angled", hint: "Turned slightly, so it looks three-dimensional." },
  { role: "Back", hint: "The back — straps, panels, anything on the reverse." },
  { role: "Interior", hint: "Open, showing the inside and the pockets." },
  { role: "Detail", hint: "Close up on a zip, a buckle or the stitching." },
  { role: "Lifestyle", hint: "Being used or worn, in a real setting." },
  { role: "Scale", hint: "Next to something familiar, so size is obvious." },
] as const;
