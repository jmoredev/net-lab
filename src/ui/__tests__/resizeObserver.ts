/**
 * A `ResizeObserver` for jsdom (R3-001).
 *
 * jsdom has no `ResizeObserver` at all, so the canvas could only learn the room it has from the
 * `resize` of the window — and a zone that changes size while the window does not (the level
 * strip folding above the body, its brief opening) left «Ajustar» and the hand of D98 stale.
 * This fake stands in for the browser: it remembers the elements the code observes and delivers
 * a change only when a test says the room changed, which is how a real observer reports a box
 * that moved because a neighbour grew or shrank.
 *
 * Nothing here measures anything: the room of the canvas is the one `canvasFrame` states.
 */

type Callback = (entries: ResizeObserverEntry[], observer: ResizeObserver) => void;

interface Watcher {
  callback: Callback;
  observer: ResizeObserver;
  targets: Element[];
}

let watchers: Watcher[] = [];
let installed = false;
let previous: unknown;

/** The box a browser hands to an observer: the same size in every box it reports. */
function entryOf(target: Element): ResizeObserverEntry {
  const box = target.getBoundingClientRect();
  const size = { inlineSize: box.width, blockSize: box.height };
  return {
    target,
    contentRect: box,
    borderBoxSize: [size],
    contentBoxSize: [size],
    devicePixelContentBoxSize: [size],
  };
}

class FakeResizeObserver implements ResizeObserver {
  private readonly watcher: Watcher;

  constructor(callback: Callback) {
    this.watcher = { callback, observer: this, targets: [] };
    watchers.push(this.watcher);
  }

  observe(target: Element): void {
    if (!this.watcher.targets.includes(target)) this.watcher.targets.push(target);
  }

  unobserve(target: Element): void {
    this.watcher.targets = this.watcher.targets.filter((candidate) => candidate !== target);
  }

  disconnect(): void {
    this.watcher.targets = [];
    watchers = watchers.filter((candidate) => candidate !== this.watcher);
  }
}

/** Installs the fake for the file that calls it; every other file keeps jsdom's gap. */
export function installResizeObserver(): void {
  if (installed) return;
  installed = true;
  const owner = globalThis as unknown as Record<string, unknown>;
  previous = owner.ResizeObserver;
  owner.ResizeObserver = FakeResizeObserver;
}

/** Puts the global back, for the `afterAll` of a test file. */
export function restoreResizeObserver(): void {
  const owner = globalThis as unknown as Record<string, unknown>;
  if (previous === undefined) delete owner.ResizeObserver;
  else owner.ResizeObserver = previous;
  previous = undefined;
  installed = false;
  watchers = [];
}

/**
 * The room of the observed elements changed, with the window untouched: every live observer hears
 * it once, as a browser reports a box whose neighbour grew or shrank.
 */
export function notifyRoomChanged(): void {
  for (const watcher of [...watchers]) {
    if (watcher.targets.length === 0 || !watchers.includes(watcher)) continue;
    watcher.callback(watcher.targets.map(entryOf), watcher.observer);
  }
}

/** Is that element being observed right now? A stale observation is what R3-001 is about. */
export function isObserved(element: Element): boolean {
  return watchers.some((watcher) => watcher.targets.includes(element));
}
