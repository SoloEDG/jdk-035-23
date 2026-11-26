import { sameCell, type Cell } from "@/shared/grid";
import type { Clue, ClueSource, GuardPerception } from "@/shared/world";
import type { Guard } from "@/features/patrol/model/guards";

export type DirectiveStatus = "pending" | "adopted" | "rejected" | "expired";

/** 口令自首次发现起算三轮（发现当轮 + 之后两轮），在守卫真正接手时才算执行。 */
export const directiveWindow = 3;

/** 最后一轮仍可被接手的回合。 */
export function lastValidTurn(issuedAt: number) {
  return issuedAt + directiveWindow - 1;
}

export interface Directive {
  readonly id: string;
  readonly origin: string;
  readonly target: string;
  readonly cell: Cell;
  readonly source: ClueSource;
  readonly issuedAt: number;
  /** 当前所在节点（守卫或传讯柱）。 */
  readonly position: string;
  /** 已经走过的节点，按先后顺序。 */
  readonly trail: readonly string[];
  /** 本轮剩余的拟送路径，首位是当前节点；不可达时只有当前节点。 */
  readonly path: readonly string[];
  readonly status: DirectiveStatus;
  readonly deliveredAt: number | null;
  readonly adoptedAt: number | null;
}

export const sourceLabels: Record<ClueSource, string> = { sight: "目击", sound: "听声" };

/** 先到期者优先；同刻则先发现者优先，再以编号稳定排序。 */
export function priority(first: Directive, second: Directive) {
  if (first.issuedAt !== second.issuedAt) return first.issuedAt - second.issuedAt;
  return first.id.localeCompare(second.id);
}

export function otherPost(origin: string, guards: readonly Guard[]) {
  return guards.find((guard) => guard.route.id !== origin)?.route.id ?? null;
}

/** 同一观察连续多轮不算新线索；位置或来源变化（如听声被目击纠正）才算。 */
export function isFreshClue(current: Clue | null, previous: Clue | null) {
  if (!current) return false;
  if (!previous) return true;
  return !sameCell(current.cell, previous.cell) || current.source !== previous.source;
}

/**
 * 只为“本轮新出现”的线索派令：同一观察持续多轮不会重复派令，声源被目击纠正时才会新增。
 * 已在线路上且仍有效的同源同址口令也不再重复生成。
 */
export function discoverDirectives(guards: readonly Guard[], readings: readonly GuardPerception[],
  previous: readonly GuardPerception[], directives: readonly Directive[], turn: number): Directive[] {
  const discovered: Directive[] = [];
  for (const reading of readings) {
    const current = reading.clue;
    if (!current) continue;
    const previousClue = previous.find((entry) => entry.id === reading.id)?.clue ?? null;
    if (!isFreshClue(current, previousClue)) continue;
    const target = otherPost(reading.id, guards);
    if (!target) continue;
    const duplicate = directives.some((directive) => directive.status === "pending"
      && directive.origin === reading.id && directive.source === current.source
      && sameCell(directive.cell, current.cell));
    if (duplicate) continue;
    discovered.push({
      id: `${reading.id}-${current.source}-${turn}-${current.cell.x}.${current.cell.y}`,
      origin: reading.id,
      target,
      cell: { x: current.cell.x, y: current.cell.y },
      source: current.source,
      issuedAt: turn,
      position: reading.id,
      trail: [reading.id],
      path: [reading.id],
      status: "pending",
      deliveredAt: null,
      adoptedAt: null
    });
  }
  return discovered;
}
