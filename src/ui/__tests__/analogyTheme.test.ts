/**
 * S99 and D72: every analogy of the app tells the same story, the one of the postal parcels —
 * post offices, mailboxes, couriers, a postcode. The tests pin the theme and the four ideas of
 * D74 on the data `src/ui/analogies.ts` exports, so an image of the old house, hotel, doorman,
 * radio or pipe fails here instead of reaching the classroom.
 */
import { describe, expect, it } from 'vitest';
import { ANALOGIES, ANALOGY_KEYS } from '../analogies';

/** The words of the postal theme, one per family of images of D72. */
const POSTAL_ES = /correos|oficina|paquete|buzón|cartero|mensajer/i;
const POSTAL_EN = /post office|parcel|postal|mailbox|courier|postman|post/i;

/** The images D72 retires: the house, the hotel, the doorman, the radio and the pipe. */
const OLD_ES = /hotel|portero|tubería|radio/i;
const OLD_EN = /hotel|doorman|pipe|radio/i;

/** The four ideas of D74, after `wifi`, in the order the dictionary reads them. */
const NEW_KEYS = ['band24', 'band5', 'coverage', 'repeater'] as const;

describe('the single theme of every analogy (S99, D72)', () => {
  it('keeps the four new ideas right after WiFi, in the order of D74', () => {
    const wifi = ANALOGY_KEYS.indexOf('wifi');
    expect(wifi).toBeGreaterThanOrEqual(0);
    expect(ANALOGY_KEYS.slice(wifi + 1, wifi + 5)).toEqual([...NEW_KEYS]);
  });

  it('tells the postal story in every Spanish analogy, and never the old images', () => {
    for (const key of ANALOGY_KEYS) {
      const entry = ANALOGIES.es[key];
      expect(entry.analogy, `${key} leaves the postal theme`).toMatch(POSTAL_ES);
      expect(entry.analogy, `${key} uses an image D72 retires`).not.toMatch(OLD_ES);
    }
  });

  it('tells the same postal story in every English analogy', () => {
    for (const key of ANALOGY_KEYS) {
      const entry = ANALOGIES.en[key];
      expect(entry.analogy, `${key} leaves the postal theme`).toMatch(POSTAL_EN);
      expect(entry.analogy, `${key} uses an image D72 retires`).not.toMatch(OLD_EN);
    }
  });

  it('gives the two bands of D73 their advantages and their disadvantages in both languages', () => {
    for (const key of ['band24', 'band5'] as const) {
      expect(ANALOGIES.es[key].pros?.length).toBeGreaterThan(0);
      expect(ANALOGIES.es[key].cons?.length).toBeGreaterThan(0);
      expect(ANALOGIES.en[key].pros?.length).toBeGreaterThan(0);
      expect(ANALOGIES.en[key].cons?.length).toBeGreaterThan(0);
    }
  });

  it('warns that a repeater fed on 2,4 GHz is no faster on 5 GHz, with the bike and the motorbike (L11)', () => {
    const es = ANALOGIES.es.repeater.cons ?? [];
    const en = ANALOGIES.en.repeater.cons ?? [];

    expect(es.some((line) => /2,4 GHz/.test(line) && /5 GHz/.test(line) && /bici/.test(line) && /moto/.test(line))).toBe(true);
    expect(en.some((line) => /2\.4 GHz/.test(line) && /5 GHz/.test(line) && /bike/.test(line) && /motorbike/.test(line))).toBe(true);
  });

  it('has every concept of the list in both languages, and nothing else', () => {
    expect(Object.keys(ANALOGIES.es).sort()).toEqual([...ANALOGY_KEYS].sort());
    expect(Object.keys(ANALOGIES.en).sort()).toEqual([...ANALOGY_KEYS].sort());
  });
});
