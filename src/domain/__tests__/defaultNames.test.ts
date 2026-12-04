/**
 * D44: the name a device is born with follows the language of the app at the moment it is
 * created, and never changes afterwards.
 *
 * The domain stays language-neutral: the names arrive as a parameter, and the two catalogues
 * provide them (`deviceNames(lang)`). These tests pin the Spanish set, the English set that
 * was already there, the numbering of a lab that holds names of both languages, and the fact
 * that the example lab and every level lab are built with the same names — with goals that
 * keep pointing at the same devices, because they are written against ids and not names.
 */
import { describe, expect, it } from 'vitest';
import { deviceNames } from '../../i18n';
import { createExampleLab } from '../example';
import { addDevice, createLab, type Lab } from '../lab';
import { evaluateGoals, levelsIn } from '../levels';
import type { Result } from '../types';

const ESPANOL = deviceNames('es');
const INGLES = deviceNames('en');

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error}`);
  return result.value;
}

const namesOf = (lab: Lab): string[] => lab.devices.map((device) => device.name);

describe('D44: default names follow the language of creation', () => {
  it('names a Spanish lab Router, Switch-N, Portátil-N, Ordenador-N, Móvil-N and Repetidor-N', () => {
    let lab = createLab();
    const born: string[] = [];

    for (const kind of ['router', 'switch', 'laptop', 'desktop', 'phone', 'repeater'] as const) {
      const next = unwrap(addDevice(lab, kind, { x: 0, y: 0 }, ESPANOL));
      born.push(next.devices[next.devices.length - 1].name);
      lab = next;
    }

    expect(born).toEqual(['Router', 'Switch-1', 'Portátil-1', 'Ordenador-1', 'Móvil-1', 'Repetidor-1']);
  });

  it('keeps a Spanish name short enough for the name limit', () => {
    // `Ordenador-10` is the longest default name and has to fit in MAX_NAME_LENGTH.
    let lab = createLab();
    for (let index = 0; index < 10; index += 1) {
      lab = unwrap(addDevice(lab, 'desktop', { x: 0, y: 0 }, ESPANOL));
    }
    expect(namesOf(lab)).toContain('Ordenador-10');
    expect('Ordenador-10'.length).toBeLessThanOrEqual(40);
  });

  it('keeps the English names exactly as they were before D44', () => {
    let lab = createLab();
    lab = unwrap(addDevice(lab, 'router', { x: 0, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'switch', { x: 0, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'desktop', { x: 0, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'phone', { x: 0, y: 0 }, INGLES));
    lab = unwrap(addDevice(lab, 'repeater', { x: 0, y: 0 }, INGLES));

    expect(namesOf(lab)).toEqual([
      'Internet',
      'Router',
      'Switch-1',
      'Laptop-1',
      'PC-1',
      'Smartphone-1',
      'Repeater-1',
    ]);
  });

  it('keeps the numbering growing and unique in a lab with names of both languages', () => {
    let lab = createLab();
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    lab = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, ESPANOL));
    expect(namesOf(lab)).toContain('Portátil-2');

    // The language changes and the student adds another laptop: no duplicate and no restart.
    const third = unwrap(addDevice(lab, 'laptop', { x: 0, y: 0 }, INGLES));
    expect(third.devices[third.devices.length - 1].name).toBe('Laptop-3');

    lab = unwrap(addDevice(third, 'laptop', { x: 0, y: 0 }, INGLES));
    const all = namesOf(lab);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('Portátil-1');
    expect(all).toContain('Portátil-2');
    expect(all).toContain('Laptop-3');
    expect(all).toContain('Laptop-4');
  });

  it('gives the example lab the names of the active language', () => {
    expect(namesOf(createExampleLab(ESPANOL))).toEqual([
      'Internet',
      'Router',
      'Switch-1',
      'Portátil-1',
      'Portátil-2',
      'Móvil-1',
    ]);
    // The English example is the one that was there before D44 (preserved behaviour).
    expect(namesOf(createExampleLab(INGLES))).toEqual([
      'Internet',
      'Router',
      'Switch-1',
      'Laptop-1',
      'Laptop-2',
      'Smartphone-1',
    ]);
  });
});

describe('D44: the level labs are built with the same names', () => {
  const spanish = levelsIn(ESPANOL);
  const english = levelsIn(INGLES);

  it('names every client of every Spanish level in Spanish', () => {
    for (const level of spanish) {
      const names = namesOf(level.startLab);
      expect(names.some((name) => /^(Laptop|PC|Smartphone)-/.test(name))).toBe(false);
      expect(new Set(names).size).toBe(names.length);
    }

    const first = spanish.find((level) => level.id === 'enchufa-portatil');
    expect(first).toBeDefined();
    expect(namesOf(first!.startLab)).toContain('Portátil-1');
  });

  it('keeps the English level labs as they were', () => {
    const first = english.find((level) => level.id === 'enchufa-portatil');
    expect(namesOf(first!.startLab)).toContain('Laptop-1');
    const tangle = english.find((level) => level.id === 'lio-de-cables');
    expect(namesOf(tangle!.startLab)).toEqual(
      expect.arrayContaining(['PC-1', 'Laptop-1', 'Smartphone-1']),
    );
  });

  it('keeps every goal pointed at the same device, whatever the language', () => {
    expect(spanish.map((level) => level.id)).toEqual(english.map((level) => level.id));

    for (const [index, level] of spanish.entries()) {
      const sameLanguageEnglish = english[index];
      expect(level.goals).toEqual(sameLanguageEnglish.goals);

      // Every goal that names a device names one this lab really holds.
      for (const goal of level.goals) {
        if (!('deviceId' in goal)) continue;
        expect(level.startLab.devices.some((device) => device.id === goal.deviceId)).toBe(true);
      }

      // And the goals still answer: the levels start unsolved, in both languages.
      const states = evaluateGoals(level.startLab, level.goals);
      expect(states).toHaveLength(level.goals.length);
      expect(states.some((state) => !state.met)).toBe(true);
    }
  });

  it('answers the level of the labelled classroom with the names the level asks for', () => {
    const labelled = spanish.find((level) => level.id === 'el-aula-rotulada')!;
    const targets = labelled.goals.flatMap((goal) => (goal.kind === 'device-named' ? [goal.name] : []));
    expect(targets).toEqual(['Router-2B', 'PC-Docente']);
  });
});
