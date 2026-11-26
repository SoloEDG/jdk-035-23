<script setup lang="ts">
import { computed } from "vue";
import { ChevronUp, Cpu, Flag, Radio, RadioTower, ScanLine } from "lucide-vue-next";
import { cellKey, sameCell, type Cell, type Direction } from "@/shared/grid";
import type { GuardMode, Level } from "@/shared/world";

interface RelayPath {
  id: string;
  path: readonly string[];
  reachable: boolean;
}

const props = defineProps<{
  level: Level;
  player: { cell: Cell; facing: Direction };
  guards: readonly { id: string; cell: Cell; facing: Direction; mode: GuardMode; target: Cell | null }[];
  visibility: Set<string>;
  secured: boolean;
  relayPaths?: readonly RelayPath[];
}>();

const facingAngle: Record<Direction, number> = { north: 0, east: 90, south: 180, west: 270 };

const nodeCells = computed(() => {
  const nodes = new Map<string, Cell>();
  for (const guard of props.guards) nodes.set(guard.id, guard.cell);
  for (const pillar of props.level.pillars) nodes.set(pillar.id, pillar.cell);
  return nodes;
});

const relayCells = computed(() => {
  const marked = new Map<string, Set<string>>();
  for (const relay of props.relayPaths ?? []) {
    if (!relay.reachable || relay.path.length < 2) continue;
    for (const node of relay.path) {
      const cell = nodeCells.value.get(node);
      if (!cell) continue;
      const key = cellKey(cell);
      const ids = marked.get(key) ?? new Set<string>();
      ids.add(relay.id);
      marked.set(key, ids);
    }
  }
  return marked;
});

const cells = computed(() => props.level.tiles.map((tile, i) => {
  const cell = { x: i % props.level.columns, y: Math.floor(i / props.level.columns) };
  const key = cellKey(cell);
  const relay = relayCells.value.get(key);
  return {
    key, tile, guard: props.guards.find((guard) => sameCell(guard.cell, cell)),
    signal: props.guards.some((guard) => guard.target && sameCell(guard.target, cell)),
    visible: props.visibility.has(key),
    player: sameCell(props.player.cell, cell),
    objective: !props.secured && sameCell(props.level.objective, cell),
    exit: sameCell(props.level.exit, cell),
    relay: relay ? [...relay] : null,
    pillar: props.level.pillars.find((pillar) => sameCell(pillar.cell, cell)) ?? null
  };
}));
</script>

<template>
  <div class="map-frame">
    <div class="map-ruler map-ruler-x" aria-hidden="true">
      <span v-for="column in level.columns" :key="column">{{ String(column).padStart(2, '0') }}</span>
    </div>
    <div class="map-ruler map-ruler-y" aria-hidden="true">
      <span v-for="row in level.rows" :key="row">{{ String.fromCharCode(64 + row) }}</span>
    </div>
    <div class="map-grid" :style="{ '--columns': level.columns }" role="img" :aria-label="`行动地图，玩家位于 ${String.fromCharCode(65 + player.cell.y)}${player.cell.x + 1}`">
      <div v-for="cell in cells" :key="cell.key" class="tile" :class="[cell.tile, { 'in-sight': cell.visible, relay: cell.relay?.length }]"
        :data-cell="cell.key" :data-terrain="cell.tile" :data-visible="cell.visible || undefined"
        :data-relay="cell.relay ? cell.relay.join(' ') : undefined">
        <i v-if="cell.tile === 'shelf'" class="shelf-lines" aria-hidden="true" />
        <ScanLine v-if="cell.exit" class="tile-icon exit-marker" :class="{ ready: secured }" />
        <Flag v-if="cell.exit" class="tile-icon exit-flag" :class="{ ready: secured }" />
        <Cpu v-if="cell.objective" class="tile-icon objective-marker" />
        <Radio v-if="cell.signal" class="tile-icon clue-marker" />
        <RadioTower v-if="cell.pillar" class="tile-icon pillar-marker" :data-pillar="cell.pillar.id"
          :aria-label="cell.pillar.label" />
        <div v-if="cell.guard" class="unit guard" :class="cell.guard.mode" :data-guard="cell.guard.id"
          :style="{ '--facing': `${facingAngle[cell.guard.facing]}deg` }">
          <ChevronUp class="indicator" aria-hidden="true" /><span>{{ cell.guard.id }}</span>
        </div>
        <div v-if="cell.player" class="unit player" :style="{ '--facing': `${facingAngle[player.facing]}deg` }" data-player>
          <ChevronUp class="indicator" aria-hidden="true" /><span />
        </div>
      </div>
    </div>
  </div>
</template>
