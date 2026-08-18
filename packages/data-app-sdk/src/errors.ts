import type { DataAppErrorCode } from '@exercise/message-contract';

export class DataAppClientError extends Error {
  constructor(
    message: string,
    public readonly code: DataAppErrorCode,
  ) {
    super(message);
    this.name = 'DataAppClientError';
  }
}
