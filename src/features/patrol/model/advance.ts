import { cellKey, facingBetween, sameCell, type Direction } from "@/shared/grid";
import type { GuardPerception, Level } from "@/shared/world";
import type { Guard } from "./guards";
import { nextStep } from "../lib/path";

const sweep: readonly Direction[] = ["north", "east", "south", "west"];

function advanceOne(level: Level, guard: Guard, occupied: Set<string>): Guard {
  if (guard.mode === "search") {
    const facing = sweep[(sweep.indexOf(guard.facing) + 1) % sweep.length];
    if (guard.searchLeft > 1) return { ...guard, facing, searchLeft: guard.searchLeft - 1 };
    return { ...guard, mode: "return", facing, target: null, searchLeft: 0 };
  }
  const patrolling = guard.mode === "patrol";
  const investigating = guard.mode === "investigate";
  const destination = (investigating ? guard.target : guard.route.points[guard.nextPoint]) ?? guard.cell;
  const cell = nextStep(level, guard.cell, destination, occupied);
  const facing = sameCell(guard.cell, cell) ? guard.facing : facingBetween(guard.cell, cell);
  if (!sameCell(cell, destination)) return { ...guard, cell, facing };
  if (investigating) return { ...guard, cell, facing, mode: "search", searchLeft: 2 };
  return { ...guard, cell, facing, mode: "patrol", nextPoint: (guard.nextPoint + 1) % guard.route.points.length,
    target: patrolling ? guard.target : null };
}

export function advanceGuards(level: Level, guards: readonly Guard[]): Guard[] {
  const occupied = new Set(guards.map((guard) => cellKey(guard.cell)));
  return guards.map((guard) => {
    occupied.delete(cellKey(guard.cell));
    const moved = advanceOne(level, guard, occupied);
    occupied.add(cellKey(moved.cell));
    return moved;
  });
}

/**
 * 守卫自身感知到线索时立刻转入调查，并把这条感知记为自己的当前情报；
 * 中继交接会在同一轮稍后按新旧程度决定是否覆盖它。
 */
export function respondToClues(guards: readonly Guard[], readings: readonly GuardPerception[], turn: number): Guard[] {
  return guards.map((guard) => {
    const clue = readings.find((reading) => reading.id === guard.route.id)?.clue;
    if (!clue) return guard;
    if (guard.mode === "search" && sameCell(guard.cell, clue.cell)) return guard;
    const briefing = {
      directiveId: `${guard.route.id}-direct-${turn}`,
      from: guard.route.id,
      cell: clue.cell,
      source: clue.source,
      issuedAt: turn
    };
    return { ...guard, mode: "investigate", target: clue.cell, searchLeft: 0, briefing };
  });
}
