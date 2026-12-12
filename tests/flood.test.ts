import { expect, it } from 'vitest'
import { Game } from '../src/core/gameStore'

function start(roll=()=>.99) {
  const g=new Game(42,roll), p=g.posts[0]
  g.enter(p)
  return {g,p,target:p.comments[0]}
}

it('只记成功发送，三句内正常，第四句半基础收益，第五句零收益且保留封号风险',()=>{
  const {g,p,target}=start()
  const line='先看看账单。'
  for(let i=0;i<3;i++) {
    expect(g.forecast(p,target,'aggressive',line).flood).toBe(0)
    expect(g.reply(target,'aggressive',line)).toBe(true)
  }
  const before=p.chaos
  const fourth=g.forecast(p,p.comments[1],'aggressive',line)
  expect([fourth.flood,fourth.review,fourth.chaos]).toEqual([1,.75,0])
  expect(g.reply(p.comments[1],'aggressive','')).toBe(false)
  expect(g.forecast(p,p.comments[1],'aggressive',line)).toEqual(fourth)
  const wallet=g.coins
  g.reply(p.comments[1],'aggressive',line)
  expect(g.coins-wallet).toBe(fourth.points)
  expect(p.locked[0].flood).toBe(1)
  expect(p.locked.filter(c=>c.author==='main' && !c.flood)).toHaveLength(3)
  expect(p.scanAt).toBeLessThan(18000)
  const fifth=g.forecast(p,target,'aggressive',line)
  expect([fifth.flood,fifth.points,fifth.review]).toEqual([2,0,.95])
  expect(g.forecast(p,target,'classic',line).flood).toBe(0)
  const score=g.score, coins=g.coins
  g.carnival=99; g.remainder=79
  g.reply(target,'aggressive',line)
  expect([g.ending,g.score,g.coins,p.chaos]).toEqual(['banned',score,coins,before])
})

it('记帖不记楼，换号、红温、重进和暂停都不能抹掉记录；满 18 个有效秒正确恢复',()=>{
  const {g,p,target}=start(), other=g.posts[1]
  g.learned=[1]
  for(let i=0;i<3;i++) g.reply(target,'aggressive','看看账单')
  g.leave(); g.enter(other)
  expect(g.forecast(other,other.comments[0],'aggressive').flood).toBe(0)
  g.leave(); g.enter(p); g.switchAlt(); g.mood=20
  for(const reason of ['reply','skills','hidden']) {
    g.clock.pauses.add(reason);g.clock.advance(30000)
    expect(g.reply(p.comments[1],'red_focus','看看账单')).toBe(false)
    g.clock.resume(reason)
  }
  expect(g.now).toBe(3000)
  for(const t of g.available) expect(g.forecast(p,p.comments[1],t).flood).toBe(1)
  g.clock.advance(14900)
  expect(p.strongCooldown(g.now)).toBe(100)
  g.clock.advance(100)
  expect(p.strongCooldown(g.now)).toBe(0)
  expect(g.forecast(p,p.comments[1],'red_aoe').flood).toBe(0)
})

it('满队内优先举报和控评，其后按发送顺序查刷屏，所有队员只出现一次',()=>{
  const {p}=start()
  while(p.comments.length<10) p.add(null,'已有楼层')
  p.begin(0)
  const promoted=p.locked[1]
  promoted.promoted=true;p.prioritize(promoted)
  const regular=p.add(null,'后备普通楼')
  const flagged=Array.from({length:12},(_,i)=>{
    const c=p.add(null,'刷屏楼'+i)
    c.flood=i%2?2:1;p.prioritize(c)
    return c
  })
  const report=p.add(null,'举报目标')
  report.reported=true;p.prioritize(report)
  const queue=[...p.locked,...p.backlog]
  expect(queue.slice(0,14)).toEqual([report,promoted,...flagged])
  expect(queue.at(-1)).toBe(regular)
  expect(new Set(queue).size).toBe(p.comments.length)
  expect(p.locked).toHaveLength(10)
  expect(p.locked.every(c=>c.status==='pending_mod') && p.backlog.every(c=>c.status==='pending_next_round')).toBe(true)
})

it('退帖后台按发送时的等级判小号，已删除的刷屏楼不再审查或重复扣分',()=>{
  let draw=.99
  const {g,p,target}=start(()=>draw)
  for(let i=0;i<3;i++) g.reply(target,'aggressive','同帖发言')
  g.learned=[1,2];g.switchAlt()
  g.reply(target,'aggressive','同帖发言')
  const alt=p.locked[0]
  // Keep the first review pending until both replies are in the queue.
  p.scanAt+=1500
  g.reply(target,'aggressive','下一句')
  const removed=p.comments.filter(c=>c.author==='alt').at(-1)!
  expect(g.remove(removed)).toBe(true)
  g.leave();draw=.5
  g.clock.advance(20000)
  expect([alt.author,alt.status,removed.status,p.altBanned,g.marks]).toEqual(['alt','violated','deleted_by_player',true,0])
  const settled=g.settledScore
  g.settle(p,removed,true)
  expect(g.settledScore).toBe(settled)
  expect(p.comments.filter(c=>c.author==='main').every(c=>c.status==='cleared')).toBe(true)
})

it('生存奖励按实际参与后的有效秒累计，续期不重算，挂机、暂停、终局不继续得分',()=>{
  const {g,p,target}=start()
  g.clock.advance(30000)
  expect(g.survivalBonus).toBe(0)
  g.reply(target,'classic','好好说')
  g.clock.advance(4000)
  g.reply(target,'mild','接句话')
  g.leave()
  const score=g.score, coins=g.coins, settled=g.settledScore
  for(const reason of ['reply','skills','hidden','warning']) {
    g.clock.pauses.add(reason); g.clock.advance(60000); g.clock.resume(reason)
  }
  expect(g.survivalMs).toBe(6000)
  g.clock.advance(60000)
  expect([g.survivalMs,g.survivalBonus,g.finalScore]).toEqual([20000,60,score+60])
  expect([g.coins,g.settledScore,p.net]).toEqual([coins,settled,settled])
  g.mood=1; g.clock.advance(5000)
  expect(g.ending).toBe('burnout')
  g.clock.advance(60000)
  expect(g.finalScore).toBe(score+60)
})

it('刷屏中止生存加分，恢复正常发言后从已有累计值续算',()=>{
  const {g,p,target}=start()
  for(let i=0;i<3;i++) g.reply(target,'aggressive','先发言')
  expect(g.survivalMs).toBe(3000)
  g.reply(target,'aggressive','刷屏楼')
  g.clock.advance(5000)
  expect(g.survivalMs).toBe(3000)
  g.reply(target,'classic','接正常话')
  expect(g.survivalMs).toBe(4000)
  expect(g.forecast(p,target,'mild').flood).toBe(0)
})
