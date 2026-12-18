import { HttpErrorResponse } from '@angular/common/http';

/**
 * Pulls a human-readable message out of a NestJS error body
 * (`{statusCode, message, error}`; `message` may be a string or a string[]
 * from class-validator/zod aggregates). Falls back to status-based text.
 */
export function describeHttpError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { message?: string | string[] } | null;
    if (body?.message) {
      return Array.isArray(body.message) ? body.message.join('; ') : body.message;
    }
    if (typeof error.error === 'string' && error.error) {
      return error.error;
    }
    switch (error.status) {
      case 400:
        return 'Invalid request (400).';
      case 401:
        return 'Authentication required (401).';
      case 403:
        return 'You do not have permission for this action (403).';
      case 404:
        return 'Not found (404).';
      case 409:
        return 'Already exists (409).';
      case 0:
        return 'The API server is unreachable — is `server/` running?';
      default:
        return `Request failed with status ${error.status}.`;
    }
  }
  return error instanceof Error ? error.message : String(error);
}
