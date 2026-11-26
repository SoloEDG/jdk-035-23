import { canSee, lineOfSight } from "@/features/alert/lib/vision";
import type { Guard } from "@/features/patrol/model/guards";
import type { Cell, Direction } from "@/shared/grid";
import type { Level } from "@/shared/world";

export type RelayNodeKind = "guard" | "pillar";

export interface RelayNode {
  readonly id: string;
  readonly kind: RelayNodeKind;
  readonly cell: Cell;
  readonly facing: Direction | null;
}

export interface RelayLink {
  readonly a: string;
  readonly b: string;
}

export interface RelayNetwork {
  readonly nodes: ReadonlyMap<string, RelayNode>;
  readonly links: readonly RelayLink[];
  readonly adjacent: ReadonlyMap<string, readonly string[]>;
}

export function relayNodes(level: Level, guards: readonly Guard[]): RelayNode[] {
  return [
    ...guards.map((guard) => ({ id: guard.route.id, kind: "guard" as const, cell: guard.cell, facing: guard.facing })),
    ...level.pillars.map((pillar) => ({ id: pillar.id, kind: "pillar" as const, cell: pillar.cell, facing: null }))
  ];
}

/** 交接要求双方互相可见：守卫按朝向判断视野，传讯柱四面皆可收发。 */
function mutuallyVisible(level: Level, first: RelayNode, second: RelayNode) {
  const firstSees = first.kind === "guard" && first.facing
    ? canSee(level, first.cell, first.facing, second.cell)
    : lineOfSight(level, first.cell, second.cell);
  const secondSees = second.kind === "guard" && second.facing
    ? canSee(level, second.cell, second.facing, first.cell)
    : lineOfSight(level, second.cell, first.cell);
  return firstSees && secondSees;
}

export function relayNetwork(level: Level, guards: readonly Guard[]): RelayNetwork {
  const nodes = relayNodes(level, guards);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const links: RelayLink[] = [];
  const adjacent = new Map<string, string[]>(nodes.map((node) => [node.id, []]));
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (!mutuallyVisible(level, nodes[i], nodes[j])) continue;
      links.push({ a: nodes[i].id, b: nodes[j].id });
      adjacent.get(nodes[i].id)!.push(nodes[j].id);
      adjacent.get(nodes[j].id)!.push(nodes[i].id);
    }
  }
  for (const list of adjacent.values()) list.sort();
  return { nodes: byId, links, adjacent };
}

/**
 * 在当前链路里重排一条尚未送达的交接。已途经的节点设为禁入，避免“回落到旧路”后重复派令。
 * 返回从当前位置到目标的最短节点序列；不可达时返回 null。
 */
export function planRoute(adjacent: ReadonlyMap<string, readonly string[]>,
  from: string, to: string, blocked: ReadonlySet<string> = new Set()): string[] | null {
  if (from === to) return [from];
  const previous = new Map<string, string>();
  const queue = [from];
  const seen = new Set([from]);
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const next of adjacent.get(current) ?? []) {
      if (seen.has(next) || (blocked.has(next) && next !== to)) continue;
      seen.add(next);
      previous.set(next, current);
      if (next === to) {
        const route = [to];
        let cursor = to;
        while (cursor !== from) {
          cursor = previous.get(cursor)!;
          route.unshift(cursor);
        }
        return route;
      }
      queue.push(next);
    }
  }
  return null;
}
