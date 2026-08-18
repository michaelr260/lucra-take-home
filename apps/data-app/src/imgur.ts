import type { Album, ImgurImage } from '@exercise/message-contract';

// Throwaway Client ID for this exercise. It lives here and nowhere else —
// the Host App never sees it, per the spec's credential-boundary requirement.
const IMGUR_CLIENT_ID = '2d086962f60c89e';
const IMGUR_BASE_URL = 'https://api.imgur.com/3';

// Imgur has occasionally hung on this exercise's endpoints; bound every call
// so a stalled fetch always turns into a rejected promise, never a silent hang.
const FETCH_TIMEOUT_MS = 8000;

export class ImgurRequestError extends Error {
  constructor(
    message: string,
    public readonly kind: 'NETWORK_ERROR' | 'IMGUR_ERROR' | 'TIMEOUT',
  ) {
    super(message);
    this.name = 'ImgurRequestError';
  }
}

async function imgurFetch(path: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${IMGUR_BASE_URL}${path}`, {
      headers: { Authorization: `Client-ID ${IMGUR_CLIENT_ID}` },
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ImgurRequestError('Imgur request timed out', 'TIMEOUT');
    }
    throw new ImgurRequestError('Failed to reach Imgur', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new ImgurRequestError(`Imgur responded with ${response.status}`, 'IMGUR_ERROR');
  }

  const body = (await response.json()) as { success: boolean; data: unknown; };
  if (!body.success) {
    throw new ImgurRequestError('Imgur reported an unsuccessful response', 'IMGUR_ERROR');
  }
  return body.data;
}

function assertImgurArray(data: unknown): unknown[] {
  if (!Array.isArray(data)) {
    throw new ImgurRequestError('Imgur returned an unexpected response shape', 'IMGUR_ERROR');
  }
  return data;
}

interface ImgurGalleryAlbumItem {
  id: string;
  title: string;
  description: string | null;
  cover: string | null;
  images_count: number;
}

export async function searchAlbums(query: string): Promise<Album[]> {
  const raw = await imgurFetch(
    `/gallery/search?q_all=${encodeURIComponent(query)}&q_type=album`,
  );
  const data = assertImgurArray(raw) as ImgurGalleryAlbumItem[];

  return data.map((item) => ({
    id: item.id,
    title: item.title || '(untitled album)',
    description: item.description,
    coverUrl: item.cover ? `https://i.imgur.com/${item.cover}m.jpg` : null,
    imageCount: item.images_count,
  }));
}

interface ImgurAlbumImageItem {
  id: string;
  title: string | null;
  description: string | null;
  width: number;
  height: number;
  type: string;
  link: string;
}

export async function getAlbumImages(albumId: string): Promise<ImgurImage[]> {
  const raw = await imgurFetch(`/album/${encodeURIComponent(albumId)}/images`);
  const data = assertImgurArray(raw) as ImgurAlbumImageItem[];

  return data.map((item) => ({
    id: item.id,
    url: item.link,
    title: item.title,
    description: item.description,
    width: item.width,
    height: item.height,
    type: item.type,
  }));
}
