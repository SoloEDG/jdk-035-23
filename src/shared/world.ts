import type { Cell, Direction } from "./grid";

export type Terrain = "floor" | "wall" | "shelf" | "metal" | "mat" | "relay";

export interface GuardRoute {
  readonly id: string;
  readonly label: string;
  readonly facing: Direction;
  readonly points: readonly Cell[];
}

export interface SignalPillar {
  readonly id: string;
  readonly label: string;
  readonly cell: Cell;
}

export interface Level {
  readonly name: string;
  readonly columns: number;
  readonly rows: number;
  readonly tiles: readonly Terrain[];
  readonly start: Cell;
  readonly objective: Cell;
  readonly exit: Cell;
  readonly routes: readonly GuardRoute[];
  readonly pillars: readonly SignalPillar[];
}

export type Stance = "crouch" | "walk" | "dash";
export type Command = { type: "move"; direction: Direction } | { type: "wait" };
export type GuardMode = "patrol" | "investigate" | "search" | "return";

export type ClueSource = "sight" | "sound";

export interface Clue {
  readonly cell: Cell;
  readonly source: ClueSource;
}

/** 守卫已接下的最新情报；较新的目击会覆盖较旧的听声。 */
export interface GuardBriefing {
  readonly directiveId: string;
  readonly from: string;
  readonly cell: Cell;
  readonly source: ClueSource;
  readonly issuedAt: number;
}

export interface Footstep {
  readonly cell: Cell;
  readonly volume: number;
}

export interface GuardPerception {
  readonly id: string;
  readonly points: number;
  readonly sawPlayer: boolean;
  readonly heard: number;
  readonly clue: Clue | null;
}

export type MissionPhase = "retrieve" | "extract" | "escaped" | "caught";

export interface RunEvent {
  readonly turn: number;
  readonly tone: "neutral" | "alert" | "objective";
  readonly text: string;
}
