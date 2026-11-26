import { sameCell } from "@/shared/grid";
import type { Command, GuardPerception, RunEvent } from "@/shared/world";
import { archive } from "@/features/map";
import { createActor, resolveCommand, stances, type Actor } from "@/features/player";
import { advanceGuards, createGuards, respondToClues, type Guard } from "@/features/patrol";
import { measure } from "@/features/alert";
import { describeTurn, initialEvent, markObjective, type Objective } from "@/features/mission";
import { discoverDirectives } from "@/features/relay/model/directive";
import { resolveRelay } from "@/features/relay/model/resolve";
import type { Directive } from "@/features/relay/model/directive";
import type { RelayTurn } from "@/features/relay/model/resolve";

export interface Session {
  readonly turn: number;
  readonly actor: Actor;
  readonly guards: readonly Guard[];
  readonly readings: readonly GuardPerception[];
  readonly objective: Objective;
  readonly log: readonly RunEvent[];
  /** 仍在途与已结案的口令，按发现顺序。 */
  readonly directives: readonly Directive[];
  /** 每轮的中继快照，最新在末尾。 */
  readonly relay: readonly RelayTurn[];
}

export function startSession(): Session {
  return {
    turn: 0,
    actor: createActor(archive.start),
    guards: createGuards(archive),
    readings: [],
    objective: { phase: "retrieve", securedAt: null },
    log: [initialEvent],
    directives: [],
    relay: []
  };
}

export function applyCommand(session: Session, command: Command): Session {
  if (session.objective.phase === "escaped" || session.objective.phase === "caught") return session;
  const movement = resolveCommand(archive, session.actor, command, session.guards.map((guard) => guard.cell));
  if (!movement) return session;

  const turn = session.turn + 1;
  const contactBefore = session.guards.some((guard) => sameCell(guard.cell, movement.actor.cell));
  const moved = contactBefore ? session.guards : advanceGuards(archive, session.guards);
  const sensors = moved.map((guard) => ({ id: guard.route.id, cell: guard.cell, facing: guard.facing }));
  const trace = movement.crossed.length ? movement.crossed : [movement.actor.cell];
  const readings = measure(archive, sensors, trace, movement.footsteps, session.readings, stances[movement.actor.stance].sightGain);

  // 先让守卫消化自身感知，再由中继在本轮把口令推进一跳。
  const perceived = respondToClues(moved, readings, turn);
  const identified = perceived
    .filter((guard, index) => guard.mode === "investigate" && moved[index].mode !== "investigate")
    .map((guard) => guard.route.id);
  const discovered = discoverDirectives(perceived, readings, session.readings, session.directives, turn);
  const resolution = resolveRelay(archive, perceived, [...session.directives, ...discovered], turn);
  const guards = resolution.guards;

  const caught = contactBefore || moved.some((guard) => sameCell(guard.cell, movement.actor.cell))
    || readings.some((reading) => reading.points >= 100);
  const objective = markObjective(archive, session.objective, trace, caught, turn);
  const log = describeTurn({
    turn, before: session.objective, after: objective, observations: readings, identified,
    discovered, transfers: resolution.turn.transfers, expired: resolution.turn.expired
  });
  return {
    turn,
    actor: movement.actor,
    guards,
    readings,
    objective,
    log: [...session.log, ...log].slice(-24),
    directives: resolution.directives,
    relay: [...session.relay, resolution.turn].slice(-12)
  };
}
