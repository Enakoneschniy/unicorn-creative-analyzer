import { describe, expect, it } from 'vitest';
import { analyzeRequestSchema } from './request';

describe('analyzeRequestSchema', () => {
  it('accepts a canonical drive.google.com share URL', () => {
    const result = analyzeRequestSchema.safeParse({
      url: 'https://drive.google.com/file/d/abc123/view',
    });
    expect(result.success).toBe(true);
  });

  it('accepts the drive.usercontent.google.com host (download endpoint)', () => {
    const result = analyzeRequestSchema.safeParse({
      url: 'https://drive.usercontent.google.com/download?id=abc123',
    });
    expect(result.success).toBe(true);
  });

  it('rejects URLs on other Google hosts (drive.googleapis.com is not a share URL)', () => {
    const result = analyzeRequestSchema.safeParse({
      url: 'https://drive.googleapis.com/files/abc123',
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-https schemes', () => {
    expect(
      analyzeRequestSchema.safeParse({ url: 'ftp://drive.google.com/file' }).success,
    ).toBe(false);
    expect(analyzeRequestSchema.safeParse({ url: 'data:text/plain,hello' }).success).toBe(
      false,
    );
  });

  it('rejects plain strings that are not URLs', () => {
    expect(analyzeRequestSchema.safeParse({ url: 'banana' }).success).toBe(false);
  });

  it('rejects a missing url field', () => {
    expect(analyzeRequestSchema.safeParse({}).success).toBe(false);
  });

  it('rejects a non-string url field', () => {
    expect(analyzeRequestSchema.safeParse({ url: 42 }).success).toBe(false);
  });
});
