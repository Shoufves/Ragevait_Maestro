<script setup lang="ts">
import { computed, inject } from 'vue'
import { popKey, type Stat } from '../utils/statFeedback'
import { signed } from '../core/roomTempo'
const props=defineProps<{stat:Stat}>()
const pops=inject(popKey)
const visible=computed(()=>pops?.value.filter(p=>p.stat===props.stat))
</script>

<template>
  <i v-for="pop in visible" :key="pop.id" aria-hidden="true" class="stat-change"
    :class="{damage:pop.harmful,subtle:pop.subtle}" :data-stat="stat" :data-delta="signed(pop.delta)"></i>
</template>

<style scoped>
.stat-change {
  position:absolute; top:0; right:-10px; z-index:6; pointer-events:none; white-space:nowrap;
  color:#008450; font-size:15px; line-height:1; font-weight:850; font-style:normal;
  font-variant-numeric:tabular-nums; text-shadow:0 0 3px white,1px 1px 0 white,-1px -1px 0 white;
  animation:lift 1s ease-out both;
}
.stat-change::before {content:attr(data-delta)}
.damage {color:#ca302c; animation-name:arc}
.subtle {font-size:12px;animation-duration:.72s}
.stat-change + .damage {right:23px}
@keyframes lift {
  0% {opacity:0;transform:translate(0,-3px) scale(.65)}
  22% {opacity:1;transform:translate(2px,-13px) scale(1.18)}
  72% {opacity:1;transform:translate(3px,-18px)}
  100% {opacity:0;transform:translate(3px,-24px)}
}
@keyframes arc {
  0% {opacity:0;transform:translate(-8px,-4px) scale(.8)}
  24% {opacity:1;transform:translate(-2px,-15px) scale(1.15)}
  48% {opacity:1;transform:translate(2px,-17px)}
  75% {opacity:1;transform:translate(5px,-12px)}
  100% {opacity:0;transform:translate(7px,3px) scale(.88)}
}
@media(max-width:767px) {
  .stat-change {right:-4px;font-size:13px}
  .subtle {font-size:11px}
  .stat-change + .damage {right:18px}
  .mobile-status>span:last-child .stat-change {right:5px}
}
@media(prefers-reduced-motion:reduce) {
  .stat-change {animation:none;top:-14px}
}
</style>
