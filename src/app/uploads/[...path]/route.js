import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

// Serves user-uploaded media from UPLOAD_DIR (a persistent volume in Docker/K8s).
// Next.js does not serve files added to /public after build, hence this route.
const ROOT = path.resolve(process.env.UPLOAD_DIR || "./storage/uploads");
const TYPES = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".avif": "image/avif", ".svg": "image/svg+xml", ".gif": "image/gif" };

/**
 * Social previews and ad catalogues (Meta, WhatsApp) handle JPG better than WebP. When "x.jpg" is
 * requested but only "x.webp" exists, convert it once and keep the JPG next to it.
 */
async function ensureJpegFromWebp(jpgPath) {
  try {
    await stat(jpgPath);
    return; // already there
  } catch {}
  const webp = jpgPath.replace(/\.jpe?g$/i, ".webp");
  try {
    const info = await stat(webp);
    if (info.size > 15 * 1024 * 1024) return;
    const sharp = (await import("sharp")).default;
    const out = await sharp(await readFile(webp))
      .flatten({ background: "#ffffff" })
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    await writeFile(jpgPath, out);
  } catch {
    // no .webp source (or not writable) — the normal 404 path handles it
  }
}

export async function GET(_req, { params }) {
  const parts = (await params).path || [];
  const file = path.resolve(ROOT, ...parts);
  if (!file.startsWith(ROOT + path.sep)) return new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });
  if (type === "image/jpeg") await ensureJpegFromWebp(file);
  try {
    const [buf, info] = await Promise.all([readFile(file), stat(file)]);
    return new Response(buf, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(info.size),
        "Cache-Control": "public, max-age=31536000, immutable",
        "Last-Modified": info.mtime.toUTCString(),
        ...(type === "image/svg+xml" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" }),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
