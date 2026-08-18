import { beforeEach, describe, expect, it, vi } from 'vitest';
import { searchAlbums, getAlbumImages, ImgurRequestError } from './imgur';

vi.stubGlobal(
  'fetch',
  vi.fn(),
);

const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('searchAlbums', () => {
  it('resolves with albums on a well-formed gallery search response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: [
          {
            id: 'album1',
            title: 'Cats',
            description: 'A cat album',
            cover: 'abc123',
            images_count: 5,
          },
        ],
      }),
    });

    const result = await searchAlbums('cats');
    expect(result).toEqual([
      {
        id: 'album1',
        title: 'Cats',
        description: 'A cat album',
        coverUrl: 'https://i.imgur.com/abc123m.jpg',
        imageCount: 5,
      },
    ]);
  });

  it('throws IMGUR_ERROR when Imgur data is not an array', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: { error: 'not an array' },
      }),
    });

    await expect(searchAlbums('not-array-test')).rejects.toMatchObject({
      kind: 'IMGUR_ERROR',
      message: 'Imgur returned an unexpected response shape',
    });
  });

  it('throws IMGUR_ERROR when Imgur data is null', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: null,
      }),
    });

    await expect(searchAlbums('null-test')).rejects.toMatchObject({
      kind: 'IMGUR_ERROR',
    });
  });
});

describe('getAlbumImages', () => {
  it('resolves with images on a well-formed album-images response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: [
          {
            id: 'img1',
            title: 'Cat picture',
            description: null,
            width: 800,
            height: 600,
            type: 'image/jpeg',
            link: 'https://i.imgur.com/xyz.jpg',
          },
        ],
      }),
    });

    const result = await getAlbumImages('album1');
    expect(result).toEqual([
      {
        id: 'img1',
        title: 'Cat picture',
        description: null,
        width: 800,
        height: 600,
        type: 'image/jpeg',
        url: 'https://i.imgur.com/xyz.jpg',
      },
    ]);
  });

  it('throws IMGUR_ERROR when Imgur data is not an array', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        data: {},
      }),
    });

    await expect(getAlbumImages('album1')).rejects.toMatchObject({
      kind: 'IMGUR_ERROR',
      message: 'Imgur returned an unexpected response shape',
    });
  });
});
