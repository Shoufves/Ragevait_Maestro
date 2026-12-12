<script setup lang="ts">
import { computed, ref } from 'vue'
import { Trash2, Trophy } from 'lucide-vue-next'
import { clearPlayerLeaderboard, getCombinedLeaderboard } from '../core/leaderboard'
import { modes, preference, type Difficulty } from '../core/difficulty'
import { avatarUrl } from '../utils/profile'

const props = defineProps<{ rev: number; difficulty?:Difficulty }>()
const selected=ref<Difficulty>(props.difficulty??preference())
const scope = ref<'all' | 'mine'>('all')
const localRev = ref(0)
const confirming = ref(false)

const entries = computed(() => {
  void props.rev
  void localRev.value
  return getCombinedLeaderboard(scope.value === 'all',selected.value)
})

const myBest = computed(() => {
  void props.rev
  void localRev.value
  return getCombinedLeaderboard(false,selected.value)[0]?.score ?? 0
})

function fmt(n: number) {
  return n.toLocaleString('zh-CN')
}

function durationText(ms: number) {
  const sec = Math.floor(ms / 1000)
  return `${Math.floor(sec / 60)}分${String(sec % 60).padStart(2, '0')}秒`
}

function handleClear() {
  if (!confirming.value) {
    confirming.value = true
    return
  }
  clearPlayerLeaderboard()
  confirming.value = false
  localRev.value++
}
</script>

<template>
  <div class="difficulty" role="group" aria-label="战绩难度">
    <button v-for="(mode,key) in modes" :key="key" :aria-pressed="selected===key" @click="selected=key">{{mode.name}}</button>
  </div>
  <div class="board-tabs" role="tablist">
    <button :class="{ active: scope === 'all' }" @click="scope = 'all'">全网总榜（含大V）</button>
    <button :class="{ active: scope === 'mine' }" @click="scope = 'mine'">我的历史战绩</button>
  </div>

  <p v-if="!entries.length" class="muted" style="padding: 16px 0;">
    还没有已结算的战绩，打完一局后会自动登上排行榜！
  </p>

  <ol v-else class="leader-list">
    <li v-for="(row, idx) in entries" :key="row.id" class="leader-row" :class="{ me: row.isPlayer }">
      <span class="leader-pos">{{ idx + 1 }}</span>
      <img :src="row.photo || avatarUrl(row.avatar)" alt="" loading="lazy" decoding="async" />
      <div class="leader-info">
        <b>
          <span class="leader-name">{{ row.name }}</span>
          <span v-if="row.isPlayer" class="me">你</span>
          <span v-else class="npc-grade classic">NPC大V</span>
        </b>
        <small class="leader-meta">@{{ row.handle }} · {{ row.rankName }} · {{ durationText(row.durationMs) }}</small>
        <small v-if="row.bestReply" class="leader-quote">神评：{{ row.bestReply.text }}</small>
      </div>
      <div class="leader-score">
        <strong>{{ fmt(row.score) }}</strong>
        <small>{{ row.ending === 'retired' ? '主动收工' : row.ending === 'banned' ? '封号结算' : '退网结算' }}</small>
      </div>
    </li>
  </ol>

  <div class="leader-foot">
    <span><Trophy :size="14" style="vertical-align: -2px" /> 个人最高分：<b>{{ fmt(myBest) }}</b></span>
    <button v-if="getCombinedLeaderboard(false).length" class="text-button" @click="handleClear">
      <Trash2 :size="13" /> {{ confirming ? '确认清空所有难度？' : '清空所有难度战绩' }}
    </button>
  </div>
</template>
