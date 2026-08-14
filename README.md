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
