# Now Playing on Spotify

Small serverless widget that renders a 256×64 SVG with the track currently playing on my Spotify account. It powers the "Now Playing" section of my [GitHub profile README](https://github.com/jchicano/jchicano).

- `GET /now-playing` → SVG image (cached ~1s at the edge)
- `GET /now-playing?open` → redirects to the current track on Spotify (or returns `200` when nothing is playing)

Deployed on Vercel (Node.js 24.x): https://now-playing-jchicano.vercel.app/now-playing

## Usage

```html
<a href="https://now-playing-jchicano.vercel.app/now-playing?open">
  <img src="https://now-playing-jchicano.vercel.app/now-playing" width="256" height="64" alt="Now Playing">
</a>
```

## Environment variables

Set these in the Vercel project (Settings → Environment Variables):

| Name | Description |
| --- | --- |
| `SPOTIFY_CLIENT_ID` | Client ID of the Spotify app |
| `SPOTIFY_CLIENT_SECRET` | Client secret of the Spotify app (`CLIENT_SECRET` is also accepted as an alias) |
| `SPOTIFY_REFRESH_TOKEN` | Refresh token obtained with the `user-read-playback-state user-read-currently-playing` scopes |

If the credentials are missing or the refresh token is no longer valid (Spotify returns `invalid_grant`), the function logs the real cause in the Vercel logs and renders the "Nothing playing..." state instead of returning a 500 error. To fix that, generate a new refresh token and update `SPOTIFY_REFRESH_TOKEN` in Vercel.

## Development

```bash
npm install
npm run typecheck
npx vercel dev
```

The function has no runtime dependencies: it uses the built-in `fetch` available in the Vercel Node.js runtime and builds the SVG with plain string templating (no React needed).

Based on [JoshLmao/now-playing-profile](https://github.com/JoshLmao/now-playing-profile), originally created by [natemoo-re](https://github.com/natemoo-re).
