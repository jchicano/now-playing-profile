import type { IncomingMessage, ServerResponse } from "node:http";
import { renderNowPlaying } from "../components/NowPlaying";
import { getNowPlaying, type TrackInfo } from "../utils/spotify";

const COVER_TIMEOUT_MS = 8000;

/**
 * Spotify cover art is fetched server-side and inlined as a data URI so the
 * SVG is self-contained (GitHub's image proxy cannot rely on external images
 * inside an <img>-rendered SVG).
 */
async function fetchCoverAsDataUrl(url: string): Promise<string | undefined> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(COVER_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`[now-playing] Cover request failed (${response.status})`);
      return undefined;
    }
    const contentType =
      response.headers.get("content-type")?.split(";")[0]?.trim() ||
      "image/jpeg";
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${contentType};base64,${bytes.toString("base64")}`;
  } catch (error) {
    console.error("[now-playing] Could not fetch cover art:", error);
    return undefined;
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const shouldOpen = url.searchParams.has("open");

  let current: TrackInfo | null = null;
  try {
    current = await getNowPlaying();
  } catch (error) {
    // Never break the profile README: log the real cause in the Vercel
    // function logs and fall back to the "Nothing playing..." state.
    console.error("[now-playing] Could not read Spotify playback:", error);
  }

  if (shouldOpen) {
    if (current?.url) {
      res.statusCode = 302;
      res.setHeader("Location", current.url);
      res.setHeader("Cache-Control", "no-store");
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end();
    return;
  }

  const cover = current?.coverUrl
    ? await fetchCoverAsDataUrl(current.coverUrl)
    : undefined;

  const svg = renderNowPlaying({
    cover,
    track: current?.track ?? "",
    artist: current?.artist ?? "",
    isPlaying: current?.isPlaying ?? false,
    progress: current?.progress ?? 0,
    duration: current?.duration ?? 0,
  });

  res.statusCode = 200;
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=1, stale-while-revalidate=30");
  res.end(svg);
}
