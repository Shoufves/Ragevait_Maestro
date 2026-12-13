<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
import {ArrowRight,Hand,Settings,Sparkles} from 'lucide-vue-next'
import type {GuidedRun} from '../core/guidedRun'
const props=defineProps<{run:GuidedRun;rev:number}>()
const emit=defineEmits<{next:[];skip:[];answer:[number];settings:[]}>()
interface Rect {x:number;y:number;w:number;h:number}
const view=computed(()=>{
  void props.rev
  const r=props.run,s=r.step
  return {check:s.check,id:s.id,ch:s.ch,mode:s.mode,title:s.title,lines:r.text.split('\n').filter(Boolean),target:r.target,notice:r.notice,
    label:s.label??'继续',index:r.index,total:r.steps.length,}
})
const rect=ref<Rect|null>(null)
const pos=ref({left:12,top:12})
const card=ref<HTMLElement>()
const dim=computed(()=>['info','click','recap'].includes(view.value.mode))
const progress=computed(()=>Math.round(view.value.index/(view.value.total-1)*100))
let raf=0, scrolled=''
function find(selector:string) {
  for(const el of document.querySelectorAll<HTMLElement>(selector)) {
    const box=el.getBoundingClientRect()
    if(box.width>0 && box.height>0) return el
  }
  return null
}
function measure() {
  const v=view.value,el=v.target?find(v.target):null
  let next:Rect|null=null
  if(el) {
    const key=v.id+'|'+v.target
    if(key!==scrolled || v.mode==='click' && (el.getBoundingClientRect().bottom<60 || el.getBoundingClientRect().top>window.innerHeight-60)) {
      scrolled=key
      const box=el.getBoundingClientRect()
      if(box.top<160 || box.bottom>window.innerHeight-90) el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
    }
    const boxes=v.target?.includes(',')?Array.from(document.querySelectorAll(v.target),e=>e.getBoundingClientRect()).filter(b=>b.height):[el.getBoundingClientRect()]
    const x=Math.min(...boxes.map(b=>b.left))-6,y=Math.min(...boxes.map(b=>b.top))-6
    next={x:Math.round(x),y:Math.round(y),w:Math.round(Math.max(...boxes.map(b=>b.right))+6-x),h:Math.round(Math.max(...boxes.map(b=>b.bottom))+6-y)}
  } else scrolled=''
  const old=rect.value
  if(next?.x!==old?.x || next?.y!==old?.y || next?.w!==old?.w || next?.h!==old?.h) rect.value=next
}
function place() {
  const el=card.value
  if(!el) return
  const w=document.documentElement.clientWidth,h=window.innerHeight,cw=el.offsetWidth,ch=el.offsetHeight,r=rect.value
  let left=(w-cw)/2,top=(h-ch)/2
  if(r) {
    left=r.x+r.w/2-cw/2
    const below=h-(r.y+r.h),above=r.y
    if(below>=ch+20) top=r.y+r.h+14
    else if(above>=ch+20) top=r.y-ch-14
    else top=r.y+r.h/2<h/2?h-ch-14:14
  }
  left=Math.round(Math.max(12,Math.min(w-cw-12,left)))
  top=Math.round(Math.max(8,Math.min(h-ch-8,top)))
  if(left!==pos.value.left || top!==pos.value.top) pos.value={left,top}
}
function loop() {
  measure(); place()
  raf=requestAnimationFrame(loop)
}
// 高亮和命中区域共用屏幕坐标，滚动后始终能点到真实控件。
const veilStyle=computed(()=>{
  const r=rect.value
  if(!r || !dim.value || view.value.mode!=='click' && view.value.mode!=='info') return undefined
  const x1=r.x+'px',y1=r.y+'px',x2=r.x+r.w+'px',y2=r.y+r.h+'px'
  const clip='polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+x1+' '+y1+','+x1+' '+y2+','+x2+' '+y2+','+x2+' '+y1+','+x1+' '+y1+')'
  return {clipPath:clip}
})
const finger=computed(()=>rect.value?{left:rect.value.x+rect.value.w-16+'px',top:rect.value.y+rect.value.h-12+'px'}:undefined)
let skipTimer:ReturnType<typeof setTimeout>|undefined
const confirming=ref(false)
function skip() {
  if(confirming.value) { emit('skip'); return }
  confirming.value=true
  clearTimeout(skipTimer)
  skipTimer=setTimeout(()=>{confirming.value=false},3000)
}
function key(e:KeyboardEvent) {
  if(e.key==='ArrowRight' && !view.value.check && !e.repeat && ['info','recap'].includes(view.value.mode) && !(e.target instanceof HTMLInputElement) && !document.querySelector('.settings-overlay')) { e.preventDefault(); emit('next') }
}
onMounted(()=>{ raf=requestAnimationFrame(loop); window.addEventListener('keydown',key) })
onBeforeUnmount(()=>{ cancelAnimationFrame(raf); window.removeEventListener('keydown',key); clearTimeout(skipTimer) })
</script>
<template>
  <div class="coach" :data-step="view.id" :data-mode="view.mode">
    <div class="veil" :class="{clear:!dim}" :style="veilStyle"></div>
    <div v-if="rect" class="hole" :class="{click:view.mode==='click'}" :style="{left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'}"></div>
    <Hand v-if="rect && view.mode==='click'" class="finger" :size="30" :style="finger"/>
    <Transition name="card" mode="out-in">
      <section :key="view.id" ref="card" class="card" :class="view.mode" :style="{left:pos.left+'px',top:pos.top+'px'}" role="region" aria-live="polite" aria-label="新手教程">
        <header><span class="chap">{{run.course.name}}课 · {{view.ch+1}}. {{run.course.chapters[view.ch]}}</span><span class="dots" aria-hidden="true"><i v-for="(_,i) in run.course.chapters" :key="i" :class="{on:i<view.ch,now:i===view.ch}"></i></span>
          <button class="coach-settings" title="设置" aria-label="教学设置" @click="emit('settings')"><Settings :size="16"/></button>
        </header>
        <h3><Sparkles v-if="view.mode==='recap'" :size="18"/>{{view.title}}</h3>
        <p v-for="(line,i) in view.lines" :key="i" class="line" :style="{animationDelay:(view.mode==='recap'?i*.18:i*.05)+'s'}">{{line}}</p>
        <p v-if="confirming && run.game.difficulty!=='easy'" class="notice">退出后要从头练。已通过的课不受影响。</p>
        <p v-else-if="view.notice" :key="view.notice" class="notice" role="alert">{{view.notice}}</p>
        <div v-if="view.check" class="answers">
          <button v-for="(option,i) in view.check.options" :key="option" class="outline" :data-answer="i" @click="emit('answer',i)">{{option}}</button>
        </div>
        <footer>
          <span v-if="view.mode==='click'" class="cue"><Hand :size="15"/>照高亮处操作</span>
          <button v-if="!view.check && (view.mode==='info' || view.mode==='recap')" class="primary next" @click="emit('next')">{{view.label}}<ArrowRight :size="16"/></button>
          <button v-if="view.mode!=='recap'" class="text-button skip" :class="{sure:confirming}" @click="skip">{{run.game.difficulty==='easy'?(confirming?'再点一次确认跳过':'跳过教学'):(confirming?'确认退出练习':'退出练习')}}</button>
        </footer>
        <i class="bar" aria-hidden="true"><b :style="{width:progress+'%'}"></b></i>
      </section>
    </Transition>
  </div>
</template>
<style scoped>
.coach {position:fixed;inset:0;z-index:30;pointer-events:none}
.veil {position:absolute;inset:0;background:#10181680;pointer-events:auto;animation:fade .25s}
.veil.clear {background:transparent}
.hole {position:absolute;border-radius:9px;pointer-events:auto;outline:2px solid #ffd45c}
.hole.click {pointer-events:none}
.finger {pointer-events:none}
.card {max-height:calc(100dvh - 16px);overflow-y:auto!important}
.hole::after {content:'';position:absolute;inset:-4px;border-radius:12px;border:2px solid #ffd45c;animation:ring 1.5s ease-out infinite}
.finger {position:absolute;color:#fff;fill:#25332d;filter:drop-shadow(0 2px 3px #0006);animation:tap 1.1s ease-in-out infinite;transition:left .22s,top .22s}
.card {pointer-events:auto;background:#fffefa;border-radius:8px;box-shadow:0 10px 40px #10181655,0 0 0 1px #d8ddd6}
.card {position:fixed;width:min(380px,calc(100% - 24px));padding:15px 16px 18px;display:grid;gap:7px;overflow:hidden}
.card header {display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--accent);font-weight:700}
.coach-settings {margin:-8px -6px -8px 0; padding:9px; color:var(--muted)}
.chap {margin-right:auto}
.dots {display:flex;gap:3px}.dots i {width:7px;height:7px;border-radius:50%;background:var(--line)}.dots .on {background:var(--green)}.dots .now {background:var(--accent);transform:scale(1.25)}
.card h3 {font-size:17px;line-height:1.4;display:flex;align-items:center;gap:6px}
.line {font-size:13.5px;line-height:1.7;white-space:pre-wrap;color:#34403b;animation:rise .35s backwards}
.card.recap {width:min(460px,calc(100% - 24px))}
.card.recap .line {padding:6px 10px;background:#f1f6f1;border-left:3px solid var(--green);border-radius:3px}
.final {display:flex;align-items:baseline;justify-content:space-between;border-block:2px solid var(--ink);padding:8px 0;font-size:13px}
.final b {font:700 28px var(--font-sans);font-variant-numeric:tabular-nums;color:var(--accent)}
.notice {font-size:12.5px;line-height:1.6;padding:7px 10px;background:#fae7e1;color:#a13724;border-radius:5px;animation:shake .35s}
.answers {display:grid;gap:6px}
.answers button {min-height:42px;justify-content:flex-start;text-align:left;white-space:normal}
.card footer {flex-wrap:wrap;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:3px}
.cue {display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#8a5a00;background:#fff3cf;padding:5px 9px;border-radius:5px;animation:pulse 1s infinite alternate}
.next {padding:9px 16px;font-size:14px;margin-left:auto}
.skip {font-size:11px;color:var(--muted);min-height:30px;padding:0 4px;white-space:nowrap}
.skip.sure {color:#a13724;font-weight:700}
.bar {position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--line)}.bar b {display:block;height:100%;background:var(--green);transition:width .4s}
.card-enter-active {animation:pop .3s cubic-bezier(.2,1.3,.4,1)}.card-leave-active {transition:opacity .12s}.card-leave-to {opacity:0}
@keyframes fade {from {opacity:0}}
@keyframes ring {from {opacity:.9;transform:scale(1)} to {opacity:0;transform:scale(1.07,1.3)}}
@keyframes tap {50% {transform:translate(-5px,-7px) scale(.94)}}
@keyframes rise {from {opacity:0;transform:translateY(6px)}}
@keyframes pop {from {opacity:0;transform:translateY(10px) scale(.94)}}
@keyframes pulse {to {opacity:.65}}
@keyframes shake {25% {transform:translateX(-4px)} 75% {transform:translateX(4px)}}
@media(max-width:767px) {
  .card {width:calc(100% - 24px);left:12px!important}
  .line {font-size:13px;line-height:1.62}
}
@media(prefers-reduced-motion:reduce) {
  .hole,.finger,.card,.line,.notice,.cue,.hole.ring::after,.veil {animation:none!important;transition:none!important}
  .card-enter-active {animation:none!important}
}
</style>
