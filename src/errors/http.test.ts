import { describe, expect, it } from 'vitest';
import {
  friendlyDriveMessage,
  friendlyGeminiMessage,
  jsonError,
  mapErrorToResponse,
} from './http';
import { DriveError } from '../adapters/drive';
import { GeminiError } from '../adapters/gemini';

describe('jsonError', () => {
  it('returns a Response with the given status and JSON content-type', async () => {
    const res = jsonError(400, 'Nope');
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(await res.json()).toEqual({ error: 'Nope' });
  });

  it('preserves the message verbatim (no escaping or alteration)', async () => {
    const res = jsonError(429, 'Try again in a moment.');
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Try again in a moment.');
  });
});

describe('friendlyDriveMessage', () => {
  it('returns a "looks like a Drive URL" message for 400', () => {
    expect(friendlyDriveMessage(new DriveError('cannot extract', 400))).toMatch(
      /does not look like a Google Drive share URL/i,
    );
  });

  it('returns the 100 MB-limit message for 413', () => {
    expect(friendlyDriveMessage(new DriveError('huge', 413))).toMatch(/100 MB/);
  });

  it('detects "not be public" and returns the sharing-settings message', () => {
    const err = new DriveError(
      'Drive still returned HTML after confirm — file may not be public',
      502,
    );
    expect(friendlyDriveMessage(err)).toMatch(/Anyone with the link/);
  });

  it('detects "empty body" and returns the empty-response message', () => {
    expect(
      friendlyDriveMessage(new DriveError('Drive returned empty body', 502)),
    ).toMatch(/empty response/i);
  });

  it('falls back to a generic Drive-failure message for other 502s', () => {
    expect(
      friendlyDriveMessage(new DriveError('Drive returned 500 on initial', 502)),
    ).toMatch(/Could not download the file from Google Drive/);
  });
});

describe('friendlyGeminiMessage', () => {
  it('returns the timeout message for 504', () => {
    expect(friendlyGeminiMessage(new GeminiError('timeout', 504))).toMatch(
      /longer than expected/i,
    );
  });

  it('returns the rate-limit message for 429', () => {
    expect(friendlyGeminiMessage(new GeminiError('rate', 429))).toMatch(/rate-limited/i);
  });

  it('detects parse/schema failure keywords and returns a "could not read" message', () => {
    expect(
      friendlyGeminiMessage(new GeminiError('schema validation failed', 502)),
    ).toMatch(/could not read the analysis result/i);
    expect(
      friendlyGeminiMessage(new GeminiError('Gemini response was not valid JSON', 502)),
    ).toMatch(/could not read the analysis result/i);
  });

  it('detects safety/blocked keywords and returns a "service declined" message', () => {
    expect(
      friendlyGeminiMessage(new GeminiError('blocked by safety filter', 502)),
    ).toMatch(/declined to process/i);
  });

  it('falls back to a generic Gemini-failure message for other errors', () => {
    expect(
      friendlyGeminiMessage(new GeminiError('Gemini upload failed: 502', 502)),
    ).toMatch(/having issues right now/i);
  });
});

describe('mapErrorToResponse', () => {
  it('maps DriveError → response with the right status and a friendly message', async () => {
    const res = mapErrorToResponse(new DriveError('bad', 400));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain('bad'); // raw message must not leak
    expect(body.error).toMatch(/Google Drive/i);
  });

  it('maps GeminiError → response with the right status and a friendly message', async () => {
    const res = mapErrorToResponse(new GeminiError('upstream 500', 504));
    expect(res.status).toBe(504);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain('upstream 500'); // raw must not leak
    expect(body.error).toMatch(/longer than expected/i);
  });

  it('maps any other thrown value to a generic 500', async () => {
    const res = mapErrorToResponse(new Error('mystery'));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toContain('mystery');
    expect(body.error).toMatch(/Something went wrong/i);
  });

  it('maps a non-Error thrown value (string) to a generic 500', async () => {
    const res = mapErrorToResponse('weird value');
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/Something went wrong/i);
  });
});
