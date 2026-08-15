import {
  createErrorResponse,
  isDataAppRequest,
  type DataAppRequest,
  type DataAppResponse,
} from '@exercise/message-contract';
import { getAlbumImages, ImgurRequestError, searchAlbums } from './imgur';
import { withCache } from './cache';

export function isTrustedOrigin(origin: string, allowedOrigin: string): boolean {
  return origin === allowedOrigin;
}

/** Turns an untrusted `message` event payload into a typed response. Never throws. */
export async function handleRequest(payload: unknown): Promise<DataAppResponse | null> {
  if (!isDataAppRequest(payload)) {
    // Not a request we understand — could be a browser extension or unrelated postMessage traffic.
    // No `id` we can trust to correlate a reply to, so there is nothing safe to respond with.
    return null;
  }

  const request = payload as DataAppRequest;

  try {
    switch (request.type) {
      case 'SEARCH_ALBUMS': {
        const albums = await withCache(`SEARCH_ALBUMS:${request.payload.query}`, () =>
          searchAlbums(request.payload.query),
        );
        return { version: request.version, id: request.id, type: request.type, ok: true, data: { albums } };
      }
      case 'GET_ALBUM_IMAGES': {
        const images = await withCache(`GET_ALBUM_IMAGES:${request.payload.albumId}`, () =>
          getAlbumImages(request.payload.albumId),
        );
        return { version: request.version, id: request.id, type: request.type, ok: true, data: { images } };
      }
      default: {
        const _exhaustive: never = request;
        return createErrorResponse(request, 'INVALID_REQUEST', `Unknown request type: ${(_exhaustive as DataAppRequest).type}`);
      }
    }
  } catch (err) {
    if (err instanceof ImgurRequestError) {
      return createErrorResponse(request, err.kind, err.message);
    }
    return createErrorResponse(request, 'UNKNOWN', err instanceof Error ? err.message : 'Unknown error');
  }
}