import {
  CONTRACT_VERSION,
  isDataAppResponse,
  type Album,
  type DataAppError,
  type DataAppRequestType,
  type DataAppResponse,
  type ImgurImage,
} from '@exercise/message-contract';

/**
 * Minimal internal plumbing for talking to the Data App iframe: request/response
 * correlation by id, a hard timeout so a missing reply always settles the promise,
 * and an origin check on every incoming message. This is NOT the production SDK
 * described in the README — see that section for what a publishable client would
 * additionally own (lifecycle, versioning, a public typed API).
 */

export const DATA_APP_SRC = import.meta.env.VITE_DATA_APP_URL;
const DATA_APP_ORIGIN = new URL(DATA_APP_SRC).origin;
const REQUEST_TIMEOUT_MS = 10_000;

interface PendingEntry {
  resolve: (data: unknown) => void;
  reject: (error: DataAppError) => void;
  timeoutHandle: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingEntry>();
let frameWindow: Window | null = null;
let resolveFrameReady: (() => void) | null = null;
const frameReady = new Promise<void>((resolve) => {
  resolveFrameReady = resolve;
});

window.addEventListener('message', (event: MessageEvent) => {
  if (event.origin !== DATA_APP_ORIGIN) return;
  if (!isDataAppResponse(event.data)) return;

  const response = event.data as DataAppResponse;
  const entry = pending.get(response.id);
  if (!entry) return; // reply to a request we no longer care about (already timed out)

  clearTimeout(entry.timeoutHandle);
  pending.delete(response.id);
  if (response.ok) {
    entry.resolve(response.data);
  } else {
    entry.reject(response.error);
  }
});

/** Called once by the hidden-iframe component when the Data App has finished loading. */
export function registerFrameWindow(win: Window): void {
  frameWindow = win;
  resolveFrameReady?.();
}

async function sendRequest<T>(type: DataAppRequestType, payload: unknown): Promise<T> {
  await frameReady;
  if (!frameWindow) {
    throw { code: 'UNKNOWN', message: 'Data App iframe is not available' } satisfies DataAppError;
  }

  const id = crypto.randomUUID();
  const request = { version: CONTRACT_VERSION, id, type, payload };

  return new Promise<T>((resolve, reject) => {
    const timeoutHandle = setTimeout(() => {
      pending.delete(id);
      reject({ code: 'TIMEOUT', message: 'Data App did not respond in time' } satisfies DataAppError);
    }, REQUEST_TIMEOUT_MS);

    pending.set(id, { resolve: resolve as (data: unknown) => void, reject, timeoutHandle });
    frameWindow!.postMessage(request, DATA_APP_ORIGIN);
  });
}

export function searchAlbums(query: string): Promise<Album[]> {
  return sendRequest<{ albums: Album[] }>('SEARCH_ALBUMS', { query }).then((d) => d.albums);
}

export function getAlbumImages(albumId: string): Promise<ImgurImage[]> {
  return sendRequest<{ images: ImgurImage[] }>('GET_ALBUM_IMAGES', { albumId }).then((d) => d.images);
}
