/**
 * The pieces of a browser that jsdom does not have, in one place (R2-003).
 *
 * jsdom paints nothing and captures no pointer, so every test file that presses the canvas had
 * copied the same two helpers: a fake written over one of its owners and remembered so the
 * `afterAll` can put it back, and a descriptor-based form of the same for the cases where the fake
 * has to keep `this` or answer as a getter. They are here once.
 *
 * Each file keeps its own instance (`createFakes()`), so the fakes of one test file are put back
 * by its own `afterAll` and never reach another one; `canvasFrame` is one of those owners and
 * restores everything it installed with its own call to `restoreCanvasLayout`.
 */

/** The fakes of one test file, and the way back. */
export interface DomFakes {
  /** Writes `value` over `owner[key]` as a plain property, and remembers the previous own one. */
  install(owner: object, key: string, value: unknown): void;
  /**
   * Writes `descriptor` over `owner[key]` (always `configurable`, so it can be put back): the form
   * for a fake that is a method bound to its element, or a property that is only read.
   */
  define(owner: object, key: string, descriptor: PropertyDescriptor): void;
  /** Puts every fake back, newest first, and forgets them. */
  restore(): void;
}

export function createFakes(): DomFakes {
  const undo: (() => void)[] = [];

  return {
    install(owner: object, key: string, value: unknown): void {
      const record = owner as Record<string, unknown>;
      const hadOwn = Object.prototype.hasOwnProperty.call(record, key);
      const previous = record[key];
      record[key] = value;
      undo.push(() => {
        if (hadOwn) record[key] = previous;
        else delete record[key];
      });
    },
    define(owner: object, key: string, descriptor: PropertyDescriptor): void {
      const previous = Object.getOwnPropertyDescriptor(owner, key);
      Object.defineProperty(owner, key, { configurable: true, ...descriptor });
      undo.push(() => {
        if (previous === undefined) delete (owner as Record<string, unknown>)[key];
        else Object.defineProperty(owner, key, previous);
      });
    },
    restore(): void {
      for (const restore of undo.reverse()) restore();
      undo.length = 0;
    },
  };
}

/** What a fake of the pointer tells the test, and where the simulated pointer lands (S33, D98). */
export interface PointerFakes {
  /** Told which element captured the pointer; a test that checks the capture collects it here. */
  onCapture?: (element: Element) => void;
  /**
   * What `document.elementFromPoint` answers: jsdom never paints, so the test decides. Without
   * this option the fake is not installed at all, as in the files that never ask where the pointer
   * is (the canvas reads it only to know whether a release fell on the palette).
   */
  elementFromPoint?: () => Element | null;
}

/**
 * The pointer capture and the hit testing of the canvas (D59, D98, S33), the two gaps every test
 * that presses the plan has to fill.
 */
export function installPointerFakes(fakes: DomFakes, pointer: PointerFakes = {}): void {
  fakes.define(Element.prototype, 'setPointerCapture', {
    value: function (this: Element) {
      pointer.onCapture?.(this);
    },
    writable: true,
  });
  fakes.define(Element.prototype, 'releasePointerCapture', { value: () => {}, writable: true });
  fakes.define(Element.prototype, 'hasPointerCapture', { value: () => false, writable: true });
  const { elementFromPoint } = pointer;
  if (elementFromPoint !== undefined) {
    fakes.define(document, 'elementFromPoint', { value: elementFromPoint, writable: true });
  }
}
