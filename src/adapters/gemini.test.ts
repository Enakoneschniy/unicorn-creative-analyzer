import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeWithGemini,
  geminiResponseSchema,
  mapUpstreamStatus,
  GeminiError,
} from './gemini';
import { PERSON_FIELDS } from '../domain/person';
import type { DriveFile } from './drive';

describe('geminiResponseSchema', () => {
  it('declares OBJECT at the top level with person + transcript', () => {
    expect(geminiResponseSchema.type).toBe('OBJECT');
    expect(Object.keys(geminiResponseSchema.properties)).toEqual([
      'person',
      'transcript',
    ]);
    expect(geminiResponseSchema.required).toEqual(['person', 'transcript']);
  });

  it('makes person nullable and lists exactly the PERSON_FIELDS as properties', () => {
    const personProp = geminiResponseSchema.properties.person;
    expect(personProp.type).toBe('OBJECT');
    expect(personProp.nullable).toBe(true);
    expect(Object.keys(personProp.properties).sort()).toEqual([...PERSON_FIELDS].sort());
    expect([...personProp.required].sort()).toEqual([...PERSON_FIELDS].sort());
  });

  it('marks every person field as STRING + nullable', () => {
    for (const field of PERSON_FIELDS) {
      const prop = geminiResponseSchema.properties.person.properties[field];
      expect(prop).toBeDefined();
      expect(prop?.type).toBe('STRING');
      expect(prop?.nullable).toBe(true);
    }
  });

  it('makes transcript nullable STRING', () => {
    expect(geminiResponseSchema.properties.transcript.type).toBe('STRING');
    expect(geminiResponseSchema.properties.transcript.nullable).toBe(true);
  });
});

describe('mapUpstreamStatus', () => {
  it('passes 429 through (rate-limit signal)', () => {
    expect(mapUpstreamStatus(429)).toBe(429);
  });

  it('maps any other 4xx Gemini status to 502 (opaque upstream)', () => {
    expect(mapUpstreamStatus(400)).toBe(502);
    expect(mapUpstreamStatus(404)).toBe(502);
  });

  it('maps any 5xx Gemini status to 502', () => {
    expect(mapUpstreamStatus(500)).toBe(502);
    expect(mapUpstreamStatus(503)).toBe(502);
  });

  it('maps a successful 200 to 502 too (defensive — caller should not invoke on success)', () => {
    expect(mapUpstreamStatus(200)).toBe(502);
  });
});

describe('GeminiError', () => {
  it('defaults to status 502', () => {
    const err = new GeminiError('test');
    expect(err.status).toBe(502);
    expect(err.name).toBe('GeminiError');
  });

  it('accepts a custom status code (504 / 429 / 500)', () => {
    expect(new GeminiError('timeout', 504).status).toBe(504);
    expect(new GeminiError('rate limit', 429).status).toBe(429);
    expect(new GeminiError('config', 500).status).toBe(500);
  });

  it('is instanceof Error', () => {
    expect(new GeminiError('test')).toBeInstanceOf(Error);
  });
});

/* ─── Integration: analyzeWithGemini (fetch fully mocked) ─────────────────── */

const apiKey = 'test-key-AIza-fake';

const driveFile: DriveFile = {
  bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer,
  mimeType: 'image/png',
  sizeBytes: 4,
  fileName: 'fixture.png',
};

/** Helper to construct a JSON Response with the shape Gemini returns. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Build the JSON envelope generateContent puts the structured response inside. */
function generateContentEnvelope(personObj: unknown, transcript: string | null) {
  return {
    candidates: [
      {
        content: {
          parts: [{ text: JSON.stringify({ person: personObj, transcript }) }],
        },
      },
    ],
  };
}

describe('analyzeWithGemini', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    vi.useRealTimers();
  });

  it('throws GeminiError(500) when apiKey is empty', async () => {
    await expect(analyzeWithGemini(driveFile, '')).rejects.toMatchObject({
      name: 'GeminiError',
      status: 500,
      message: /not set/i,
    });
    // why: fast-fail guard must not perform any network call.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('happy path — image upload ACTIVE → generateContent returns valid JSON', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/abc',
            uri: 'https://files/abc',
            mimeType: 'image/png',
            state: 'ACTIVE',
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse(generateContentEnvelope(null, null)));

    const result = await analyzeWithGemini(driveFile, apiKey);
    expect(result).toEqual({ person: null, transcript: null });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('polls a PROCESSING upload until ACTIVE then succeeds', async () => {
    vi.useFakeTimers();

    fetchSpy
      // upload → PROCESSING
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/vid',
            uri: 'https://files/vid',
            mimeType: 'video/mp4',
            state: 'PROCESSING',
          },
        }),
      )
      // poll 1 → still PROCESSING
      .mockResolvedValueOnce(
        jsonResponse({
          name: 'files/vid',
          uri: 'https://files/vid',
          mimeType: 'video/mp4',
          state: 'PROCESSING',
        }),
      )
      // poll 2 → ACTIVE
      .mockResolvedValueOnce(
        jsonResponse({
          name: 'files/vid',
          uri: 'https://files/vid',
          mimeType: 'video/mp4',
          state: 'ACTIVE',
        }),
      )
      // generateContent
      .mockResolvedValueOnce(
        jsonResponse(generateContentEnvelope(null, 'transcript text here')),
      );

    const promise = analyzeWithGemini(driveFile, apiKey);
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toEqual({ person: null, transcript: 'transcript text here' });
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });

  it('throws GeminiError(504) when polling exhausts all attempts (always PROCESSING)', async () => {
    vi.useFakeTimers();

    // why: upload then 15 more polls all returning PROCESSING.
    const processing = {
      name: 'files/vid',
      uri: 'https://files/vid',
      mimeType: 'video/mp4',
      state: 'PROCESSING',
    };
    fetchSpy.mockResolvedValueOnce(jsonResponse({ file: processing }));
    for (let i = 0; i < 15; i++) {
      fetchSpy.mockResolvedValueOnce(jsonResponse(processing));
    }

    // why: attach the rejection handler BEFORE advancing timers so the
    //      rejection isn't briefly "unhandled" while Vitest is fast-forwarding
    //      (Vitest reports transient unhandled rejections as test errors).
    const promise = analyzeWithGemini(driveFile, apiKey);
    const expectation = expect(promise).rejects.toMatchObject({
      name: 'GeminiError',
      status: 504,
      message: /timed out/i,
    });
    await vi.runAllTimersAsync();
    await expectation;
  });

  it('throws GeminiError(502) when poll returns FAILED state', async () => {
    vi.useFakeTimers();

    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/vid',
            uri: 'https://files/vid',
            mimeType: 'video/mp4',
            state: 'PROCESSING',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          name: 'files/vid',
          uri: 'https://files/vid',
          mimeType: 'video/mp4',
          state: 'FAILED',
        }),
      );

    const promise = analyzeWithGemini(driveFile, apiKey);
    const expectation = expect(promise).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /state=FAILED/,
    });
    await vi.runAllTimersAsync();
    await expectation;
  });

  it('throws GeminiError(502) when poll response is missing the state field', async () => {
    vi.useFakeTimers();

    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/vid',
            uri: 'https://files/vid',
            mimeType: 'video/mp4',
            state: 'PROCESSING',
          },
        }),
      )
      // poll response missing state — pretend service degradation
      .mockResolvedValueOnce(
        jsonResponse({
          name: 'files/vid',
          uri: 'https://files/vid',
          mimeType: 'video/mp4',
        }),
      );

    const promise = analyzeWithGemini(driveFile, apiKey);
    const expectation = expect(promise).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /without state field/i,
    });
    await vi.runAllTimersAsync();
    await expectation;
  });

  it('passes through 429 from Gemini upload as GeminiError(429)', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 }));

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 429,
    });
  });

  it('maps generic 5xx from Gemini upload to GeminiError(502)', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response('Internal Server Error', { status: 500 }),
    );

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
    });
  });

  it('throws GeminiError(502) when upload response is missing file.uri', async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({ file: { name: 'files/abc' } }));

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /malformed response/i,
    });
  });

  it('throws GeminiError(502) when generateContent text is not valid JSON', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/abc',
            uri: 'https://files/abc',
            mimeType: 'image/png',
            state: 'ACTIVE',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          candidates: [{ content: { parts: [{ text: 'this is not JSON' }] } }],
        }),
      );

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /not valid JSON/i,
    });
  });

  it('throws GeminiError(502) when response fails Zod schema validation', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/abc',
            uri: 'https://files/abc',
            mimeType: 'image/png',
            state: 'ACTIVE',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          candidates: [
            {
              content: {
                // missing transcript field — should fail Zod
                parts: [{ text: JSON.stringify({ person: null }) }],
              },
            },
          ],
        }),
      );

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /schema validation/i,
    });
  });

  it('throws GeminiError(502) when generateContent is missing candidates structure', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        jsonResponse({
          file: {
            name: 'files/abc',
            uri: 'https://files/abc',
            mimeType: 'image/png',
            state: 'ACTIVE',
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ candidates: [] }));

    await expect(analyzeWithGemini(driveFile, apiKey)).rejects.toMatchObject({
      name: 'GeminiError',
      status: 502,
      message: /missing candidates/i,
    });
  });
});
