import { onUnmounted, provide, shallowRef, watch, type InjectionKey, type ShallowRef } from 'vue'
import type { Game } from '../core/gameStore'
import type { Cue } from './sound'
import { signed } from '../core/roomTempo'

function stats(g:Game) {
  return { mood:g.mood, carnival:g.carnival, marks:g.marks, coins:g.coins, score:g.score,
    practice:g.practice, heat:g.current?.heat??0, anger:g.current?.anger??0, chaos:g.current?.chaos??0 }
}
export type Stat=keyof ReturnType<typeof stats>
interface Pop { id:number; stat:Stat; delta:number; harmful:boolean; subtle:boolean }
export const popKey:InjectionKey<ShallowRef<Pop[]>>=Symbol('stat changes')
const roomStats:Stat[]=['anger','heat','chaos']
const risks:Stat[]=['carnival','marks','anger']

export function useStatFeedback(game:ShallowRef<Game|null>,sound:(cue:Cue)=>void) {
  const pops=shallowRef<Pop[]>([])
  const cause=shallowRef('')
  provide(popKey,pops)
  let last:ReturnType<typeof stats>|undefined
  let room:Game['current']=null
  let cursor=0,serial=0,lastImpact=-Infinity,lastCue=-Infinity
  let clearCause:ReturnType<typeof setTimeout>
  const timers=new Set<ReturnType<typeof setTimeout>>()
  function reset() {
    clearTimeout(clearCause)
    for(const timer of timers) clearTimeout(timer)
    timers.clear()
    cause.value=''
    pops.value=[]
    lastImpact=lastCue=-Infinity
  }
  onUnmounted(reset)
  watch(game,(g,old)=>{
    if(!g || g!==old || g.ending || !last) {
      reset()
      last=g?stats(g):undefined
      room=g?.current??null
      cursor=g?.moodEvents.at(-1)?.id??0
      return
    }
    const now=stats(g)
    const batch:Pop[]=[]
    const add=(stat:Stat,delta:number,subtle=false)=>{
      if(!delta) return
      const harmful=risks.includes(stat)?delta>0:delta<0
      batch.push({id:++serial,stat,delta,harmful,subtle})
    }
    const events=g.moodEvents.filter(e=>e.id>cursor)
    cursor=events.at(-1)?.id??cursor
    const active=events.filter(e=>!e.passive)
    // Separate lanes for gains and losses even if the net change is zero.
    const healed=events.reduce((n,e)=>n+Math.max(e.amount,0),0)
    const lost=events.reduce((n,e)=>n+Math.min(e.amount,0),0)
    add('mood',healed)
    add('mood',lost,!active.some(e=>e.amount<0))
    if(active.length) {
      clearTimeout(clearCause)
      cause.value=active.map(e=>e.reason+' '+signed(e.amount)).join(' · ')
      clearCause=setTimeout(()=>{cause.value=''},2400)
    }
    if(room!==g.current) pops.value=pops.value.filter(p=>!roomStats.includes(p.stat))
    for(const stat of Object.keys(now) as Stat[]) {
      if(stat==='mood' || (roomStats.includes(stat) && room!==g.current)) continue
      const delta=now[stat]-last[stat]
      add(stat,delta,roomStats.includes(stat) || (stat==='carnival' && delta===-3))
    }
    const danger=now.marks>last.marks || now.carnival-last.carnival>=12
    const bigScore=now.score-last.score>=300
    last=now
    room=g.current
    if(!batch.length) return
    const live=pops.value.filter(p=>!batch.some(b=>b.stat===p.stat && b.harmful===p.harmful))
    pops.value=[...live,...batch]
    const timer=setTimeout(()=>{
      pops.value=pops.value.filter(p=>!batch.includes(p))
      timers.delete(timer)
    },1100)
    timers.add(timer)
    const time=performance.now()
    if((healed>=10 || lost<=-6 || danger || bigScore) && time-lastImpact>700 &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      lastImpact=time
      // Move the reading surface, never the fixed composer or the player's touch targets.
      document.querySelector('.stream')?.animate([
        {translate:'0 0'},{translate:'-1.5px 1px'},{translate:'1px -1px'},{translate:'-.5px 0'},{translate:'0 0'}
      ],{duration:180,easing:'ease-out'})
    }
    if(!g.warning && time-lastCue>=300) {
      const cue=danger || active.some(e=>e.amount<0)?'hurt':healed>=10?'recoverBig':healed?'recover':bigScore?'milestone':null
      if(cue) { sound(cue); lastCue=time }
    }
  })
  return cause
}
