import { getDevice, type Lab } from './lab';
import { repeaterUplink, wifiLinkFor } from './coverage';
import { wifiReachesRouter } from './diagnostics';

export interface Hop {
  from: string;
  to: string;
  via: 'link' | 'wifi';
  linkId?: string;
}

interface Edge {
  to: string;
  via: 'link' | 'wifi';
  linkId?: string;
}

/** Shortest route between two devices, following cables and WiFi associations. */
export function findHops(lab: Lab, fromId: string, toId: string): Hop[] | null {
  if (fromId === toId) return [];
  if (!getDevice(lab, fromId) || !getDevice(lab, toId)) return null;

  const wifi = wifiAdjacency(lab);
  const parents = new Map<string, { from: string; via: 'link' | 'wifi'; linkId?: string }>();
  const visited = new Set<string>([fromId]);
  const queue = [fromId];

  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const edge of edgesOf(lab, current, wifi)) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      parents.set(edge.to, { from: current, via: edge.via, linkId: edge.linkId });
      if (edge.to === toId) return reconstruct(parents, fromId, toId);
      queue.push(edge.to);
    }
  }
  return null;
}

/**
 * Who talks to whom over the WiFi, drawn as symmetric edges (D65, D67, D68).
 *
 * Every joined repeater hangs from the router, and every client hangs from the emitter that
 * serves it — the one D65 picks, which may be a repeater. A client whose best link is a
 * repeater therefore has no direct edge to the router: its packet goes through the repeater,
 * exactly as the band its panel shows says. Both rules read the same functions the diagnosis
 * reads, so the route can never disagree with the coverage.
 */
function wifiAdjacency(lab: Lab): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  const connect = (a: string, b: string) => {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const peers = adjacency.get(from);
      if (peers === undefined) adjacency.set(from, [to]);
      else peers.push(to);
    }
  };

  const routerDevice = lab.router ? getDevice(lab, lab.router.deviceId) : undefined;
  if (!routerDevice?.wifiEnabled) return adjacency;

  for (const device of lab.devices) {
    if (device.kind === 'repeater') {
      const uplink = repeaterUplink(lab, device);
      if (uplink !== null) connect(device.id, uplink.emitterId);
      continue;
    }
    if (device.kind === 'router') continue;
    if (!wifiReachesRouter(lab, device, routerDevice)) continue;
    const link = wifiLinkFor(lab, device);
    if (link !== null) connect(device.id, link.emitterId);
  }
  return adjacency;
}

function edgesOf(lab: Lab, deviceId: string, wifi: Map<string, string[]>): Edge[] {
  const edges: Edge[] = [];
  for (const link of lab.links) {
    if (link.a.deviceId === deviceId) edges.push({ to: link.b.deviceId, via: 'link', linkId: link.id });
    else if (link.b.deviceId === deviceId) edges.push({ to: link.a.deviceId, via: 'link', linkId: link.id });
  }

  // D64: the WiFi edge is the same reach the diagnosis measures, coverage included, so the
  // packet of a client dragged out of the circles cannot travel over a link that is gone.
  for (const peer of wifi.get(deviceId) ?? []) edges.push({ to: peer, via: 'wifi' });
  return edges;
}

function reconstruct(
  parents: Map<string, { from: string; via: 'link' | 'wifi'; linkId?: string }>,
  fromId: string,
  toId: string,
): Hop[] {
  const hops: Hop[] = [];
  let cursor = toId;
  while (cursor !== fromId) {
    const parent = parents.get(cursor);
    if (!parent) return [];
    hops.unshift({ from: parent.from, to: cursor, via: parent.via, linkId: parent.linkId });
    cursor = parent.from;
  }
  return hops;
}
