<script setup lang="ts">
import { RadioTower, Route } from "lucide-vue-next";
import { computed } from "vue";
import { lastValidTurn, sourceLabels, type Directive } from "../model/directive";
import type { RelayTurn } from "../model/resolve";

const props = defineProps<{
  turn: number;
  directives: readonly Directive[];
  latest: RelayTurn | null;
}>();

const statusLabels = {
  pending: "在途", adopted: "已接手", rejected: "被否决", expired: "已过期"
} as const;

const active = computed(() => props.directives
  .filter((directive) => directive.status !== "pending" || lastValidTurn(directive.issuedAt) >= props.turn)
  .slice(-7)
  .reverse());

const latestTransfers = computed(() => props.latest?.transfers.slice().reverse() ?? []);

function remaining(directive: Directive) {
  return Math.max(0, lastValidTurn(directive.issuedAt) - props.turn);
}

function pathText(directive: Directive) {
  return directive.trail.join(" → ");
}

function planText(path: readonly string[]) {
  return path.join(" → ");
}
</script>

<template>
  <section class="status-section relay-section" aria-labelledby="relay-heading">
    <div class="section-heading">
      <h2 id="relay-heading">传讯中继</h2>
      <span class="relay-count"><RadioTower :size="14" />{{ active.length }}</span>
    </div>
    <p v-if="!active.length" class="relay-empty">尚未发出任何口令</p>
    <ol class="directive-list">
      <li v-for="directive in active" :key="directive.id" :class="directive.status">
        <div class="directive-head">
          <span class="directive-route">
            <Route :size="12" />{{ directive.origin }}<template v-if="directive.source === 'sight'"> 目击</template><template v-else> 听声</template>
            → {{ directive.target }}
          </span>
          <span class="directive-status">{{ statusLabels[directive.status] }}</span>
        </div>
        <div class="directive-path">{{ pathText(directive) }}</div>
        <div class="directive-meta">
          <span>第 {{ directive.issuedAt }} 回合{{ sourceLabels[directive.source] }} · 源 ({{ directive.cell.x }},{{ directive.cell.y }})</span>
          <span v-if="directive.status === 'pending'">余 {{ remaining(directive) }} 回合</span>
          <span v-else-if="directive.status === 'adopted'">第 {{ directive.adoptedAt }} 回合接手</span>
          <span v-else-if="directive.status === 'rejected'">较新情报在位</span>
          <span v-else>未及接手</span>
        </div>
      </li>
    </ol>

    <template v-if="latest">
      <h3 class="relay-subheading">本轮路由</h3>
      <ul class="plan-list">
        <li v-for="plan in latest.plans" :key="plan.directiveId" :class="{ unreachable: !plan.reachable }">
          <span class="plan-route">{{ plan.origin }} → {{ plan.target }}</span>
          <span class="plan-path">{{ planText(plan.path) }}</span>
          <span v-if="!plan.reachable" class="plan-flag">链路中断</span>
        </li>
        <li v-if="!latest.plans.length" class="plan-idle">本轮无在途口令</li>
      </ul>

      <h3 class="relay-subheading">交接</h3>
      <ul class="transfer-list">
        <li v-for="(transfer, index) in latestTransfers" :key="`${transfer.directiveId}:${index}`" :class="transfer.outcome">
          <span class="transfer-outcome">{{ transfer.outcome === 'adopted' ? '接手' : transfer.outcome === 'relay' ? '转发' : transfer.outcome === 'queued' ? '排队' : '否决' }}</span>
          <span>{{ transfer.from }} → {{ transfer.to }}</span>
          <span class="transfer-note">{{ transfer.note }}</span>
        </li>
        <li v-if="!latestTransfers.length" class="plan-idle">本轮无交接</li>
      </ul>

      <p v-if="latest.expired.length" class="relay-expired">第 {{ latest.turn }} 回合有 {{ latest.expired.length }} 条口令过期</p>
    </template>
  </section>
</template>
