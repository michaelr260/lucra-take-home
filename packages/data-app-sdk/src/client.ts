import {
  CONTRACT_VERSION,
  isDataAppResponse,
  type Album,
  type DataAppRequestType,
  type DataAppResponse,
  type ImgurImage,
} from '@exercise/message-contract';
import { DataAppClientError } from './errors';

export interface DataAppClientOptions {
  dataAppUrl: string;
  timeoutMs?: number;
  container?: HTMLElement;
}

interface PendingEntry {
  resolve: (data: unknown) => void;
  reject: (error: DataAppClientError) => void;
  timeoutHandle: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export class DataAppClient {
  private readonly origin: string;
  private readonly timeoutMs: number;
  private readonly iframe: HTMLIFrameElement;
  private readonly pending = new Map<string, PendingEntry>();
  private frameWindow: Window | null = null;
  private readonly ready: Promise<void>;
  private readonly handleMessage = (event: MessageEvent) => this.onMessage(event);
  private destroyed = false;

  constructor(options: DataAppClientOptions) {
    this.origin = new URL(options.dataAppUrl).origin;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    this.iframe = document.createElement('iframe');
    this.iframe.src = options.dataAppUrl;
    this.iframe.style.display = 'none';
    this.iframe.title = 'data-app';

    this.ready = new Promise((resolve) => {
      this.iframe.addEventListener(
        'load',
        () => {
          this.frameWindow = this.iframe.contentWindow;
          resolve();
        },
        { once: true },
      );
    });

    window.addEventListener('message', this.handleMessage);
    (options.container ?? document.body).appendChild(this.iframe);
  }

  async searchAlbums(query: string): Promise<Album[]> {
    const { albums } = await this.sendRequest<{ albums: Album[] }>('SEARCH_ALBUMS', { query });
    return albums;
  }

  async getAlbumImages(albumId: string): Promise<ImgurImage[]> {
    const { images } = await this.sendRequest<{ images: ImgurImage[] }>('GET_ALBUM_IMAGES', { albumId });
    return images;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('message', this.handleMessage);
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timeoutHandle);
      entry.reject(new DataAppClientError('Client destroyed before response arrived', 'UNKNOWN'));
    }
    this.pending.clear();
    this.iframe.remove();
  }

  private onMessage(event: MessageEvent): void {
    if (event.origin !== this.origin) return;
    if (!isDataAppResponse(event.data)) return;

    const response = event.data as DataAppResponse;
    const entry = this.pending.get(response.id);
    if (!entry) return;

    clearTimeout(entry.timeoutHandle);
    this.pending.delete(response.id);
    if (response.ok) {
      entry.resolve(response.data);
    } else {
      entry.reject(new DataAppClientError(response.error.message, response.error.code));
    }
  }

  private async sendRequest<T>(type: DataAppRequestType, payload: unknown): Promise<T> {
    if (this.destroyed) {
      throw new DataAppClientError('Client has been destroyed', 'UNKNOWN');
    }
    await this.ready;
    if (!this.frameWindow) {
      throw new DataAppClientError('Data App iframe is not available', 'UNKNOWN');
    }

    const id = crypto.randomUUID();
    const request = { version: CONTRACT_VERSION, id, type, payload };

    return new Promise<T>((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pending.delete(id);
        reject(new DataAppClientError('Data App did not respond in time', 'TIMEOUT'));
      }, this.timeoutMs);

      this.pending.set(id, { resolve: resolve as (data: unknown) => void, reject, timeoutHandle });
      this.frameWindow!.postMessage(request, this.origin);
    });
  }
}

export function createDataAppClient(options: DataAppClientOptions): DataAppClient {
  return new DataAppClient(options);
}
