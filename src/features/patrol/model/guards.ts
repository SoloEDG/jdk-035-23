import type { Cell, Direction } from "@/shared/grid";
import type { ClueSource, GuardBriefing, GuardMode, GuardRoute, Level } from "@/shared/world";

export interface Guard {
  readonly route: GuardRoute;
  readonly cell: Cell;
  readonly facing: Direction;
  readonly mode: GuardMode;
  readonly nextPoint: number;
  readonly target: Cell | null;
  readonly searchLeft: number;
  /** 守卫当前采信的调查情报（自己发现或经传讯柱接手）。 */
  readonly briefing: GuardBriefing | null;
}

export const modeLabels: Record<GuardMode, string> = {
  patrol: "巡逻", investigate: "调查", search: "搜索", return: "返回"
};

const sourceRank: Record<ClueSource, number> = { sound: 0, sight: 1 };

/**
 * 较新的情报优先；同轮则目击优先。完全相同的新旧程度保留已收到的那条，
 * 以免“已经收到的信息”被同轮重复覆盖。
 */
export function briefingSupersedes(candidate: GuardBriefing, current: GuardBriefing | null) {
  if (!current) return true;
  if (candidate.issuedAt !== current.issuedAt) return candidate.issuedAt > current.issuedAt;
  return sourceRank[candidate.source] > sourceRank[current.source];
}

export function applyBriefing(guard: Guard, briefing: GuardBriefing): Guard {
  return { ...guard, mode: "investigate", target: briefing.cell, searchLeft: 0, briefing };
}

export function createGuards(level: Level): Guard[] {
  return level.routes.map((route) => ({
    route,
    cell: route.points[0],
    facing: route.facing,
    mode: "patrol",
    nextPoint: 1 % route.points.length,
    target: null,
    searchLeft: 0,
    briefing: null
  }));
}
