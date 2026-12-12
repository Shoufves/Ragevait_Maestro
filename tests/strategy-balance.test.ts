import {expect,it} from 'vitest'
import {Game} from '../src/core/gameStore'
import {interactive} from '../src/core/posts'
import type {Tier} from '../src/core/calculator'
import {topics,type Topic} from '../src/data/schema'
import {skills} from '../src/data/feed'
import {scoreRank} from '../src/core/ranks'

const policies=['快撤','换帖降温','留场','读局','轮换话题快撤','隐蔽观察','热搜冲分','蹲满冷却'] as const
type Policy=typeof policies[number]
function run(seed:number,topic:Topic,policy:Policy,horizon:number) {
  const g=new Game(seed)
  let turns=0, allAt=0, peak=0, firstSpec=0, topicsWon=0, visits=0
  const advance=(ms:number)=>{
    const end=Math.min(horizon,g.now+ms)
    while(g.now<end && !g.ending) {
      if(g.warning) g.acknowledge()
      else g.clock.advance(end-g.now)
    }
    if(g.warning) g.acknowledge()
  }
  while(!g.ending && g.now<horizon) {
    if(!g.current) {
      const order=policy==='隐蔽观察'?[1,2,3,11,4]:policy==='热搜冲分'?[7,8,9,15,4]:policy==='读局'?[4,5,6,13]:[4,1,7,5,6,13,2,3,10,8,9,15]
      for(const id of order) g.buy(id)
      if(g.learned.some(id=>id>=10) && !firstSpec) firstSpec=g.now
      if(skills.filter(s=>s.id<=9).every(s=>g.learned.includes(s.id)) && !allAt) allAt=g.now
      const category=policy==='轮换话题快撤'?topics[(topics.indexOf(topic)+visits)%topics.length]:topic
      const p=(policy==='热搜冲分' && g.pinned) || g.posts.find(p=>g.feed.includes(p.id) && p.story.category===category)!
      visits++
      g.enter(p); turns=0
    }
    const p=g.current!
    advance(policy==='隐蔽观察'?4500:1500)
    if(g.ending || g.now>=horizon) break
    if(p.archived) {g.leave();continue}
    const floors=p.comments.filter(c=>interactive(c.actor))
    const rival=floors.find(c=>c.actor?.pro && !c.actor.healed)
    const npc=floors.find(c=>!c.actor?.pro && !g.brokenActors.has(c.actor!))??floors.find(c=>!c.actor?.pro)??floors[0]
    let target=rival && turns%2===1 && g.available.includes('sarcastic')?rival:npc
    let tier:Tier=g.red?'red_focus':target===rival && g.available.includes('sarcastic')?'sarcastic':'classic'
    if(policy==='留场' || policy==='读局' || policy==='隐蔽观察' || policy==='热搜冲分') {
      target=floors[turns%floors.length]
      tier=g.red?'red_focus':turns%3===0?'aggressive':turns%3===1?'classic':'mild'
    }
    if(policy==='隐蔽观察' && !g.red) {
      target=npc
      if(turns===2) target=floors.find(c=>!c.actor?.pro && !p.visitSpeakers.has(c.actor!))??npc
      tier=turns===2 || g.carnival>45 || p.anger>=55?'mild':p.heat<45 && turns===1?'aggressive':'classic'
      if(g.learned.includes(1) && !g.alt && !p.altBanned) g.switchAlt()
      if(g.learned.includes(2) && p.scanAt) {
        const atRisk=p.locked.find(c=>c.author==='main' && g.review(c.tier,c.text,c.flood)>=.48)
        if(atRisk) g.remove(atRisk)
      }
    }
    if((policy==='读局' || policy==='热搜冲分') && !g.red && !p.boss) {
      const moves=floors.flatMap(c=>g.available.filter(t=>p.discussion.matches(c,t) && !g.forecast(p,c,t).flood).map(t=>({c,t})))
      const best=moves.sort((a,b)=>{
        const utility=(m:typeof a)=>g.forecast(p,m.c,m.t).points-(m.t==='mild' && m.c.actor?.pro?120:0)
        return utility(b)-utility(a)
      })[0]
      if(best) {target=best.c; tier=best.t}
    }
    if(policy==='热搜冲分' && p.boss && !g.red) {
      target=floors.find(c=>c.actor?.pro)??npc
      if(target.actor?.pro && g.learned.includes(9)) {
        g.block(target)
        if(p.archived || !interactive(target.actor)) continue
      }
      tier=turns%3===0?'aggressive':'classic'
    }
    const line=g.choices(target).find(o=>o.tier===tier)!
    if(g.carnival+g.forecast(p,target,tier,line.text).risk>=90) {
      g.leave(); advance(18000);continue
    }
    if(!g.reply(target,tier,line.text)) throw Error('发送失败')
    peak=Math.max(peak,g.carnival)
    if(g.warning) g.acknowledge()
    turns++
    const visitSize=policy==='留场' || policy==='热搜冲分' || policy==='读局'?5:policy==='隐蔽观察'?5:2
    if(!g.ending && (turns>=visitSize || (policy==='读局'||policy==='热搜冲分') && p.discussion.done)) {
      if(p.discussion.done) topicsWon++
      g.leave(); advance(policy==='蹲满冷却'?30500:policy==='换帖降温'?14000:policy==='快撤'||policy==='轮换话题快撤'?6500:11000)
    }
  }
  return {alive:Number(!g.ending),score:g.finalScore,time:g.now/1000,marks:g.marks,allAt:allAt/1000,peak,firstSpec:firstSpec/1000,topicsWon}
}
const median=(xs:number[])=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]
it.each([{first:1,minutes:8},{first:701,minutes:16}])('五话题、八种打法，同种子压力测试 %o',({first,minutes})=>{
  const table=new Map<Policy,{alive:number;score:number;time:number;specN:number;peak:number}>()
  const ranks=new Map<string,number>()
  for(const policy of policies) {
    const runs=topics.flatMap(topic=>Array.from({length:32},(_,i)=>run(i+first,topic,policy,minutes*60000)))
    const row={n:runs.length,alive:runs.filter(r=>r.alive).length,
      time:median(runs.map(r=>r.time)),score:median(runs.map(r=>r.score)),peak:median(runs.map(r=>r.peak)),
      complete:runs.filter(r=>r.allAt).length,allAt:median(runs.filter(r=>r.allAt).map(r=>r.allAt)),
      firstSpec:median(runs.filter(r=>r.firstSpec).map(r=>r.firstSpec)),specN:runs.filter(r=>r.firstSpec).length,goals:median(runs.map(r=>r.topicsWon))}
    table.set(policy,row)
    for(const r of runs) {const name=scoreRank(r.score).rank.name;ranks.set(name,(ranks.get(name)??0)+1)}
    console.log('策略',minutes,policy,JSON.stringify(row))
    if(row.firstSpec) expect(row.firstSpec).toBeGreaterThan(180)
  }
  const retreat=table.get('快撤')!, objectives=table.get('读局')!, bosses=table.get('热搜冲分')!
  console.log('称号分布',minutes,JSON.stringify(Object.fromEntries(ranks)))
  expect(ranks.size).toBeGreaterThanOrEqual(4)
  expect(ranks.get('带节奏大师')??0).toBeLessThan(128)
  expect(retreat.time).toBeGreaterThan(90)
  expect(retreat.alive).toBeLessThan(80)
  expect(table.get('轮换话题快撤')!.score).toBeLessThan(objectives.score)
  expect(objectives.score).toBeGreaterThan(retreat.score*1.5)
  expect(objectives.specN).toBeGreaterThan(50)
  expect(bosses.score).toBeGreaterThan(retreat.score*1.5)
  const guard=table.get('隐蔽观察')!,rest=table.get('蹲满冷却')!
  expect(guard.score).toBeGreaterThan(rest.score*1.5)
  expect(guard.peak).toBeLessThan(bosses.peak)
  if(minutes===16) {
    expect(guard.alive).toBeGreaterThan(bosses.alive)
    expect(bosses.score).toBeGreaterThan(guard.score)
    expect(rest.alive).toBeLessThan(80)
  }
},120000)
