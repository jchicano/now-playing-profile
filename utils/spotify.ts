export interface TrackInfo {
  track: string;
  artist: string;
  coverUrl?: string;
  isPlaying: boolean;
  progress: number;
  duration: number;
  url?: string;
}

interface SpotifyImage {
  url?: string;
}

interface SpotifyTrack {
  name?: string;
  duration_ms?: number;
  external_urls?: { spotify?: string };
  artists?: Array<{ name?: string }>;
  album?: { images?: SpotifyImage[] };
  /** Podcast episodes expose their images directly on the episode item. */
  images?: SpotifyImage[];
  show?: { name?: string; publisher?: string };
}

interface CurrentlyPlayingResponse {
  is_playing?: boolean;
  progress_ms?: number;
  item?: SpotifyTrack | null;
}

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const CURRENTLY_PLAYING_URL =
  "https://api.spotify.com/v1/me/player/currently-playing";
const REQUEST_TIMEOUT_MS = 8000;

/** Read the first non-empty env var from a list of accepted names. */
function readEnv(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  return undefined;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

// Serverless instances are reused between invocations, so keeping the access
// token around avoids hitting Spotify's token endpoint on every request.
let cachedToken: CachedToken | null = null;

async function requestAccessToken(): Promise<CachedToken> {
  const clientId = readEnv("SPOTIFY_CLIENT_ID");
  const clientSecret = readEnv("SPOTIFY_CLIENT_SECRET", "CLIENT_SECRET");
  const refreshToken = readEnv("SPOTIFY_REFRESH_TOKEN", "REFRESH_TOKEN");

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Spotify credentials. Set SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET (or CLIENT_SECRET) and SPOTIFY_REFRESH_TOKEN in the Vercel project's environment variables."
    );
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(
        `${clientId}:${clientSecret}`
      ).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const body = await response.text();
  if (!response.ok) {
    // The response body is something like {"error":"invalid_grant"}: safe to
    // log (no credentials) and very useful for diagnosing expired tokens.
    throw new Error(
      `Spotify token refresh failed (${response.status}): ${body.slice(0, 300)}`
    );
  }

  let payload: { access_token?: string; expires_in?: number };
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error("Spotify token endpoint returned invalid JSON");
  }

  if (!payload.access_token) {
    throw new Error("Spotify token response did not include an access_token");
  }

  const ttlSeconds =
    typeof payload.expires_in === "number" ? payload.expires_in : 3600;

  return {
    value: payload.access_token,
    // Refresh a minute before Spotify says the token expires.
    expiresAt: Date.now() + Math.max(ttlSeconds - 60, 30) * 1000,
  };
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.value;
  }
  cachedToken = await requestAccessToken();
  return cachedToken.value;
}

function requestCurrentlyPlaying(accessToken: string): Promise<Response> {
  return fetch(CURRENTLY_PLAYING_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

function toTrackInfo(data: CurrentlyPlayingResponse): TrackInfo | null {
  const item = data.item;
  if (!item || typeof item !== "object" || !item.name) return null;

  // Spotify returns album images widest-first, so the last one is the
  // smallest and keeps the SVG payload small.
  const images = item.album?.images ?? item.images ?? [];
  const coverUrl = images.length
    ? images[images.length - 1]?.url
    : undefined;

  const artists = Array.isArray(item.artists)
    ? item.artists
        .map((artist) => artist?.name)
        .filter((name): name is string => Boolean(name))
        .join(", ")
    : "";

  const duration = Number(item.duration_ms) || 0;
  const rawProgress = Number(data.progress_ms) || 0;
  const progress = Math.min(Math.max(rawProgress, 0), duration || rawProgress);

  return {
    track: item.name,
    artist:
      artists ||
      item.show?.publisher ||
      item.show?.name ||
      "",
    coverUrl,
    isPlaying: Boolean(data.is_playing),
    progress,
    duration,
    url: item.external_urls?.spotify,
  };
}

/**
 * Returns the track currently playing on Spotify, or null when nothing is
 * playing (or Spotify returns an empty payload).
 */
export async function getNowPlaying(): Promise<TrackInfo | null> {
  let accessToken = await getAccessToken();
  let response = await requestCurrentlyPlaying(accessToken);

  // The cached access token may have been revoked or expired early; refresh
  // once and retry before giving up.
  if (response.status === 401) {
    accessToken = await getAccessToken(true);
    response = await requestCurrentlyPlaying(accessToken);
  }

  if (response.status === 204) return null;

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Spotify currently-playing request failed (${response.status}): ${body.slice(
        0,
        300
      )}`
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) return null;

  const data = (await response.json()) as CurrentlyPlayingResponse;
  return toTrackInfo(data);
}
