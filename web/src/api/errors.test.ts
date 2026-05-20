import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError, extractUserMessage } from './errors';

describe('ApiError', () => {
  it('carries status + message and is instanceof Error', () => {
    const err = new ApiError(404, 'Not found');
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(404);
    expect(err.message).toBe('Not found');
    expect(err.name).toBe('ApiError');
  });
});

describe('NetworkError', () => {
  it('carries optional cause and is instanceof Error', () => {
    const inner = new TypeError('Failed to fetch');
    const err = new NetworkError('Network failed', { cause: inner });
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('Network failed');
    expect(err.cause).toBe(inner);
    expect(err.name).toBe('NetworkError');
  });
});

describe('extractUserMessage', () => {
  it('returns the ApiError message verbatim (already user-safe)', () => {
    expect(extractUserMessage(new ApiError(400, 'Please paste a Drive URL.'))).toBe(
      'Please paste a Drive URL.',
    );
  });

  it('returns the "could not reach the server" message for NetworkError', () => {
    expect(extractUserMessage(new NetworkError('boom'))).toMatch(/Could not reach/);
  });

  it('returns a generic fallback for unknown thrown values', () => {
    expect(extractUserMessage(new Error('mystery'))).toMatch(/Something went wrong/);
    expect(extractUserMessage('plain string')).toMatch(/Something went wrong/);
    expect(extractUserMessage(undefined)).toMatch(/Something went wrong/);
  });
});
