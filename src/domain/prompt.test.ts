import { describe, expect, it } from 'vitest';
import { SYSTEM_INSTRUCTION } from './prompt';
import { PERSON_FIELDS } from './person';

describe('SYSTEM_INSTRUCTION', () => {
  it('embeds every PERSON_FIELDS name (single source of truth check)', () => {
    for (const field of PERSON_FIELDS) {
      expect(SYSTEM_INSTRUCTION).toContain(field);
    }
  });

  it('declares the expected field count', () => {
    expect(SYSTEM_INSTRUCTION).toContain(String(PERSON_FIELDS.length));
  });

  it('mentions all four assignment rules by topic', () => {
    expect(SYSTEM_INSTRUCTION.toLowerCase()).toContain('person in focus');
    expect(SYSTEM_INSTRUCTION).toContain('person: null');
    expect(SYSTEM_INSTRUCTION.toLowerCase()).toContain('original language');
    expect(SYSTEM_INSTRUCTION.toLowerCase()).toContain('null over a wrong guess');
  });

  it('forbids prose around the JSON output (no markdown, no explanation)', () => {
    expect(SYSTEM_INSTRUCTION.toLowerCase()).toContain('no prose');
    expect(SYSTEM_INSTRUCTION.toLowerCase()).toContain('no markdown');
  });

  it('is non-empty and reasonably sized (between 500 and 4000 chars)', () => {
    expect(SYSTEM_INSTRUCTION.length).toBeGreaterThan(500);
    expect(SYSTEM_INSTRUCTION.length).toBeLessThan(4000);
  });
});
