<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, ArrowRight, Check, CheckCheck, ChevronLeft, ChevronRight, Flame, RotateCcw, Sparkles } from 'lucide-vue-next'
import { interestTags } from '../data/interests'

const props = defineProps<{ modelValue: string[]; showBack?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [string[]]; back: []; confirm: [] }>()

const selected = computed(() => new Set(props.modelValue))
const allSelected = computed(() => props.modelValue.length === interestTags.length)
const showWarBanner = ref(false)
const scroller = ref<HTMLElement | null>(null)

function toggle(id: string) {
  const next = new Set(props.modelValue)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  emit('update:modelValue', [...next])
}

function pickHot() {
  emit('update:modelValue', interestTags.filter(t => t.hot).map(t => t.id))
}

function selectAll() {
  if (allSelected.value) {
    emit('update:modelValue', [])
    showWarBanner.value = false
    return
  }
  emit('update:modelValue', interestTags.map(t => t.id))
  showWarBanner.value = true
}

function clearAll() {
  emit('update:modelValue', [])
  showWarBanner.value = false
}

function slideBy(dir: -1 | 1) {
  const el=scroller.value
  if(el) el.scrollBy({left:dir*el.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

const tones = ['tone-a', 'tone-b', 'tone-c', 'tone-d', 'tone-e']
</script>

<template>
  <section class="interest-stage">
    <div class="interest-head">
      <div class="ink-rule"><span></span><Sparkles :size="16" /> 个性化信息流</div>
      <h1>选择你感兴趣的内容</h1>
      <p class="lead">点击或左右滑动浏览 {{ interestTags.length }} 个圈子气泡，进局后信息流会优先给你推送这些圈子的热帖。</p>
      <div class="interest-toolbar">
        <span class="picked-count">已选 <b>{{ modelValue.length }}</b> / {{ interestTags.length }} 个话题</span>
        <div class="toolbar-actions">
          <button type="button" class="outline-sm" @click="pickHot"><Flame :size="14" /> 一键选热门</button>
          <button type="button" class="outline-sm" :class="{ checked: allSelected }" @click="selectAll">
            <CheckCheck :size="14" /> {{ allSelected ? '取消全选' : '全选' }}
          </button>
          <button type="button" class="outline-sm" :disabled="!modelValue.length" @click="clearAll"><RotateCcw :size="14" /> 清空</button>
        </div>
      </div>
    </div>

    <div class="carousel-wrap">
      <button type="button" class="nav-arrow left" aria-label="向左滑动" @click="slideBy(-1)">
        <ChevronLeft :size="18" />
      </button>
      <div ref="scroller" class="bubble-scroller" role="group" aria-label="感兴趣的话题气泡">
        <div class="bubble-lanes">
          <button
            v-for="(tag, idx) in interestTags"
            :key="tag.id"
            type="button"
            class="bubble-chip"
            :class="[tones[idx % tones.length], { hot: tag.hot, active: selected.has(tag.id) }]"
            :aria-pressed="selected.has(tag.id)"
            @click="toggle(tag.id)"
          >
            <small class="bubble-group">{{ tag.group.split(' / ')[0] }}</small>
            <span class="bubble-label">{{ tag.label }}</span>
            <span v-if="selected.has(tag.id)" class="bubble-check"><Check :size="13" :stroke-width="3" /></span>
          </button>
        </div>
      </div>
      <button type="button" class="nav-arrow right" aria-label="向右滑动" @click="slideBy(1)">
        <ChevronRight :size="18" />
      </button>
    </div>
    <p class="scroll-hint">← 左右滑动或点击两侧箭头查看更多圈子 →</p>

    <div class="interest-footer">
      <button v-if="showBack" type="button" class="outline-back" @click="$emit('back')">
        <ArrowLeft :size="16" /> 返回账号设置
      </button>
      <button type="button" class="primary launch-feed" @click="$emit('confirm')">
        {{ modelValue.length ? `选好了，进入信息流（${modelValue.length}）` : '先不选，直接进入信息流' }}
        <ArrowRight :size="18" />
      </button>
    </div>

    <Transition name="war-fade">
      <div v-if="showWarBanner" class="war-overlay" role="dialog" aria-modal="true" @click="showWarBanner = false">
        <div class="war-card">
          <span class="war-kicker">ALL TOPICS ENGAGED</span>
          <p class="war-slogan">诸君，我喜欢战争！</p>
          <small class="war-tip">全圈层火力已就绪 · 点击任意位置关闭</small>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.interest-stage {
  max-width: 980px;
  margin: 0 auto;
  padding: 36px 5% 56px;
}
.interest-head h1 {
  font-size: clamp(28px, 4vw, 40px);
  line-height: 1.25;
  margin: 14px 0 8px;
}
.interest-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}
.picked-count {
  font-size: 13px;
  color: var(--muted);
}
.picked-count b {
  color: var(--accent);
  font-size: 16px;
}
.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.outline-sm, .outline-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid #bbc3bb;
  background: white;
  border-radius: 999px;
  padding: 6px 13px;
  font-size: 12px;
  font-weight: 650;
}
.outline-sm.checked {
  border-color: var(--accent);
  color: var(--accent);
  background: #fff4f1;
}
.outline-back {
  border-radius: 5px;
  padding: 12px 18px;
  font-size: 14px;
}
.carousel-wrap {
  position: relative;
  display: flex;
  align-items: center;
  margin-top: 16px;
}
.nav-arrow {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid #cfd6ce;
  background: rgba(255, 255, 255, 0.94);
  display: grid;
  place-items: center;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  z-index: 2;
}
.nav-arrow:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.bubble-scroller {
  flex: 1;
  overflow-x: auto;
  overflow-y: hidden;
  min-width:0;
  overscroll-behavior-x:contain;
  padding: 20px 10px 24px;
  scrollbar-width: thin;
  scrollbar-color: #cfd6ce transparent;
  -webkit-overflow-scrolling: touch;
}
.bubble-lanes {
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(3, minmax(66px, auto));
  gap: 14px 14px;
  width: max-content;
  align-items: center;
}
.scroll-hint {
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  margin: 2px 0 18px;
}
.bubble-chip {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 11px 18px;
  border-radius: 999px;
  border: 1.5px solid #cfd6ce;
  background: #ffffff;
  white-space: nowrap;
  box-shadow: 0 6px 18px rgba(29, 35, 33, 0.05);
  transition: background-color .14s, border-color .14s;
}
.bubble-chip.hot {
  padding: 13px 22px;
}
.bubble-chip.hot .bubble-label {
  font-size: 15px;
}
@media (hover:hover) {
  .bubble-chip:hover {border-color: var(--accent);}
}
.bubble-group {
  font-size: 10px;
  color: var(--muted);
  letter-spacing: 0.02em;
}
.bubble-label {
  font-size: 14px;
  font-weight: 750;
}
.tone-a { background: #fffaf7; }
.tone-b { background: #f6faf6; }
.tone-c { background: #f7f9fc; }
.tone-d { background: #fdf8f4; }
.tone-e { background: #f8f7fb; }

.bubble-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
  box-shadow: 0 10px 24px rgba(188, 61, 34, 0.26);
}
.bubble-chip.active .bubble-group {
  color: rgba(255, 255, 255, 0.82);
}
.bubble-check {
  position: absolute;
  top: -5px;
  right: -3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--green);
  color: white;
  display: grid;
  place-items: center;
  border: 2px solid #fafbf8;
}
.interest-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.launch-feed {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.war-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  background: rgba(16, 12, 14, 0.72);
  backdrop-filter: blur(6px);
  cursor: pointer;
  padding: 20px;
}
.war-card {
  position: relative;
  text-align: center;
  padding: 36px 46px;
  border-radius: 14px;
  background: linear-gradient(145deg, #241114 0%, #3d1418 55%, #1c0f12 100%);
  border: 2px solid #e04f33;
  box-shadow: 0 24px 70px rgba(188, 61, 34, 0.55), inset 0 0 36px rgba(255, 196, 92, 0.14);
  animation: war-slam 0.38s cubic-bezier(0.2, 1.3, 0.4, 1) forwards;
}
.war-kicker {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.24em;
  color: #fbbf24;
  margin-bottom: 10px;
}
.war-slogan {
  margin: 0;
  font-size: clamp(28px, 5vw, 48px);
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #fff6ed;
  text-shadow: 0 4px 22px rgba(239, 68, 68, 0.75);
}
.war-tip {
  display: block;
  margin-top: 14px;
  font-size: 12px;
  color: rgba(255, 240, 230, 0.72);
}
@keyframes war-slam {
  0% { opacity: 0; transform: scale(1.45) rotate(-2deg); }
  70% { opacity: 1; transform: scale(0.96) rotate(0.5deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}
.war-fade-enter-active, .war-fade-leave-active {
  transition: opacity 0.22s ease;
}
.war-fade-enter-from, .war-fade-leave-to {
  opacity: 0;
}
@media (max-width: 640px) {
  .nav-arrow { display: none; }
  .bubble-lanes { grid-template-rows: repeat(3, minmax(58px, auto)); gap: 10px 10px; }
  .bubble-chip { padding: 9px 14px; }
  .bubble-chip.hot { padding: 11px 16px; }
  .launch-feed, .outline-back { width: 100%; justify-content: center; }
  .war-card { padding: 28px 24px; }
}
</style>
