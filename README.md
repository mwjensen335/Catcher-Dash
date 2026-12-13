# Battery Lab · Catcher Dashboard

Video rep review and catcher tracking, set up for Alex Cantwell.

It's a shared page: everyone with the link sees the same clips, lesson plans, times and notes, and can add, change or delete them. There are no logins yet, so only give the link to people you trust with that.

| Screen | What it does |
|---|---|
| **Today** | Lesson plans for today, what's coming up, homework and the recap of the last session. |
| **Rep Review** | Upload drill clips, step frame by frame, draw (pen / arrow / circle / angle), pin timed feedback, score the rep, measure pop time from video, and **record a coach review** (screen + drawings + voice) as a new clip. |
| **Times** | Pop and exchange times typed in from a stopwatch, plus the ones measured on video. |
| **Zone Game** | Log each pitch's location and call; framing points, rounds of 20, heat map, TrackMan CSV import. |
| **Blocking Map** | 3×3 dirt map, 10-ball gauntlet scoring, block rate by spot. |
| **Session Notes** | After a game, live AB or bullpen, the catcher or coach writes what they thought, what went well and what to work on. |
| **Catcher Page** | Pop time, exchange, block rate, edge strike rate, latest notes and clips. |
| **Strike/Ball Model** | Plan and progress toward a model that calls pitches from video. |

The original single-file mockup is in [`mockup/catcher-lab.html`](mockup/catcher-lab.html).

## Run it locally

Needs [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm start
```

Open http://localhost:8787. Data you add locally stays on your computer (in `.wrangler/`) and never touches the live site.

While changing code, run `npm run dev:api` and `npm run dev` in two terminals and open http://localhost:5173, which reloads as you edit.

**Recording a coach review** uses the microphone, which browsers only allow on `localhost` or `https://` sites.

## Stack

- **React + TypeScript + Vite**: the web app (`src/`)
- **Cloudflare Worker** (`worker/index.ts`): hosts the site and the shared-data API under `/api`
- **Durable Object with SQLite**: stores every record and the uploaded video and audio. Included in Cloudflare's free plan, up to 5 GB in total and 500 MB per file here.

Each browser checks for other people's changes every 6 seconds. If two people change the same thing at once, both edits are kept (see `src/data/sync.ts`).

## Deploy to Cloudflare

Pushing to `main` on GitHub builds and deploys the site (config in `wrangler.jsonc`). First-time setup:

1. Push this folder to a GitHub repository.
2. Cloudflare dashboard → Workers & Pages → Create → Import a repository.
3. Build command `npm run build`, deploy command `npx wrangler deploy`.

The storage is created by the first deploy. Deploying again keeps the data.

Single-page routes (`/zone`, `/review?clip=…`) fall back to `index.html` via `not_found_handling` in `wrangler.jsonc`.

## Project layout

```
src/
  domain/   scoring and rules: zone, blocking, timing, rubrics, types
  review/   video engine: playback, drawing layer, review recording
  data/     shared app state, syncing and uploads
  pages/    one file per screen
worker/     shared storage and file API
supabase/   earlier database design with logins and roles, not used yet
mockup/     original clickable mockup
```

## Roadmap

- [x] Starter app with all mockup screens, real coach review recording
- [x] Shared storage for clips, lessons, times, notes and reps; video upload
- [ ] Logins and roles (admin, coach, catcher, parent)
- [ ] Pilot with 5 Tool catchers
- [ ] TrackMan CSV ↔ clip matching for strike/ball model training data
