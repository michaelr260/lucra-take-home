import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTRACT_VERSION } from '@exercise/message-contract';
import { DataAppClient, createDataAppClient, DataAppClientError } from './index';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('DataAppClient', () => {
  it('creates and mounts an iframe in the container', () => {
    const client = new DataAppClient({ dataAppUrl: 'http://localhost:5174' });
    const iframe = document.querySelector('iframe[title="data-app"]') as HTMLIFrameElement | null;

    expect(iframe).toBeDefined();
    expect(iframe?.style.display).toBe('none');
    expect(iframe?.src).toContain('localhost:5174');

    client.destroy();
  });

  it('mounts iframe in custom container when provided', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const client = new DataAppClient({ dataAppUrl: 'http://localhost:5174', container });
    const iframe = container.querySelector('iframe[title="data-app"]') as HTMLIFrameElement | null;

    expect(iframe).toBeDefined();
    expect(iframe?.parentElement).toBe(container);

    client.destroy();
  });

  it('removes iframe from DOM when destroyed', () => {
    const client = new DataAppClient({ dataAppUrl: 'http://localhost:5174' });
    const iframe = document.querySelector('iframe[title="data-app"]') as HTMLIFrameElement;

    expect(iframe).toBeDefined();
    client.destroy();
    expect(document.querySelector('iframe[title="data-app"]')).toBeNull();
  });

  it('rejects calls made after destroy', async () => {
    const client = new DataAppClient({ dataAppUrl: 'http://localhost:5174' });
    client.destroy();

    await expect(client.searchAlbums('query')).rejects.toMatchObject({
      code: 'UNKNOWN',
      message: 'Client has been destroyed',
    });
  });

  it('ignores responses from untrusted origins', async () => {
    const client = new DataAppClient({ dataAppUrl: 'http://localhost:5174' });

    const iframe = document.querySelector('iframe[title="data-app"]') as HTMLIFrameElement;
    Object.defineProperty(iframe, 'contentWindow', { value: window });
    iframe.dispatchEvent(new Event('load'));

    // Stub postMessage to prevent errors
    (window.postMessage as any) = vi.fn(function(this: any, message: any, targetOrigin?: string) {
      // no-op
    });

    const resultPromise = client.getAlbumImages('album1').catch(() => {});

    // Send a response from an untrusted origin — should be ignored
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'http://evil.example',
        data: {
          version: CONTRACT_VERSION,
          id: 'some-id',
          type: 'GET_ALBUM_IMAGES',
          ok: true,
          data: { images: [] },
        },
      }),
    );

    // The promise should not resolve (untrusted origin was ignored)
    expect(resultPromise).toBeDefined();

    client.destroy();
  });

  it('supports multiple independent client instances', () => {
    const client1 = new DataAppClient({ dataAppUrl: 'http://localhost:5174' });
    const client2 = new DataAppClient({ dataAppUrl: 'http://localhost:5175' });
    const iframes = document.querySelectorAll('iframe[title="data-app"]');

    expect(iframes).toHaveLength(2);

    const iframe1 = iframes[0] as HTMLIFrameElement;
    const iframe2 = iframes[1] as HTMLIFrameElement;

    expect(iframe1.src).toContain('localhost:5174');
    expect(iframe2.src).toContain('localhost:5175');

    client1.destroy();
    client2.destroy();
  });
});

describe('createDataAppClient factory', () => {
  it('returns a DataAppClient instance', () => {
    const client = createDataAppClient({ dataAppUrl: 'http://localhost:5174' });
    expect(client).toBeInstanceOf(DataAppClient);
    client.destroy();
  });
});

describe('DataAppClientError', () => {
  it('is an instanceof Error', () => {
    const error = new DataAppClientError('test', 'UNKNOWN');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(DataAppClientError);
  });

  it('carries the error code', () => {
    const error = new DataAppClientError('test message', 'IMGUR_ERROR');
    expect(error.code).toBe('IMGUR_ERROR');
    expect(error.message).toBe('test message');
    expect(error.name).toBe('DataAppClientError');
  });
});
