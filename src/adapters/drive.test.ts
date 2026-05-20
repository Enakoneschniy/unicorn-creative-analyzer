import { describe, expect, it } from 'vitest';
import {
  collectCookies,
  decodeEntities,
  DriveError,
  extractFileId,
  parseFilename,
  sniffContentType,
} from './drive';

describe('extractFileId', () => {
  it('parses the canonical /file/d/{id}/view shape', () => {
    expect(extractFileId('https://drive.google.com/file/d/abc-123_x/view')).toBe(
      'abc-123_x',
    );
  });

  it('parses a /d/{id}/edit shape (Google Docs/Slides style)', () => {
    expect(extractFileId('https://docs.google.com/document/d/XYZ_42/edit')).toBe(
      'XYZ_42',
    );
  });

  it('parses a ?id={id} query-string shape', () => {
    expect(
      extractFileId('https://drive.usercontent.google.com/uc?id=abc&export=download'),
    ).toBe('abc');
  });

  it('returns null for a URL with no id pattern', () => {
    expect(extractFileId('https://example.com/no/id/here')).toBeNull();
  });

  it('returns null for an empty string', () => {
    expect(extractFileId('')).toBeNull();
  });
});

describe('sniffContentType', () => {
  // Magic byte constants — verified from real file headers.
  const make = (bytes: number[], extra = 0): ArrayBuffer => {
    const total = Math.max(bytes.length, 12) + extra;
    const out = new Uint8Array(total);
    bytes.forEach((b, i) => (out[i] = b));
    return out.buffer;
  };

  it('detects JPEG by FF D8 FF prefix', () => {
    expect(sniffContentType(make([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  });

  it('detects PNG by 89 50 4E 47 prefix', () => {
    expect(sniffContentType(make([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    );
  });

  it('detects GIF by 47 49 46 38 prefix', () => {
    expect(sniffContentType(make([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(
      'image/gif',
    );
  });

  it('detects WebP via the RIFF...WEBP envelope (12 bytes)', () => {
    expect(
      sniffContentType(
        make([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('image/webp');
  });

  it('detects MP4 by ftyp at offset 4', () => {
    expect(
      sniffContentType(
        make([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
      ),
    ).toBe('video/mp4');
  });

  it('detects WebM by 1A 45 DF A3 prefix', () => {
    expect(sniffContentType(make([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00]))).toBe(
      'video/webm',
    );
  });

  it('returns null for buffers shorter than 12 bytes (CR-01 guard)', () => {
    expect(sniffContentType(new Uint8Array(11).buffer)).toBeNull();
  });

  it('does NOT throw for 12-15 byte buffers (CR-01 clamp)', () => {
    // 13 bytes, all zero — does not match any signature, should return null safely.
    expect(() => sniffContentType(new Uint8Array(13).buffer)).not.toThrow();
    expect(sniffContentType(new Uint8Array(13).buffer)).toBeNull();
  });

  it('returns null for an unrecognised buffer', () => {
    expect(sniffContentType(new Uint8Array(32).fill(0xaa).buffer)).toBeNull();
  });
});

describe('parseFilename', () => {
  it('returns undefined when header is null', () => {
    expect(parseFilename(null)).toBeUndefined();
  });

  it('parses a plain filename="..." form', () => {
    expect(parseFilename('attachment; filename="hello.mp4"')).toBe('hello.mp4');
  });

  it("parses the RFC 5987 filename*=UTF-8''... form and URL-decodes it", () => {
    expect(parseFilename("attachment; filename*=UTF-8''hello%20world.png")).toBe(
      'hello world.png',
    );
  });

  it('returns undefined when no filename token is present', () => {
    expect(parseFilename('attachment')).toBeUndefined();
  });
});

describe('decodeEntities', () => {
  it('decodes the five named HTML entities used in Drive forms', () => {
    expect(decodeEntities('a&amp;b&lt;c&gt;d&quot;e&#39;f')).toBe('a&b<c>d"e\'f');
  });

  it('passes through plain strings unchanged', () => {
    expect(decodeEntities('plain string with no entities')).toBe(
      'plain string with no entities',
    );
  });
});

describe('collectCookies', () => {
  it('returns empty string when no Set-Cookie headers are present', () => {
    const response = new Response(null, { headers: { 'X-Other': 'value' } });
    expect(collectCookies(response)).toBe('');
  });

  it('strips attributes and joins multiple cookies with "; "', () => {
    // Manually craft a Headers object with multiple Set-Cookie values.
    const headers = new Headers();
    headers.append('Set-Cookie', 'session=abc; Path=/; HttpOnly');
    headers.append('Set-Cookie', 'token=xyz; Path=/; Secure');
    const response = new Response(null, { headers });
    const cookie = collectCookies(response);
    expect(cookie).toContain('session=abc');
    expect(cookie).toContain('token=xyz');
    expect(cookie).not.toContain('HttpOnly');
    expect(cookie).not.toContain('Path=/');
  });
});

describe('DriveError', () => {
  it('defaults to status 502', () => {
    const err = new DriveError('test');
    expect(err.status).toBe(502);
    expect(err.name).toBe('DriveError');
    expect(err.message).toBe('test');
  });

  it('accepts a custom status code', () => {
    expect(new DriveError('bad input', 400).status).toBe(400);
    expect(new DriveError('too big', 413).status).toBe(413);
  });

  it('is instanceof Error', () => {
    expect(new DriveError('test')).toBeInstanceOf(Error);
  });
});
