# Imgur Album Search — postMessage Take-Home

Two web apps that talk across a real cross-origin iframe boundary using a typed `postMessage` contract.

- **Data App** (`apps/data-app`, port `5174`) — no UI. Owns the Imgur Client ID and every `fetch` call. Listens for requests from its parent window and answers every one, success or failure.
- **Host App** (`apps/host-app`, port `5173`) — React UI. Embeds the Data App in a hidden iframe, drives it with typed requests, renders what comes back. Never calls Imgur directly, never holds the Client ID.

The interesting part is that boundary and the contract crossing it, not the album browsing UI.

## Running it

```bash
npm install
npm run dev
```

This starts both apps concurrently: Data App on `http://localhost:5174`, Host App on `http://localhost:5173`. Open the Host App in a browser — the Data App's iframe loads automatically and is invisible.

## Architecture

```
Host App (React, :5173)                    Data App (no UI, :5174)
┌─────────────────────────┐                ┌──────────────────────┐
│ SearchForm               │                │ window.addEventListener│
│ AlbumList                │  postMessage   │  ('message', ...)      │
│ ImageGallery              │ ─────────────▶│                        │
│                           │                │  origin check          │
│ dataAppClient.ts          │◀───────────── │  → imgur.ts (fetch)     │
└─────────────────────────┘                └──────────────────────┘
            │                                            │
            └── both import ──────┬─────────────────────┘
                                   ▼
                    packages/message-contract
                 (shared Request/Response types)
```

Every request the Host App sends gets exactly one response — success or a typed error.

## Choices made

- **npm workspaces, no Turborepo/Nx.** Three packages (`message-contract`, `data-app`, `host-app`) don't need a task-graph orchestrator. Workspaces alone give real `import`s between them.
- **TypeScript everywhere.** The spec asks for a "typed message contract" — TypeScript makes that a compile-time guarantee, not a naming convention.
- **Vite** for both apps — fast dev servers on fixed ports, minimal config, no bundler decisions to defend.
- **TanStack Query** in the Host App — `useQuery`'s own `isLoading`/`error`/`data` states are the loading/error states the spec asks for; no hand-rolled request state machine.
- **TanStack Router** — used per the spec's preference.

See [`DECISIONS_EXPLAINED.md`](DECISIONS_EXPLAINED.md) for a detailed walk-through of every choice in plain English.

## Security notes

**The Imgur Client ID is not a real secret in this exercise, and that's a deliberate tradeoff, not an oversight.** It lives as a plain constant in `apps/data-app/src/imgur.ts` and ships inside the Data App's client-side JS bundle — anyone can read it straight out of the built output, the same way they could extract a value baked in from an env var at build time. There is no genuine secret-hiding available to a browser-only app at this layer; moving the iframe boundary or renaming the constant wouldn't change that. What the Data App *does* achieve, and what the exercise is actually testing: the Host App never sees the Client ID and never calls Imgur directly, so the credential has exactly one origin that holds it, and the origin boundary is real and enforced.

In a production system, the Client ID (or a real API key/secret) would not ship to any browser at all. It would live server-side — in a secrets manager or a secured environment variable on a backend service — and the "Data App" role in this architecture would move from a client-side iframe to a backend endpoint that proxies the Imgur request, attaching the credential server-side and returning only the typed response. The `postMessage` origin-checking and typed-contract work in this repo would carry over largely unchanged to that design; only the transport between "Host App" and "credential holder" would change from `postMessage`/iframe to an HTTP call.

## The SDK layer (what a production client would own)

`dataAppClient.ts` inside the Host App is intentionally *not* a publishable SDK — it's the minimal internal plumbing this exercise needs: one global `postMessage` listener, one `Map` of pending requests keyed by id, one hardcoded origin. A real product wouldn't ask host developers to hand-roll that. It would ship a client SDK — install it, call typed methods, get promises back — the way most partner-embed products do.

**A thin, runnable version of that SDK lives in `packages/data-app-sdk`.** What it does differently from `dataAppClient.ts`, and why:

**Public API.** A `createDataAppClient({ dataAppUrl })` factory returns a `DataAppClient` instance with typed, promise-returning methods — `searchAlbums(query)`, `getAlbumImages(albumId)` — plus `destroy()`. No `postMessage`, no listener, no request-id bookkeeping is ever visible to the caller. Framework-agnostic (no React import), so the same client works in the Host App, in a vanilla-JS partner site, or in a test harness.

**Owns the iframe lifecycle.** Unlike `dataAppClient.ts`, which depends on a separate React component (`DataAppFrame.tsx`) to create the iframe and call `registerFrameWindow()`, the SDK creates and mounts its own hidden `<iframe>` in its constructor and tears it down in `destroy()`. A host developer never touches the DOM directly, and — unlike the current module-level singleton — nothing stops a host page from creating more than one client without global state colliding.

**Origin checks stay internal.** The SDK computes the Data App's origin once from `dataAppUrl` and checks every incoming `message` against it before doing anything else — the same check `dataAppClient.ts` does today, just never exposed as something the caller could get wrong or skip.

**Versioning and backwards compatibility.** Every request/response already carries a `version: CONTRACT_VERSION` field (`packages/message-contract`), checked with strict equality today. As the Data App gains new request types over time, those are purely *additive* to the `RequestPayloadMap`/`ResponseDataMap` discriminated unions and need no version bump at all — an older SDK simply never sends the new request type. A version bump is only needed for a *breaking* change to an existing request/response shape; at that point a production SDK should treat a version mismatch as a distinct, typed error (e.g. `UNSUPPORTED_VERSION`) instead of the current behavior, where a mismatched envelope just fails the runtime guard silently with no explanation. This thin sketch doesn't implement that negotiation — it's flagged here as the next piece a real SDK would need, kept out of the sketch so it stays focused on the lifecycle/API/error surface the spec asks about.

**Errors surface as real `Error`s.** `dataAppClient.ts` rejects with a plain `{ code, message }` object literal (`satisfies DataAppError`) — it round-trips fine across `postMessage`, but it's a poor fit for the *host developer's* side of the boundary: not `instanceof Error`, no stack trace, doesn't compose with the `try`/`catch`/error-boundary conventions host developers already use for every other async call. The SDK wraps every failure — including timeouts and destroyed-client calls — in a `DataAppClientError extends Error`, carrying a typed `.code: DataAppErrorCode` over from the wire contract. `catch (err) { if (err instanceof DataAppClientError) ... }` is the intended failure-handling shape.

**Not wired into the Host App.** The Host App keeps using `dataAppClient.ts` directly rather than switching to `@exercise/data-app-sdk`. Both do the same job for the one screen this exercise has; swapping would mean adopting an abstraction with exactly one caller in this repo — the same reasoning `DECISIONS.md` uses elsewhere for not building things a single call site doesn't need. The SDK package stands on its own, with its own test suite, as the "thin version… welcome but not expected" the spec calls out.
