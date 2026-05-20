import { describe, expect, it } from 'vitest';
import {
  PERSON_FIELDS,
  personSchema,
  analyzeResponseSchema,
  type AnalyzeResponse,
} from './person';

describe('PERSON_FIELDS', () => {
  it('locks the seven marketer-relevant attributes', () => {
    expect(PERSON_FIELDS).toEqual([
      'gender',
      'age_range',
      'ethnicity',
      'hair_color',
      'body_type',
      'expression',
      'setting',
    ]);
  });

  it('has the exact length needed for the assignment (7)', () => {
    expect(PERSON_FIELDS).toHaveLength(7);
  });
});

describe('personSchema', () => {
  it('accepts a fully populated person object', () => {
    const fixture: Record<string, string | null> = {
      gender: 'female',
      age_range: '25-35',
      ethnicity: 'caucasian',
      hair_color: 'blonde',
      body_type: 'athletic',
      expression: 'smiling',
      setting: 'beach',
    };
    expect(personSchema.parse(fixture)).toEqual(fixture);
  });

  it('accepts null at the top level (no person in focus)', () => {
    expect(personSchema.parse(null)).toBeNull();
  });

  it('accepts field-level null values', () => {
    const partial = Object.fromEntries(
      PERSON_FIELDS.map((f) => [f, f === 'body_type' ? null : 'value']),
    );
    expect(personSchema.parse(partial)).toEqual(partial);
  });

  it('rejects a missing field', () => {
    const { gender: _gender, ...incomplete } = Object.fromEntries(
      PERSON_FIELDS.map((f) => [f, 'value']),
    );
    expect(personSchema.safeParse(incomplete).success).toBe(false);
  });

  it('rejects a non-string non-null value', () => {
    const bad = Object.fromEntries(PERSON_FIELDS.map((f) => [f, 'value']));
    bad.gender = 42 as unknown as string;
    expect(personSchema.safeParse(bad).success).toBe(false);
  });
});

describe('analyzeResponseSchema', () => {
  it('accepts { person: null, transcript: null } (image with no person)', () => {
    const parsed = analyzeResponseSchema.parse({ person: null, transcript: null });
    expect(parsed.person).toBeNull();
    expect(parsed.transcript).toBeNull();
  });

  it('accepts a populated response (video with speech)', () => {
    const person = Object.fromEntries(PERSON_FIELDS.map((f) => [f, 'x'])) as Record<
      (typeof PERSON_FIELDS)[number],
      string
    >;
    const parsed: AnalyzeResponse = analyzeResponseSchema.parse({
      person,
      transcript: 'hello world',
    });
    expect(parsed.transcript).toBe('hello world');
    expect(parsed.person?.gender).toBe('x');
  });

  it('rejects a top-level missing transcript field', () => {
    expect(analyzeResponseSchema.safeParse({ person: null }).success).toBe(false);
  });
});
