<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { introSound } from '../utils/sound'

const emit = defineEmits<{ done: [] }>()
let timer: ReturnType<typeof setTimeout>
function skip(e: KeyboardEvent) {
  if (['Escape','Enter',' '].includes(e.key)) {
    e.preventDefault()
    emit('done')
  }
}
onMounted(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(() => emit('done'), still ? 850 : 2470)
  window.addEventListener('keydown', skip)
  if (!still) introSound()
})
onUnmounted(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', skip)
})
</script>

<template>
  <button type="button" class="splash" aria-label="带节奏大师，跳过开屏" @click="emit('done')">
    <span class="lockup">
      <span class="impact">
        <i v-for="n in 6" :key="n" aria-hidden="true"></i>
        <img src="/maestro.svg" width="200" height="200" alt="">
      </span>
      <img class="title-art" src="/maestro-title.svg" width="555" height="116" alt="带节奏大师">
      <span class="latin"><i></i>RAGEBAIT MAESTRO<i></i></span>
    </span>
  </button>
</template>

<style scoped>
.splash {
  position:fixed; inset:0; z-index:200; display:grid; place-items:center;
  width:100%; height:100%; overflow:hidden; background:#fafbf8; isolation:isolate;
  animation:out .25s ease-in 2.22s forwards;
}
button.splash:hover,button.splash:active { filter:none; transform:none }
.splash::after,.splash::before {
  content:""; position:absolute; width:57%; height:50%; z-index:-1;
  background:radial-gradient(circle,#15161926 1.4px,transparent 1.6px) 0 0/12px 12px;
  mask-image:linear-gradient(115deg,#000,transparent 64%); transform:skewY(-23deg);
}
.splash::before { top:-19%; left:-5% }
.splash::after { bottom:-19%; right:-5%; transform:rotate(180deg) skewY(-23deg) }
.lockup { display:grid; justify-items:center; width:min(78%,410px,102dvh); gap:14px; transform:translateY(-3%) }
.impact { position:relative; width:50%; aspect-ratio:1 }
.impact img { width:100%; height:auto; animation:pop .57s cubic-bezier(.2,.78,.35,1) both,beat .35s 1.21s ease-out }
.impact i {
  position:absolute; top:50%; left:50%; width:28%; height:8%; background:#17171a;
  clip-path:polygon(0 50%,100% 0,82% 100%); transform-origin:left center;
  transform:rotate(var(--r)) translateX(210%); animation:burst .57s .25s ease-out both;
}
.impact i:nth-child(1) { --r:171deg; background:#ff492c }
.impact i:nth-child(2) { --r:198deg }
.impact i:nth-child(3) { --r:222deg; background:#ffcf31 }
.impact i:nth-child(4) { --r:-7deg }
.impact i:nth-child(5) { --r:15deg; background:#ff492c }
.impact i:nth-child(6) { --r:40deg; background:#ffcf31 }
.title-art { width:100%; height:auto; animation:slam .4s .43s both }
.latin { display:flex; align-items:center; gap:12px; font:900 16px/1 var(--font-sans); transform:skew(-10deg); color:#18191a; animation:reveal .36s .77s both }
.latin i { width:33px; height:9px; transform:skewX(-25deg); background:repeating-linear-gradient(90deg,#ed3d22 0 6px,transparent 6px 10px) }
@keyframes pop {
  0% { transform:translateY(40%) scale(.25) rotate(-22deg); opacity:0 }
  55% { transform:scale(1.14) rotate(6deg); opacity:1 }
  78% { transform:scale(.94) rotate(-3deg) }
}
@keyframes burst {
  from { transform:rotate(var(--r)) translateX(115%) scaleX(.1); opacity:0 }
  42% { opacity:1 }
  to { transform:rotate(var(--r)) translateX(302%) scaleX(.35); opacity:0 }
}
@keyframes slam {
  from { opacity:0; transform:translateX(-18%) skewX(-22deg) scale(1.2) }
  60% { opacity:1; transform:translateX(3%) scale(.97) }
}
@keyframes reveal { from { clip-path:inset(0 50% 0 50%) } to { clip-path:inset(0) } }
@keyframes beat { 40% { transform:rotate(-6deg) scale(1.085) } }
@keyframes out { to { opacity:0 } }
@media(max-width:390px),(max-height:480px) {
  .latin { font-size:13px; gap:8px }
  .latin i { width:22px }
  .lockup { gap:9px }
}
@media(prefers-reduced-motion:reduce) {
  .splash,.splash * { animation:none !important }
  .impact i { display:none }
}
</style>
