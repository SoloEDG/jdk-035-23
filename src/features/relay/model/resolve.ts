import type { Guard } from "@/features/patrol/model/guards";
import { applyBriefing, briefingSupersedes } from "@/features/patrol/model/guards";
import type { GuardBriefing, Level } from "@/shared/world";
import type { ClueSource } from "@/shared/world";
import type { Directive } from "./directive";
import { lastValidTurn, priority } from "./directive";
import { planRoute, relayNetwork, type RelayNetwork } from "./network";

export interface DirectivePlan {
  readonly directiveId: string;
  readonly origin: string;
  readonly target: string;
  readonly source: ClueSource;
  readonly cell: Directive["cell"];
  readonly issuedAt: number;
  readonly validUntil: number;
  readonly position: string;
  /** 含当前节点的剩余拟送路径；不可达时只有当前节点。 */
  readonly path: readonly string[];
  readonly reachable: boolean;
}

export type TransferOutcome = "relay" | "adopted" | "superseded" | "queued";

export interface RelayTransfer {
  readonly turn: number;
  readonly directiveId: string;
  readonly origin: string;
  readonly target: string;
  readonly from: string;
  readonly to: string;
  readonly path: readonly string[];
  readonly outcome: TransferOutcome;
  readonly note: string;
}

export interface RelayTurn {
  readonly turn: number;
  readonly network: RelayNetwork;
  /** 本轮开始时每条在途口令“能送到”的路径。 */
  readonly plans: readonly DirectivePlan[];
  readonly transfers: readonly RelayTransfer[];
  readonly expired: readonly string[];
  /** 本轮真正被守卫接手的口令 id。 */
  readonly adopted: readonly string[];
}

export interface RelayResolution {
  readonly guards: readonly Guard[];
  readonly directives: readonly Directive[];
  readonly turn: RelayTurn;
}

function plan(directive: Directive, network: RelayNetwork): DirectivePlan {
  // 已途经的节点不可再进：防止链路回摆时沿旧路重复派令。
  const blocked = new Set(directive.trail.filter((node) => node !== directive.position));
  const route = planRoute(network.adjacent, directive.position, directive.target, blocked);
  return {
    directiveId: directive.id,
    origin: directive.origin,
    target: directive.target,
    source: directive.source,
    cell: directive.cell,
    issuedAt: directive.issuedAt,
    validUntil: lastValidTurn(directive.issuedAt),
    position: directive.position,
    path: route ?? [directive.position],
    reachable: route !== null
  };
}

/**
 * 每轮推进一跳，并保证：
 * - 交接双方必须互相可见（由 relayNetwork 的链路保证）；
 * - 每个传讯柱每轮只能沿一个出口转发，多条路线按“先发现、先发出”争用；
 * - 口令自首次发现起算三轮，只有真正被目标守卫接手才算执行；
 * - 链路变化时按当前网络重排未发送的交接，已收到的情报保留原 issuedAt；
 * - 已途经节点不进入新路径，柱回落到旧路时不会重复派令。
 */
export function resolveRelay(level: Level, guards: readonly Guard[],
  directives: readonly Directive[], turn: number): RelayResolution {
  const network = relayNetwork(level, guards);

  const expired: string[] = [];
  let working = directives.map((directive) => {
    if (directive.status !== "pending" || turn <= lastValidTurn(directive.issuedAt)) return directive;
    expired.push(directive.id);
    return { ...directive, status: "expired" as const };
  });

  const planned = working
    .filter((directive) => directive.status === "pending")
    .sort(priority)
    .map((directive) => ({ directive, plan: plan(directive, network) }));

  let current = [...guards];
  const usedPillars = new Set<string>();
  const transfers: RelayTransfer[] = [];
  const adopted: string[] = [];

  for (const entry of planned) {
    const index = working.findIndex((directive) => directive.id === entry.directive.id);
    const directive = working[index];
    if (directive.status !== "pending" || entry.plan.path.length <= 1) continue;

    const from = directive.position;
    const to = entry.plan.path[1];
    const fromKind = network.nodes.get(from)?.kind;

    // 柱每轮只放行一个出口；本轮已有更高优先级口令通过，则本路线排队。
    if (fromKind === "pillar" && usedPillars.has(from)) {
      transfers.push({
        turn, directiveId: directive.id, origin: directive.origin, target: directive.target,
        from, to, path: entry.plan.path, outcome: "queued",
        note: `${from} 本轮出口已被占用，路线排队至下一轮`
      });
      continue;
    }

    if (fromKind === "pillar") usedPillars.add(from);
    const trail = [...directive.trail, to];
    const arrived = to === directive.target;

    if (!arrived) {
      const advanced: Directive = { ...directive, position: to, trail, path: entry.plan.path.slice(1) };
      working = working.map((candidate, position) => position === index ? advanced : candidate);
      transfers.push({
        turn, directiveId: directive.id, origin: directive.origin, target: directive.target,
        from, to, path: entry.plan.path, outcome: "relay",
        note: `经 ${to} 继续送往 ${directive.target}`
      });
      continue;
    }

    const receiver = current.find((guard) => guard.route.id === directive.target);
    const briefing: GuardBriefing = {
      directiveId: directive.id, from: directive.origin, cell: directive.cell,
      source: directive.source, issuedAt: directive.issuedAt
    };

    if (!receiver || briefingSupersedes(briefing, receiver.briefing)) {
      current = current.map((guard) => guard.route.id === directive.target
        ? applyBriefing(guard, briefing) : guard);
      working = working.map((candidate, position) => position === index
        ? { ...directive, position: to, trail, path: entry.plan.path.slice(1),
            status: "adopted" as const, deliveredAt: turn, adoptedAt: turn } : candidate);
      adopted.push(directive.id);
      transfers.push({
        turn, directiveId: directive.id, origin: directive.origin, target: directive.target,
        from, to, path: entry.plan.path, outcome: "adopted",
        note: `${to} 接下 ${directive.origin} 的${directive.source === "sight" ? "目击" : "听声"}口令并转入调查`
      });
    } else {
      working = working.map((candidate, position) => position === index
        ? { ...directive, position: to, trail, path: entry.plan.path.slice(1),
            status: "rejected" as const, deliveredAt: turn } : candidate);
      transfers.push({
        turn, directiveId: directive.id, origin: directive.origin, target: directive.target,
        from, to, path: entry.plan.path, outcome: "superseded",
        note: `${to} 已持有更新的情报，仍按原调查继续`
      });
    }
  }

  return {
    guards: current,
    directives: working,
    turn: { turn, network, plans: planned.map((entry) => entry.plan), transfers, expired, adopted }
  };
}
