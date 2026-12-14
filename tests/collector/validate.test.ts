import { describe, it, expect } from 'vitest';
import { validateRecords } from '../../collector/validate';
import { rec } from '../helpers/record';

const many = (n: number) => Array.from({ length: n }, (_, i) => rec({ id: `r${i}` }));

describe('validateRecords', () => {
  it('empty result while previous data exists → throw', () => expect(() => validateRecords([], many(1))).toThrow());
  it('shrinks by more than 20% → throw', () => expect(() => validateRecords(many(79), many(100))).toThrow());
  it('small shrink is fine', () => expect(() => validateRecords(many(95), many(100))).not.toThrow());
  it('first run with nothing before is fine', () => expect(() => validateRecords(many(3), [])).not.toThrow());
  it('duplicate ids → throw', () => expect(() => validateRecords([rec({ id: 'a' }), rec({ id: 'a' })], [])).toThrow('duplicate'));
});
