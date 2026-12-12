import {it,expect} from 'vitest'
import {Game} from '../src/core/gameStore'
import {interactive} from '../src/core/posts'
import type {Pace} from '../src/core/pacing'

// Same input cadence and purchase policy. Only the number of turns before leaving differs.
function simulate(seed:number,turns:number,pace:Pace) {
  const g=new Game(seed,undefined,pace)
  let entered=0
  while(!g.ending && g.now<900000) {
    if(g.warning) { g.acknowledge(); continue }
    if(!g.current) {
      if(!g.learned.includes(1)) g.buy(1)
      g.clock.advance(6000)
      if(g.ending || g.warning) continue
      const id=g.pinned?.id??g.visibleFeed[1]
      g.enter(g.posts.find(p=>p.id===id)!)
      entered=g.sentCount
      continue
    }
    if(g.current.archived || g.sentCount-entered>=turns) {g.leave();continue}
    g.clock.advance(4000)
    if(g.ending || g.warning || g.current.archived) continue
    const post=g.current
    const target=post.comments.find(c=>c.floorId && !c.answered && g.choices(c).length) ??
      post.comments.find(c=>!c.floorId && interactive(c.actor))
    if(!target) {g.leave();continue}
    g.clock.pauses.add('reply');g.clock.advance(1500);g.clock.resume('reply')
    const menu=g.choices(target)
    const tier=g.red?'red_focus':g.sentCount%3===0?'mild':'classic'
    const line=menu.find(o=>o.tier===tier)!
    expect(g.reply(target,line.tier,line.text)).toBe(true)
  }
  return {buy:g.firstBuyMs,boss:g.firstBossMs,real:g.clock.realPlayMs,effective:g.now,score:g.score,
    exempt:g.exemptNet,settled:g.settledScore,ending:g.ending==='banned'?(g.marks>=3?'marks':'carnival'):g.ending??'limit'}
}
it('128 组同种子比较两版三句退帖与九句留帖，记录终局或15分钟截断',()=>{
  for(const pace of ['trial','current'] as const) for(const turns of [3,9]) {
    const rows=Array.from({length:128},(_,i)=>simulate(i+1,turns,pace))
    const median=(xs:number[])=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]??null
    const count=(cause:string)=>rows.filter(r=>r.ending===cause).length
    const times=(key:'buy'|'boss')=>rows.flatMap(r=>r[key]===null?[]:[r[key]])
    const settled=rows.reduce((n,r)=>n+r.settled,0)
    expect(count('marks')+count('carnival')+count('burnout')+count('limit')).toBe(rows.length)
    expect(times('boss').length).toBeGreaterThan(0)
    expect(settled).toBeGreaterThan(0)
    console.log('完整局',JSON.stringify({pace,turns,n:rows.length,firstBuyCount:times('buy').length,buyMedianMs:median(times('buy')),
      firstBossCount:times('boss').length,bossMedianMs:median(times('boss')),realMedianMs:median(rows.map(r=>r.real)),
      effectiveMedianMs:median(rows.map(r=>r.effective)),scoreMedian:median(rows.map(r=>r.score)),
      exemptPercent:Math.round(100*rows.reduce((n,r)=>n+r.exempt,0)/settled),
      marks:count('marks'),carnival:count('carnival'),burnout:count('burnout'),censored:count('limit')}))
  }
},60000)
