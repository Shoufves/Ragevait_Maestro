<script setup lang="ts">
import { computed, ref } from 'vue'
import { Award, CheckCircle2, Lock } from 'lucide-vue-next'
import { ACHIEVEMENTS, DIFFICULTY_META, type AchievementStore } from '../core/achievements'
import { secrets,secretRoutes } from '../data/secrets'
import { tiers } from '../core/calculator'

const props = defineProps<{ store: AchievementStore }>()
const filter = ref<'all' | 'unlocked' | 'locked'>('all')

const unlockedMap = computed(() => new Map(props.store.unlocked.map((u) => [u.id, u.unlockedAt])))
const unlockedCount = computed(() => unlockedMap.value.size)
const percent = computed(() => Math.round((unlockedCount.value / ACHIEVEMENTS.length) * 100))

const items = computed(() =>
  ACHIEVEMENTS.filter((def) => {
    const has = unlockedMap.value.has(def.id)
    if (filter.value === 'unlocked') return has
    if (filter.value === 'locked') return !has
    return true
  }).map(def=>({
    ...def,...(def.hidden && !unlockedMap.value.has(def.id)?{title:'???',desc:'???'}:{}),
    story:def.hidden && unlockedMap.value.has(def.id)?secrets.find(s=>s.id===def.id):undefined,
  })),
)

function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="achieve-summary">
    <div>
      <small class="muted">已解锁成就</small>
      <div><strong>{{ unlockedCount }}</strong> / {{ ACHIEVEMENTS.length }} <small>({{ percent }}%)</small></div>
    </div>
    <div class="achieve-progress" aria-label="成就进度"><i :style="{ width: percent + '%' }"></i></div>
  </div>

  <div class="board-tabs" role="tablist">
    <button :class="{ active: filter === 'all' }" @click="filter = 'all'">全部 ({{ ACHIEVEMENTS.length }})</button>
    <button :class="{ active: filter === 'unlocked' }" @click="filter = 'unlocked'">已解锁 ({{ unlockedCount }})</button>
    <button :class="{ active: filter === 'locked' }" @click="filter = 'locked'">未解锁 ({{ ACHIEVEMENTS.length - unlockedCount }})</button>
  </div>

  <p v-if="!items.length" class="muted" style="padding: 12px 0;">暂无符合条件的成就。</p>
  <div class="achieve-legend" aria-label="难度说明">
    <span class="achieve-tier common">普通</span>
    <span class="achieve-tier rare">进阶</span>
    <span class="achieve-tier epic">困难</span>
    <span class="achieve-tier legendary">传说</span>
    <span class="achieve-tier secret">隐藏</span>
  </div>
  <div class="achieve-grid">
    <article
      v-for="item in items"
      :key="item.id"
      class="achieve-card"
      :class="[item.hidden?'secret':item.difficulty, unlockedMap.has(item.id) ? 'unlocked' : 'locked']"
    >
      <div class="achieve-icon">
        <Award v-if="unlockedMap.has(item.id)" :size="18" />
        <Lock v-else :size="16" />
      </div>
      <div class="achieve-body">
        <h4>
          <span>{{ item.title }}</span>
          <CheckCircle2 v-if="unlockedMap.has(item.id)" :size="14" style="color: var(--green)" />
          <span v-if="item.hidden" class="achieve-tier secret">隐藏</span>
          <span v-else class="achieve-tier" :class="item.difficulty">{{ DIFFICULTY_META[item.difficulty].label }}</span>
        </h4>
        <p>{{ item.desc }}</p>
        <details v-if="item.story" class="secret-replay">
          <summary>回看原帖</summary>
          <strong>{{item.story.title}}</strong>
          <img :src="'./'+item.story.image" :alt="item.story.imageAlt" loading="lazy">
          <p>{{item.story.intro}}</p>
          <p>{{item.story.first}}</p>
          <p>{{item.story.troll}}</p>
          <details v-for="route in secretRoutes(item.story)" :key="route.tier">
            <summary>{{ tiers[route.tier].label }} · {{route.opener}}</summary>
            <p v-for="(line,i) in route.lines" :key="i"><b>{{ i%2?'你':'楼友' }}</b> {{line}}</p>
          </details>
          <p><b>尾声</b> {{item.story.secret.epilogue}}</p>
        </details>
        <small v-if="unlockedMap.has(item.id)">
          {{ item.category }} · {{ formatDate(unlockedMap.get(item.id)!) }} 解锁
        </small>
        <small v-else style="color: var(--muted)">{{ item.hidden?'隐藏':item.category }} · 未解锁</small>
      </div>
    </article>
  </div>
</template>
