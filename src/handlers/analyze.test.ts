import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleAnalyze } from './analyze';
import type { Env } from '../env';

/**
 * Integration tests for `handleAnalyze`. The handler is the orchestrator that
 * glues input validation, the Drive adapter, the Gemini adapter, and the error
 * translation layer. These tests mock `globalThis.fetch` to route by URL so
 * the real pipeline runs end-to-end while the network surface is faked.
 */

const apiKey = 'test-key-AIza-fake';

const env: Env = {
  // why: the handler only reads env.GEMINI_API_KEY. ASSETS isn't touched in
  //      the analyze path, so a stub Fetcher is enough to satisfy the type.
  ASSETS: { fetch: () => Promise.resolve(new Response()) } as unknown as Fetcher,
  GEMINI_API_KEY: apiKey,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeRequest(body: unknown): Request {
  return new Request('https://worker.example.com/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** Construct a tiny PNG-magic-byte ArrayBuffer + Content-Disposition headers. */
function pngDriveResponse(): Response {
  const png = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  return new Response(png, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="fixture.png"',
    },
  });
}

describe('handleAnalyze', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns 400 with a clean message when body is not valid JSON', async () => {
    const res = await handleAnalyze(makeRequest('not json'), env);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/JSON body/i);
    // why: handler must short-circuit before any network call.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 400 with a static message when Zod validation fails (missing url)', async () => {
    const res = await handleAnalyze(makeRequest({}), env);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/valid Google Drive share URL/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns 400 when URL is not on a Drive hostname', async () => {
    const res = await handleAnalyze(makeRequest({ url: 'https://example.com/foo' }), env);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/valid Google Drive share URL/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('happy path — returns 200 with { person, transcript } when Drive + Gemini succeed', async () => {
    // why: fetch is called multiple times across Drive download + Gemini upload
    //      + generateContent. Route by URL substring to keep the test readable.
    fetchSpy.mockImplementation(async (input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes('drive.usercontent.google.com')) return pngDriveResponse();
      if (url.includes('/upload/v1beta/files')) {
        return jsonResponse({
          file: {
            name: 'files/abc',
            uri: 'https://files/abc',
            mimeType: 'image/png',
            state: 'ACTIVE',
          },
        });
      }
      if (url.includes(':generateContent')) {
        return jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      person: {
                        gender: 'female',
                        age_range: '25-35',
                        ethnicity: 'caucasian',
                        hair_color: 'blonde',
                        body_type: 'athletic',
                        expression: 'smiling',
                        setting: 'beach',
                      },
                      transcript: null,
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const res = await handleAnalyze(
      makeRequest({ url: 'https://drive.google.com/file/d/abc/view' }),
      env,
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { person: unknown; transcript: unknown };
    expect(body.person).toMatchObject({ gender: 'female', setting: 'beach' });
    expect(body.transcript).toBeNull();
  });

  it('maps a DriveError to the friendly response (502 → user-safe message)', async () => {
    // why: Drive returns 500 — DriveError(502) thrown by adapter → mapped by errors/http.
    fetchSpy.mockResolvedValueOnce(
      new Response('Internal Server Error', { status: 500 }),
    );

    const res = await handleAnalyze(
      makeRequest({ url: 'https://drive.google.com/file/d/abc/view' }),
      env,
    );

    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string };
    // raw upstream message must NOT leak — friendly translation only
    expect(body.error).not.toMatch(/500/);
    expect(body.error).not.toMatch(/Internal Server Error/i);
    expect(body.error).toMatch(/Google Drive/);
  });

  it('maps a GeminiError to the friendly response (504 polling timeout)', async () => {
    vi.useFakeTimers();

    const processing = {
      name: 'files/vid',
      uri: 'https://files/vid',
      mimeType: 'video/mp4',
      state: 'PROCESSING',
    };

    fetchSpy.mockImplementation(async (input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes('drive.usercontent.google.com')) return pngDriveResponse();
      if (url.includes('/upload/v1beta/files')) {
        return jsonResponse({ file: processing });
      }
      // every poll returns PROCESSING — never ACTIVE
      return jsonResponse(processing);
    });

    // why: handleAnalyze catches the GeminiError and returns a Response, so
    //      this promise resolves (does not reject). No rejection-handler-first
    //      dance needed here — but we still need to drive the fake timers.
    const promise = handleAnalyze(
      makeRequest({ url: 'https://drive.google.com/file/d/abc/view' }),
      env,
    );
    await vi.runAllTimersAsync();
    const res = await promise;

    expect(res.status).toBe(504);
    const body = (await res.json()) as { error: string };
    expect(body.error).not.toMatch(/timed out/i); // raw must not leak
    expect(body.error).toMatch(/longer than expected/i);

    vi.useRealTimers();
  });
});
