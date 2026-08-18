import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTRACT_VERSION } from '@exercise/message-contract';
import { getAlbumImages, registerFrameWindow, searchAlbums } from './dataAppClient';

function fakeFrameWindow() {
  return { postMessage: vi.fn() } as unknown as Window;
}

beforeEach(() => {
  vi.useRealTimers();
});

describe('dataAppClient', () => {
  it('resolves when a matching response arrives on the Data App origin', async () => {
    const frame = fakeFrameWindow();
    registerFrameWindow(frame);

    const resultPromise = searchAlbums('cats');

    // Let the microtask queue flush so sendRequest has posted the message.
    await vi.waitFor(() => expect(frame.postMessage).toHaveBeenCalled());
    const [sentRequest] = (frame.postMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [{ id: string }];

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://localhost:5174',
        data: {
          version: CONTRACT_VERSION,
          id: sentRequest.id,
          type: 'SEARCH_ALBUMS',
          ok: true,
          data: { albums: [{ id: 'a1', title: 'Cats', description: null, coverUrl: null, imageCount: 1 }] },
        },
      }),
    );

    await expect(resultPromise).resolves.toEqual([
      { id: 'a1', title: 'Cats', description: null, coverUrl: null, imageCount: 1 },
    ]);
  });

  it('ignores a response from an untrusted origin', async () => {
    const frame = fakeFrameWindow();
    registerFrameWindow(frame);

    const resultPromise = getAlbumImages('a1');
    await vi.waitFor(() => expect(frame.postMessage).toHaveBeenCalled());
    const [sentRequest] = (frame.postMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [{ id: string }];

    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://evil.example',
        data: { version: CONTRACT_VERSION, id: sentRequest.id, type: 'GET_ALBUM_IMAGES', ok: true, data: { images: [] } },
      }),
    );

    // The untrusted message must not resolve the promise; confirm via a real reply next.
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://localhost:5174',
        data: { version: CONTRACT_VERSION, id: sentRequest.id, type: 'GET_ALBUM_IMAGES', ok: true, data: { images: [] } },
      }),
    );

    await expect(resultPromise).resolves.toEqual([]);
  });

  it('rejects with a TIMEOUT error when no response ever arrives', async () => {
    vi.useFakeTimers();
    const frame = fakeFrameWindow();
    registerFrameWindow(frame);

    const resultPromise = searchAlbums('never-answered');
    const assertion = expect(resultPromise).rejects.toMatchObject({ code: 'TIMEOUT' });

    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    vi.useRealTimers();
  });

  it('ignores a response with missing or malformed data field', async () => {
    const frame = fakeFrameWindow();
    registerFrameWindow(frame);

    const resultPromise = getAlbumImages('a1');
    await vi.waitFor(() => expect(frame.postMessage).toHaveBeenCalled());
    const [sentRequest] = (frame.postMessage as ReturnType<typeof vi.fn>).mock.calls[0] as [{ id: string }];

    // Send a malformed response: missing `images` array
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://localhost:5174',
        data: {
          version: CONTRACT_VERSION,
          id: sentRequest.id,
          type: 'GET_ALBUM_IMAGES',
          ok: true,
          data: { /* missing images field */ },
        },
      }),
    );

    // The malformed message must not resolve the promise; confirm via a real reply next.
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://localhost:5174',
        data: { version: CONTRACT_VERSION, id: sentRequest.id, type: 'GET_ALBUM_IMAGES', ok: true, data: { images: [] } },
      }),
    );

    await expect(resultPromise).resolves.toEqual([]);
  });
});
