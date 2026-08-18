/**
 * Shared postMessage contract between the Host App and the Data App.
 * Both sides import this package directly — neither side guesses at the other's shape.
 */

export const CONTRACT_VERSION = 1 as const;

export interface Album {
  id: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  imageCount: number;
}

export interface ImgurImage {
  id: string;
  url: string;
  title: string | null;
  description: string | null;
  width: number;
  height: number;
  type: string;
}

/** Request payload shape per request type. Add a new key here to add a capability. */
interface RequestPayloadMap {
  SEARCH_ALBUMS: { query: string };
  GET_ALBUM_IMAGES: { albumId: string };
}

/** Successful response data shape per request type. */
interface ResponseDataMap {
  SEARCH_ALBUMS: { albums: Album[] };
  GET_ALBUM_IMAGES: { images: ImgurImage[] };
}

export type DataAppRequestType = keyof RequestPayloadMap;

export type DataAppRequest<T extends DataAppRequestType = DataAppRequestType> = {
  [K in T]: {
    version: typeof CONTRACT_VERSION;
    id: string;
    type: K;
    payload: RequestPayloadMap[K];
  };
}[T];

export type DataAppSuccessResponse<T extends DataAppRequestType = DataAppRequestType> = {
  [K in T]: {
    version: typeof CONTRACT_VERSION;
    id: string;
    type: K;
    ok: true;
    data: ResponseDataMap[K];
  };
}[T];

export type DataAppErrorCode =
  | 'NETWORK_ERROR' // fetch to Imgur failed outright (offline, DNS, etc.)
  | 'IMGUR_ERROR' // Imgur responded with a non-success status or malformed body
  | 'TIMEOUT' // the Imgur call (Data App side) or the round trip (Host App side) took too long
  | 'INVALID_REQUEST' // payload didn't match the contract
  | 'UNKNOWN';

export interface DataAppError {
  code: DataAppErrorCode;
  message: string;
}

export interface DataAppErrorResponse {
  version: typeof CONTRACT_VERSION;
  id: string;
  type: DataAppRequestType;
  ok: false;
  error: DataAppError;
}

export type DataAppResponse<T extends DataAppRequestType = DataAppRequestType> =
  | DataAppSuccessResponse<T>
  | DataAppErrorResponse;

const REQUEST_TYPES: readonly DataAppRequestType[] = ['SEARCH_ALBUMS', 'GET_ALBUM_IMAGES'];
const MAX_REQUEST_ID_LENGTH = 128;
const MAX_SEARCH_QUERY_LENGTH = 200;
const MAX_ALBUM_ID_LENGTH = 32;
const IMGUR_ALBUM_ID_PATTERN = /^[A-Za-z0-9]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNonEmptyBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isRequestPayload(type: DataAppRequestType, payload: unknown): boolean {
  if (!isRecord(payload)) return false;

  switch (type) {
    case 'SEARCH_ALBUMS':
      return hasOnlyKeys(payload, ['query']) && isNonEmptyBoundedString(payload.query, MAX_SEARCH_QUERY_LENGTH);
    case 'GET_ALBUM_IMAGES':
      return (
        hasOnlyKeys(payload, ['albumId']) &&
        isNonEmptyBoundedString(payload.albumId, MAX_ALBUM_ID_LENGTH) &&
        IMGUR_ALBUM_ID_PATTERN.test(payload.albumId)
      );
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function isResponseData(type: DataAppRequestType, data: unknown): boolean {
  if (!isRecord(data)) return false;
  switch (type) {
    case 'SEARCH_ALBUMS':
      return Array.isArray((data as any).albums);
    case 'GET_ALBUM_IMAGES':
      return Array.isArray((data as any).images);
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function isDataAppErrorShape(value: unknown): value is { code: string; message: string } {
  return isRecord(value) && typeof (value as any).code === 'string' && typeof (value as any).message === 'string';
}

/** Runtime guard — the Data App must not trust that a `message` event payload matches the contract. */
export function isDataAppRequest(value: unknown): value is DataAppRequest {
  if (!isRecord(value)) return false;
  if (value.version !== CONTRACT_VERSION || !isNonEmptyBoundedString(value.id, MAX_REQUEST_ID_LENGTH)) return false;
  if (typeof value.type !== 'string' || !REQUEST_TYPES.includes(value.type as DataAppRequestType)) return false;

  return isRequestPayload(value.type as DataAppRequestType, value.payload);
}

/** Runtime guard — the Host App must not trust that a `message` event payload matches the contract. */
export function isDataAppResponse(value: unknown): value is DataAppResponse {
  if (!isRecord(value)) return false;
  const v = value as Record<string, unknown>;
  if (v.version !== CONTRACT_VERSION || typeof v.id !== 'string' || typeof v.ok !== 'boolean') {
    return false;
  }
  if (typeof v.type !== 'string' || !REQUEST_TYPES.includes(v.type as DataAppRequestType)) return false;

  return v.ok
    ? isResponseData(v.type as DataAppRequestType, v.data)
    : isDataAppErrorShape(v.error);
}

export function createErrorResponse(
  request: Pick<DataAppRequest, 'id' | 'type'>,
  code: DataAppErrorCode,
  message: string,
): DataAppErrorResponse {
  return {
    version: CONTRACT_VERSION,
    id: request.id,
    type: request.type,
    ok: false,
    error: { code, message },
  };
}
