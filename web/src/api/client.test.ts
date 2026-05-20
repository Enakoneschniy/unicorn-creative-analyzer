import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAnalyze } from './client';
import { NetworkError } from './errors';

const URL = 'https://drive.google.com/file/d/abc/view';

describe('fetchAnalyze', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the parsed body on HTTP 200', async () => {
    const body = { person: null, transcript: null };
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
    await expect(fetchAnalyze(URL)).resolves.toEqual(body);
  });

  it('POSTs to /api/analyze with JSON content-type and body { url }', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ person: null, transcript: null }), { status: 200 }),
    );
    await fetchAnalyze(URL);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/analyze',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: URL }),
      }),
    );
  });

  it('throws ApiError with the server-provided message on a 4xx JSON response', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Please paste a valid Drive URL.' }), {
        status: 400,
      }),
    );
    await expect(fetchAnalyze(URL)).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Please paste a valid Drive URL.',
    });
  });

  it('throws ApiError with HTTP-code message when the body is not JSON', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response('<html>504 Gateway</html>', { status: 504 }),
    );
    await expect(fetchAnalyze(URL)).rejects.toMatchObject({
      name: 'ApiError',
      status: 504,
      message: 'HTTP 504',
    });
  });

  it('falls back to "HTTP <status>" when error body lacks a string error field', async () => {
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ wrong: 'shape' }), { status: 500 }),
    );
    await expect(fetchAnalyze(URL)).rejects.toMatchObject({
      name: 'ApiError',
      status: 500,
      message: 'HTTP 500',
    });
  });

  it('throws NetworkError when fetch itself rejects (offline / DNS failure)', async () => {
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(fetchAnalyze(URL)).rejects.toBeInstanceOf(NetworkError);
  });
});
