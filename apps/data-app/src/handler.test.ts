import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CONTRACT_VERSION, type DataAppErrorCode, type DataAppRequest } from '@exercise/message-contract';

vi.mock('./imgur', () => ({
  searchAlbums: vi.fn(),
  getAlbumImages: vi.fn(),
  ImgurRequestError: class ImgurRequestError extends Error {
    constructor(
      message: string,
      public readonly kind: DataAppErrorCode,
    ) {
      super(message);
    }
  },
}));

const { searchAlbums, getAlbumImages, ImgurRequestError } = await import('./imgur');
const { handleRequest, isTrustedOrigin } = await import('./handler');

beforeEach(() => {
  vi.clearAllMocks();
});

const searchRequest: DataAppRequest = {
  version: CONTRACT_VERSION,
  id: 'req-1',
  type: 'SEARCH_ALBUMS',
  payload: { query: 'cats' },
};

describe('isTrustedOrigin', () => {
  it('accepts only an exact origin match', () => {
    expect(isTrustedOrigin('http://localhost:5173', 'http://localhost:5173')).toBe(true);
    expect(isTrustedOrigin('http://evil.example', 'http://localhost:5173')).toBe(false);
  });
});

describe('handleRequest', () => {
  it('returns null for a payload that does not match the contract', async () => {
    await expect(handleRequest({ nonsense: true })).resolves.toBeNull();
  });

  it('rejects malformed request payload fields before calling Imgur', async () => {
    await expect(
      handleRequest({
        version: CONTRACT_VERSION,
        id: 'req-bad-query',
        type: 'SEARCH_ALBUMS',
        payload: { query: 42 },
      }),
    ).resolves.toBeNull();

    await expect(
      handleRequest({
        version: CONTRACT_VERSION,
        id: 'req-bad-album',
        type: 'GET_ALBUM_IMAGES',
        payload: { albumId: '../secret' },
      }),
    ).resolves.toBeNull();

    expect(searchAlbums).not.toHaveBeenCalled();
    expect(getAlbumImages).not.toHaveBeenCalled();
  });

  it('rejects empty or oversized request fields', async () => {
    await expect(
      handleRequest({
        version: CONTRACT_VERSION,
        id: 'req-empty-query',
        type: 'SEARCH_ALBUMS',
        payload: { query: '   ' },
      }),
    ).resolves.toBeNull();

    await expect(
      handleRequest({
        version: CONTRACT_VERSION,
        id: 'req-large-query',
        type: 'SEARCH_ALBUMS',
        payload: { query: 'x'.repeat(201) },
      }),
    ).resolves.toBeNull();

    await expect(
      handleRequest({
        version: CONTRACT_VERSION,
        id: 'req-large-album',
        type: 'GET_ALBUM_IMAGES',
        payload: { albumId: 'a'.repeat(33) },
      }),
    ).resolves.toBeNull();

    expect(searchAlbums).not.toHaveBeenCalled();
    expect(getAlbumImages).not.toHaveBeenCalled();
  });

  it('returns a typed success response for SEARCH_ALBUMS', async () => {
    vi.mocked(searchAlbums).mockResolvedValue([
      { id: 'a1', title: 'Cats', description: null, coverUrl: null, imageCount: 3 },
    ]);

    const response = await handleRequest(searchRequest);

    expect(response).toEqual({
      version: CONTRACT_VERSION,
      id: 'req-1',
      type: 'SEARCH_ALBUMS',
      ok: true,
      data: { albums: [{ id: 'a1', title: 'Cats', description: null, coverUrl: null, imageCount: 3 }] },
    });
  });

  it('returns a typed error response when the Imgur call fails', async () => {
    vi.mocked(searchAlbums).mockRejectedValue(new ImgurRequestError('boom', 'IMGUR_ERROR'));

    // Different query than the success test above — the cache/dedup layer is keyed by
    // query, so reusing "cats" here would return the cached success result, not this mock.
    const response = await handleRequest({ ...searchRequest, id: 'req-1b', payload: { query: 'dogs' } });

    expect(response).toMatchObject({
      ok: false,
      id: 'req-1b',
      error: { code: 'IMGUR_ERROR', message: 'boom' },
    });
  });

  it('returns a typed error response when the Imgur call times out', async () => {
    vi.mocked(getAlbumImages).mockRejectedValue(new ImgurRequestError('timed out', 'TIMEOUT'));

    const response = await handleRequest({
      version: CONTRACT_VERSION,
      id: 'req-2',
      type: 'GET_ALBUM_IMAGES',
      payload: { albumId: 'a1' },
    });

    expect(response).toMatchObject({ ok: false, error: { code: 'TIMEOUT' } });
  });

  it('returns a typed error response when Imgur throws an INVALID_REQUEST-kind error', async () => {
    const error = Object.assign(new ImgurRequestError('bad request', 'NETWORK_ERROR'), { kind: 'INVALID_REQUEST' });
    vi.mocked(searchAlbums).mockRejectedValue(error);
    const response = await handleRequest({ ...searchRequest, id: 'req-invalid', payload: { query: 'invalid-case' } });

    expect(response).toMatchObject({ ok: false, error: { code: 'INVALID_REQUEST' } });
  });

  it('returns an UNKNOWN error response when a non-ImgurRequestError is thrown', async () => {
    vi.mocked(searchAlbums).mockRejectedValue(new Error('boom'));
    const response = await handleRequest({ ...searchRequest, id: 'req-unknown', payload: { query: 'unknown-case' } });

    expect(response).toMatchObject({ ok: false, error: { code: 'UNKNOWN', message: 'boom' } });
  });
});
