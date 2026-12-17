// @vitest-environment jsdom
/**
 * D145: the sentence of a placement goal, in Spanish and English, with the gender and number of
 * the device and the room phrase from the catalogue.
 */
import { describe, expect, it } from 'vitest';
import type { Goal } from '../../domain/levels';
import { createLab } from '../../domain/lab';
import { translate } from '../../i18n';
import type { Lang, MessageKey, MessageParams } from '../../i18n/types';
import { goalSentence } from '../components/GoalsPanel';

function translator(lang: Lang): (key: MessageKey, params?: MessageParams) => string {
  return (key, params) => translate(lang, key, params);
}

const houseLab = { ...createLab(), plan: 'la-casa-familiar' as const };

function goal(
  deviceKind: 'laptop' | 'desktop' | 'phone' | 'tv' | 'console' | 'printer',
  roomId: string,
  via: 'online' | 'wired' | 'wifi' | '5ghz',
  count = 1,
): Goal {
  return { kind: 'placed', deviceKind, roomId, via, count };
}

describe('the sentence of a placement goal (D145)', () => {
  it('writes the three examples of D145 in Spanish', () => {
    const t = translator('es');
    expect(goalSentence(t, goal('tv', 'kitchen', 'online'), houseLab)).toBe(
      'Una Smart TV en la cocina que llegue a Internet',
    );
    expect(goalSentence(t, goal('laptop', 'study', 'wired', 2), houseLab)).toBe(
      '2 portátiles en el estudio conectados por cable',
    );
    expect(goalSentence(t, goal('phone', 'bedroom', '5ghz'), houseLab)).toBe(
      'Un móvil en el dormitorio conectado por WiFi en 5 GHz',
    );
  });

  it('agrees in gender and number in Spanish', () => {
    const t = translator('es');
    expect(goalSentence(t, goal('tv', 'kitchen', 'wired', 2), houseLab)).toBe(
      '2 Smart TV en la cocina conectadas por cable',
    );
    expect(goalSentence(t, goal('desktop', 'study', 'wifi'), houseLab)).toBe(
      'Un ordenador en el estudio conectado por WiFi',
    );
    expect(goalSentence(t, goal('printer', 'study', 'online', 2), houseLab)).toBe(
      '2 impresoras en el estudio que lleguen a Internet',
    );
  });

  it('writes the same goals in English', () => {
    const t = translator('en');
    expect(goalSentence(t, goal('tv', 'kitchen', 'online'), houseLab)).toBe(
      'A smart TV in the kitchen that reaches the Internet',
    );
    expect(goalSentence(t, goal('laptop', 'study', 'wired', 2), houseLab)).toBe(
      '2 laptops in the study connected by cable',
    );
    expect(goalSentence(t, goal('phone', 'bedroom', '5ghz'), houseLab)).toBe(
      'A phone in the bedroom connected over WiFi on 5 GHz',
    );
  });
});
