# Every Design Choice Explained (Plain English Version)

This is a guide to why I built this project the way I did. Think of it as the "why?" behind every major decision — written without assuming you know what a "TypeScript discriminated union" is.

## The Whole Picture

**Two apps that talk to each other across a boundary.** One app (Data App) knows how to talk to Imgur. The other app (Host App) knows how to draw pictures on the screen. They're separate — live in different folders, run on different ports — but they send messages back and forth (`postMessage`). The interesting part isn't the album browsing. It's that boundary and how I keep it secure.

---

## Where I Put Everything (Repository Structure)

### Why three separate folders (`apps/`, `packages/`), not one big folder?

**Because they're different things.**

- `apps/host-app` — the React app you see in your browser. It has a search box, album list, image gallery.
- `apps/data-app` — invisible. No pictures, no buttons. Just listens for messages and talks to Imgur.
- `packages/message-contract` — the "agreement" betIen the two apps. "Here's what a request looks like, here's what a response looks like." Both apps import this so they always agree.

**Why not use Turborepo or Nx?** Those tools manage big projects with dozens of packages and complex build chains. I have three packages and simple scripts. Overkill is sloIr.

---

## How I Write the Code

### Why TypeScript everywhere, not plain JavaScript?

**JavaScript trusts you. TypeScript doesn't.**

In JavaScript, you can write anything:

```js
// This works fine... until it doesn't
function sendMessage(request) {
  return { response: request.data } // Did caller send .data? Who knows?
}
```

In TypeScript, you define what "sendMessage" expects:

```ts
function sendMessage(request: SearchRequest): SearchResponse {
  // If caller doesn't send a SearchRequest, the build fails
}
```

**Why does this matter here?** The Host App and Data App talk across an invisible boundary. If they disagree on what a message looks like, the app breaks at runtime and users see a blank page. TypeScript catches the disagreement at build time, before anyone runs the code.

### Why Vite, not Create React App / Ibpack?

**Speed.** Vite starts the dev server in milliseconds. Edit a file, see the change in your browser in under a second. Create React App takes 10+ seconds to start. On a 2-hour coding session, that's 10 minutes wasted waiting.

### Why Vitest, not Jest?

**They run on the same pipeline.** Jest needs its own build setup. Vitest uses Vite's setup (the one already running dev servers). One setup, less maintenance.

---

## The Message Contract (the "form" betIen the two apps)

### Why version the contract from day one?

**Future-proofing.** Imagine the Data App gets a new superpoIr — fetch high-res images instead of low-res. The Host App needs a new message type. But what if some Host Apps in the wild are old and don't understand the new message?

Every message carries `version: 1`. When I add `version: 2` messages later, old apps can still work (they ignore new messages, the new app handles old format). This is versioning working correctly.

### Why typed errors, not raw JavaScript errors?

**Errors don't travel Ill across the message boundary.**

A JavaScript `Error` has a stack trace (where did it crash?), a name, a message. But `postMessage` doesn't move the whole object reliably — the stack trace gets lost, the name gets lost. You get a shell of an error.

Our solution: errors are just plain objects with a `code` and `message`:

```ts
{ code: 'IMGUR_ERROR', message: 'Imgur is down' }
```

Plain objects move reliably. The Host App can check `if (error.code === 'TIMEOUT')` and know exactly what happened.

### Why runtime checks (guards) on top of TypeScript?

**TypeScript is a liar at runtime.**

TypeScript exists only while you're writing code. Once it's built into JavaScript, TypeScript types vanish. The Data App gets a message from the network — it's just JSON, and JavaScript doesn't know if it's valid.

So I write guards — little functions that check: "Is this really a request? Does it have all the fields I expect?" This catches broken or malicious messages at the only place that matters: when they arrive.

---

## The Data App (the invisible part)

### Why no UI framework (React, Vue, etc.) for the Data App?

**There's nothing to draw.** The Data App has no buttons, no forms, no images. It's just an event listener that wakes up, handles a request, and goes back to sleep.

Adding React would be like hiring a chef to sit at a table all day. A chef's job is to cook. React's job is to draw things on screen. Neither fits here.

### Why store the Imgur Client ID only here, nowhere else?

**Clear security boundary.** If you search the repo for the Client ID string, it appears in exactly one file. No copies. No "oops, I hardcoded it somewhere else by accident."

**Will it leak?** Yes. It's in the browser, so anyone can find it. But that's OK for this exercise (Imgur's ID is throwaway). What matters: the Host App never sees it, never talks to Imgur. If Imgur leaked, the attack surface is only the Data App, not the Host App.

### Why both a server timeout (Data App) and a client timeout (Host App)?

**Two safety nets.**

- Data App times out at 8 seconds: "Imgur took too long, I'm giving up."
- Host App times out at 10 seconds: "I sent a message 10 seconds ago, I'm giving up."

Why both? If only the Host App times out, the Data App keeps trying to call Imgur forever (it never hears back from the Host App). If only the Data App times out, but the Data App crashes before replying, the Host App waits forever for a message that never comes.

Two timeouts = one wins, one is insurance.

### Why caching and deduplication?

**Imgur is rate-limited.** If 100 users search for "cats" at the same time, I should call Imgur once and give all 100 users the result, not hit Imgur 100 times.

Also: if I search for "cats", then before results come back I search for "dogs", I don't want the "cats" results to cache forever. But I also don't want to throw away cache the moment an error happens — one failed call shouldn't mean "try again" forever.

Our rule: cache success, throw away failures. That way a transient network hiccup doesn't permanently block "cats" searches.

---

## The Host App (the visible part)

### Why TanStack Query?

**Request state is complicated.** When I search, I need to know:

- Is it loading? (show spinner)
- Did it error? (show error message)
- Do I have data? (show results)

Without TanStack Query, you write three `useState` calls and keep them in sync manually. That's where bugs hide.

TanStack Query gives you `isLoading`, `error`, and `data` in one place, automatically in sync. It also handles refetching, caching, and deduplication for free.

### Why TanStack Router with just one route?

**The spec asked for it.** This app doesn't need routing (there's one screen), but TanStack Router was preferred, so I use it. I documented that it's not solving a problem yet, but the structure is there if I need it.

### Why search on form submit, not on every keystroke?

**Simplicity.** "Type a query, press Enter, see results" is the clearest flow. Live-search-as-you-type needs debouncing and request cancellation and is more work for the same feature.

---

## The SDK (what a production version would own)

### Why build an SDK if it's "optional"?

**To show what a production version looks like, without confusion.**

`dataAppClient.ts` (the minimal internal plumbing) and the SDK (what a real product would ship) are different things. Mixing them up is confusing. So I built the SDK separately to show: "Here's the design, here's how it'd work, here's why it's different from the internal version."

It also gives you a working reference — not just a README description.

### Why wrap errors as `DataAppClientError`, not just use plain objects?

**Promises and error boundaries expect real errors.**

When you `catch` a promise rejection in JavaScript, you expect an `Error` object. Error boundaries in React look for errors. If you throw a plain object, nothing handles it right.

So the SDK wraps the wire format (plain `{ code, message }`) into a real `Error` subclass. Calling code can then `try/catch` normally.

### Why create and mount the iframe inside the SDK?

**Encapsulation.** The Host App shouldn't care about iframes. It should care about: "I want to search albums." The SDK hides "I do that by creating an iframe."

Also: this way multiple independent clients can exist without global state colliding.

---

## One More Thing

Notice I haven't talked about algorithm choices or performance tricks. That's because those aren't the interesting part of this exercise. The interesting part is the boundary: how two completely separate apps talk to each other securely and reliably across an invisible line in the browser. Everything here exists to make that boundary clean, safe, and easy to reason about.
