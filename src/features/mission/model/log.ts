import type { GuardPerception, RunEvent } from "@/shared/world";
import type { Objective } from "./objective";
import type { Directive } from "@/features/relay/model/directive";
import type { RelayTransfer } from "@/features/relay/model/resolve";
import { lastValidTurn, sourceLabels } from "@/features/relay/model/directive";

interface Report {
  turn: number;
  before: Objective;
  after: Objective;
  observations: readonly GuardPerception[];
  /** 仅本轮由守卫自身直接观察而转入调查的守卫。 */
  identified: readonly string[];
  discovered?: readonly Directive[];
  transfers?: readonly RelayTransfer[];
  expired?: readonly string[];
}

export const initialEvent: RunEvent = { turn: 0, tone: "neutral", text: "已进入静默档案馆" };

export function describeTurn({ turn, before, after, observations, identified,
  discovered = [], transfers = [], expired = [] }: Report): RunEvent[] {
  const entries: RunEvent[] = [];
  if (before.securedAt === null && after.securedAt !== null) entries.push({ turn, tone: "objective", text: "已取得档案核心" });
  if (after.phase === "caught") entries.push({ turn, tone: "alert", text: "玩家已被截获" });
  if (after.phase === "escaped") entries.push({ turn, tone: "objective", text: "档案核心已撤离" });

  for (const observation of observations) {
    if (!identified.includes(observation.id)) continue;
    const detail = observation.sawPlayer ? "观察到移动" : "听见脚步";
    entries.push({ turn, tone: "alert", text: `守卫 ${observation.id} ${detail}，就地转入调查` });
  }

  for (const directive of discovered) {
    entries.push({
      turn, tone: "neutral",
      text: `守卫 ${directive.origin} 把${sourceLabels[directive.source]}口令发往 ${directive.target}（有效至第 ${lastValidTurn(directive.issuedAt)} 回合）`
    });
  }

  for (const transfer of transfers) {
    const tone = transfer.outcome === "adopted" ? "alert" : "neutral";
    entries.push({ turn, tone, text: transfer.note });
  }

  if (expired.length) {
    entries.push({ turn, tone: "neutral", text: `${expired.length} 条口令超出三轮时效，未及接手` });
  }
  return entries;
}
