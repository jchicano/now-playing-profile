export interface NowPlayingProps {
  cover?: string;
  track: string;
  artist: string;
  progress: number;
  duration: number;
  isPlaying: boolean;
}

const FONT_FAMILY =
  "-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif,Apple Color Emoji,Segoe UI Emoji";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textStyle(color: string, weight: number): string {
  return `white-space:pre;font-size:14px;line-height:1.5;font-family:${FONT_FAMILY};color:${color};font-weight:${weight}`;
}

function playerStyles(durationMs: number, progressMs: number): string {
  return `
            .paused { 
              animation-play-state: paused !important;
              background: #e1e4e8 !important;
            }

            img:not([src]) {
              content: url("data:image/gif;base64,R0lGODlhAQABAPAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==");
              border-radius: 6px;
              background: #FFF;
              border: 1px solid #e1e4e8;
            }

            p {
              display: block;
              opacity: 0;
            }

            .progress-bar {
              position: relative;
              width: 100%;
              height: 4px;
              margin: -1px;
              border: 1px solid #e1e4e8;
              border-radius: 4px;
              overflow: hidden;
              padding: 2px;
              z-index: 0;
            }

            #progress {
              position: absolute;
              top: -1px;
              left: 0;
              width: 100%;
              height: 6px;
              transform-origin: left center;
              background-color: #24292e;
              animation: progress ${durationMs}ms linear;
              animation-delay: -${progressMs}ms;
            }
            
            .progress-bar,
            #track,
            #artist,
            #cover {
              opacity: 0;
              animation: appear 300ms ease-out forwards;
            }

            #track {
              animation-delay: 400ms;
            }
            #artist {
              animation-delay: 500ms;
            }
            .progress-bar {
              animation-delay: 550ms;
              margin-top: 4px;
            }

            #cover {
              animation-name: cover-appear;
              animation-delay: 300ms;
              box-shadow: 0 1px 3px rgba(0,0,0,0.1), 0 3px 10px rgba(0,0,0,0.05);
            }

            #cover:not([src]) {
              box-shadow: none;
            }

            @keyframes cover-appear {
              from {
                opacity: 0;
                transform: scale(0.8);
              }
              to {
                opacity: 1;
                transform: scale(1);
              }
            }

            @keyframes appear {
              from {
                opacity: 0;
                transform: translateX(-8px);
              }
              to {
                opacity: 1;
                transform: translateX(0);
              }
            }

            @keyframes progress {
              from {
                transform: scaleX(0)
              }
              to {
                transform: scaleX(1)
              }
            }
        `;
}

/**
 * Renders the 256x64 "Now Playing" SVG embedded in the GitHub profile README.
 * Plain string templating keeps the function dependency-free (no React
 * runtime needed inside the serverless function).
 */
export function renderNowPlaying({
  cover,
  track,
  artist,
  progress,
  duration,
  isPlaying,
}: NowPlayingProps): string {
  const durationMs = Math.max(0, Math.round(Number(duration) || 0));
  const progressMs = Math.max(0, Math.round(Number(progress) || 0));
  const hasTrack = track.length > 0;

  const coverImg = cover
    ? `<img id="cover" src="${escapeHtml(cover)}" width="48" height="48" alt=""/>`
    : `<img id="cover" width="48" height="48" alt=""/>`;

  const trackText = escapeHtml(track);
  const artistText = escapeHtml(artist || "Nothing playing...");

  const containerClass = isPlaying ? "disabled" : "";
  const progressClass = isPlaying ? "" : "paused";

  return `<svg fill="none" width="256" height="64" viewBox="0 0 256 64" xmlns="http://www.w3.org/2000/svg"><foreignObject width="256" height="64"><div xmlns="http://www.w3.org/1999/xhtml"><style>
              * {
                margin: 0;
                box-sizing: border-box;
              }
            </style><style>${playerStyles(durationMs, progressMs)}</style><div class="${containerClass}" style="display:flex;align-items:center;padding-top:8px;padding-left:4px">${coverImg}<div style="display:flex;flex:1;flex-direction:column;margin-top:-4px;margin-left:8px"><p style="${textStyle(
    "#24292e",
    600
  )}" id="track">${trackText}</p><p style="${textStyle(
    hasTrack ? "#24292e" : "#586069",
    400
  )}" id="artist">${artistText}</p>${
    hasTrack
      ? `<div class="progress-bar"><div id="progress" class="${progressClass}"></div></div>`
      : ""
  }</div></div></div></foreignObject></svg>`;
}
