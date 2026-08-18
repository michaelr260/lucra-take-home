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

## Security notes

**The Imgur Client ID is not a real secret in this exercise, and that's a deliberate tradeoff, not an oversight.** It lives as a plain constant in `apps/data-app/src/imgur.ts` and ships inside the Data App's client-side JS bundle — anyone can read it straight out of the built output, the same way they could extract a value baked in from an env var at build time. There is no genuine secret-hiding available to a browser-only app at this layer; moving the iframe boundary or renaming the constant wouldn't change that. What the Data App *does* achieve, and what the exercise is actually testing: the Host App never sees the Client ID and never calls Imgur directly, so the credential has exactly one origin that holds it, and the origin boundary is real and enforced.

In a production system, the Client ID (or a real API key/secret) would not ship to any browser at all. It would live server-side — in a secrets manager or a secured environment variable on a backend service — and the "Data App" role in this architecture would move from a client-side iframe to a backend endpoint that proxies the Imgur request, attaching the credential server-side and returning only the typed response. The `postMessage` origin-checking and typed-contract work in this repo would carry over largely unchanged to that design; only the transport between "Host App" and "credential holder" would change from `postMessage`/iframe to an HTTP call.
