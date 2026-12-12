import { expect,it } from 'vitest'
import { Game } from '../src/core/gameStore'
import { interactive } from '../src/core/posts'
import { topics } from '../src/data/schema'

function sample(pace:'v051'|'current') {
  const rows=[]
  for(const topic of topics) for(let seed=1;seed<=64;seed++) {
    const g=new Game(seed,undefined,pace),p=g.posts.find(p=>p.story.category===topic)!
    g.enter(p)
    const initial=p.comments.length
    let heatCap=0,angerCap=0
    while(g.now<60000 && !g.ending) {
      if(g.warning) {g.acknowledge();continue}
      g.clock.advance(100)
      if(g.ending || g.warning || g.now%5000 || g.now>=60000) continue
      const tier=g.red?'red_focus':g.sentCount%3===0?'aggressive':'classic'
      const target=p.comments.find(c=>interactive(c.actor)) ?? p.composer
      g.reply(target,tier,g.choices(target).find(o=>o.tier===tier)!.text)
      if(p.heat===100 && !heatCap) heatCap=g.sentCount
      if(p.anger===100 && !angerCap) angerCap=g.sentCount
    }
    rows.push({floors:p.comments.slice(initial).filter(c=>c.author==='npc').length,heatCap,angerCap})
  }
  const median=(ns:number[])=>ns.sort((a,b)=>a-b)[Math.floor(ns.length/2)]
  return {n:rows.length,floors:median(rows.map(r=>r.floors)),heatFull:rows.filter(r=>r.heatCap).length,
    angerFull:rows.filter(r=>r.angerCap).length,heatFirst:median(rows.flatMap(r=>r.heatCap?[r.heatCap]:[])),
    angerFirst:median(rows.flatMap(r=>r.angerCap?[r.angerCap]:[]))}
}
it('同一批玩家每五秒接楼，比较一分钟内的信息量和两项指标饱和情况',()=>{
  const before=sample('v051'),after=sample('current')
  console.log('阅读节奏',JSON.stringify({before,after}))
  expect(before.n).toBe(320)
  expect(after.floors).toBeLessThanOrEqual(12)
  expect(after.heatFull).toBeLessThan(before.heatFull/3)
  expect(after.angerFull).toBeLessThan(before.angerFull/3)
},30000)

it('同热度下攻击性只改变强攻风险，串度收益封顶；接热度每位发言人只触发一次',()=>{
  const g=new Game(1,()=>.99),p=g.posts[0]
  g.enter(p)
  p.heat=60;p.anger=40;p.chaos=140
  const target=p.comments.find(c=>c.actor && !c.actor.pro)!
  const calm=g.forecast(p,target,'aggressive')
  p.anger=80;p.chaos=1200
  const angry=g.forecast(p,target,'aggressive')
  expect(angry.points).toBe(calm.points)
  expect(angry.risk).toBeGreaterThan(calm.risk)
  expect(g.forecast(p,target,'classic').catchOn).toBe(false)
  p.anger=60
  const first=g.forecast(p,target,'classic')
  expect(first.catchOn).toBe(true)
  g.reply(target,'classic','看过这一段')
  expect(g.coins).toBe(first.points)
  expect(g.forecast(p,target,'classic').catchOn).toBe(false)
  expect(g.forecast(p,p.comments.find(c=>c.actor && c.actor!==target.actor)!,'classic').catchOn).toBe(true)
})

it('高压温和收场兑现预览，面板或退帖重进不能重刷 18 秒的冷却',()=>{
  const g=new Game(1,()=>.99),p=g.posts[0]
  g.enter(p);p.anger=64;g.carnival=35
  const target=p.comments[0], preview=g.forecast(p,target,'mild')
  expect([preview.deescalate,preview.risk,preview.angerDelta]).toEqual([true,-5,-6])
  g.reply(target,'mild','先听完。')
  expect([p.anger,g.carnival]).toEqual([58,30])
  g.leave();g.enter(p)
  g.clock.pauses.add('reply');g.clock.advance(18000);g.clock.resume('reply')
  expect(g.forecast(p,target,'mild').deescalate).toBe(false)
  g.clock.advance(17000);p.anger=60
  expect(g.forecast(p,target,'mild').deescalate).toBe(true)
})
