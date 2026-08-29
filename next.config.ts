import type { NextConfig } from "next";

/**
 * next/image refuses any remote host it was not told about, and every seeded or
 * staff-uploaded photo is served from Supabase Storage. The host cannot be
 * hard-coded: it carries the project ref, and the project does not exist until
 * the owner creates it.
 *
 * So it is derived from NEXT_PUBLIC_SUPABASE_URL at config load. Absent or
 * malformed is a normal state — Phase 1 serves everything out of public/ — and
 * must not fail the build, so it degrades to no remote host rather than
 * throwing. Protocol and port come from the URL too, which is what makes a
 * local `supabase start` (http://127.0.0.1:54321) work as well as the cloud.
 */
function supabaseImagePatterns(): NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
> {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return [];

  try {
    const { protocol, hostname, port } = new URL(raw);
    if (protocol !== "https:" && protocol !== "http:") return [];
    return [
      {
        protocol: protocol === "https:" ? "https" : "http",
        hostname,
        // "" means the protocol's default port, which is what the cloud uses.
        port,
        // Only the public bucket path. Signed and authenticated object URLs
        // are not something next/image should be fetching on its own.
        pathname: "/storage/v1/object/public/**",
      },
    ];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseImagePatterns(),
  },
};

export default nextConfig;
