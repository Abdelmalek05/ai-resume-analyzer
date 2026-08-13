import {type ClassValue, clsx} from "clsx";
import {twMerge} from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

  // Determine the appropriate unit by calculating the log
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  // Format with 2 decimal places and round
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export const generateUUID = () => crypto.randomUUID();

/**
 * Puter rejects with plain objects, not Error instances — e.g.
 * `{ error: 'AI provider unavailable', message: '...', code: 'upstream_provider_unavailable' }`.
 * An `err instanceof Error` check falls through on those and hides the real cause,
 * so pull the message out of either shape and keep the code when there is one.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim()) return err;

  if (err && typeof err === 'object') {
    const e = err as { message?: unknown; error?: unknown; code?: unknown };
    const text =
      typeof e.message === 'string' && e.message ? e.message :
      typeof e.error === 'string' && e.error ? e.error :
      null;
    const code = typeof e.code === 'string' && e.code ? e.code : null;

    if (text && code) return `${text} (${code})`;
    if (text) return text;
    if (code) return code;
  }

  return fallback;
}