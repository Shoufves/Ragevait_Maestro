import {expect,it} from 'vitest'
import {GuidedRun} from '../src/core/guidedRun'
import {Game} from '../src/core/gameStore'
import type {Tier} from '../src/core/calculator'

// 用和 App.vue 同样的入口与放行规则，模拟玩家逐步点击。
it.each(['easy','normal','hard'] as const)('教学 %s：实际操作与结算，读卡不计时，理解题不能跳过',mode=>{
  const r=new GuidedRun(mode),g=r.game,p=r.room,seen=new Set<number>()
  for(let i=0;i<50 && !r.last;i++) {
    const step=r.step
    expect(r.text).toBeTruthy()
    expect(r.text.length).toBeLessThan(65)
    seen.add(step.ch)
    expect(r.can('panel')).toBe(false)
    if(step.id==='goal') expect(p.discussion.play.name).toBe('给争论收尾')
    if(step.id==='hidden-break') {
      const forecast=g.forecast(p,p.comments[0],'aggressive')
      expect(forecast.fracture).toBeGreaterThan(0)
      expect(forecast.breakGain).toBe(6)
    }
    if(step.id==='zero') expect(g.forecast(p,p.comments[0],'aggressive').points).toBe(0)
    if(step.target) expect(r.target,step.id).toBeTruthy()
    if(step.check) {
      r.answer(1-step.check.correct)
      expect(r.notice).toBe(step.check.hint)
      r.next()
      expect(r.step).toBe(step)
      r.answer(step.check.correct)
      continue
    }
    if(step.mode==='info') {
      const now=g.now,carnival=g.carnival
      r.next()
      if(step.id==='wait-ping') {
        expect(r.mention).toBeTruthy()
        expect(g.now-now).toBeLessThanOrEqual(step.advanceMs!)
      } else if(step.id!=='history') expect(g.now-now).toBe(step.advanceMs??0)
      if(step.id==='history') {
        expect(g.sentCount).toBe(3)
        expect(g.moodEvents.some(e=>e.reason==='路人破防' && e.amount===6)).toBe(true)
      }
      if(step.id==='cool' && mode==='hard') expect(g.carnival).toBe(carnival-3)
      continue
    }
    const d=r.detail
    expect(r.can(step.action!,d)).toBe(true)
    if(step.action==='enter') {
      expect(r.can('enter',1)).toBe(false)
      g.enter(p)
    } else if(step.action==='reply') {
      expect(r.can('reply',500)).toBe(false)
      r.ui.target=Number(d); r.ui.panel='reply';g.clock.pauses.add('reply')
    } else if(step.action==='send') {
      const target=r.ui.target?p.comments[r.ui.target-1]:p.composer
      const option=g.choices(target).find(o=>o.tier===d)!
      expect(r.can('send','red_focus')).toBe(false)
      const f=g.forecast(p,target,option.tier,option.text)
      if(step.id==='send-fourth') expect(f.flood).toBeTruthy()
      if(step.id==='mild') expect(f.deescalate).toBe(true)
      if(step.id==='answer') expect(f.catchOn).toBe(true)
      if(step.id==='respond') expect(f.moodDelta).toBe(4)
      if(step.id==='press') expect(f.breakGain).toBe(6)
      g.clock.resume('reply');r.ui.panel=''
      r.observe()
      expect(r.step).toBe(step)
      expect(g.reply(target,option.tier,option.text)).toBe(true)
    } else if(step.action==='back') {
      if(mode==='easy') expect(g.exitPlan(p).observed).toBe(true)
      g.leave()
      if(step.id==='early') expect(g.attention).toBe(1)
    } else if(step.action==='learn') {
      expect(p.discussion.done).toBe(true)
      expect(g.attention).toBe(0)
      expect(g.practice).toBe(1)
      const {coins,score}=g
      expect(g.buy(Number(d))).toBe(true)
      expect(g.coins).toBe(coins-250)
      expect(g.score).toBe(score)
    } else if(step.action==='report') {
      g.clock.resume('reply');r.ui.panel=''
      g.report(p.comments[r.ui.target-1])
    } else if(step.action==='ack') {
      expect(g.warning).toBeTruthy();expect(g.marks).toBe(1)
      g.acknowledge()
    } else if(step.action==='close') {
      g.clock.resume(r.ui.panel);r.ui.panel=''
    } else {
      r.ui.panel=step.action!
      g.clock.pauses.add(r.ui.panel)
    }
    r.observe()
    expect(r.step.id).not.toBe(step.id)
  }
  expect(r.step.id).toBe('recap')
  expect(seen.size).toBe(r.course.chapters.length)
  const gains=g.moodEvents.filter(e=>e.amount>0).map(e=>[e.reason,e.amount])
  if(mode==='easy') {
    expect(g.sentCount).toBe(3)
    expect(gains).toEqual([['聊起来了',4],['路人破防',6],['守楼完成',5]])
  } else if(mode==='normal') {
    expect(p.comments[2].actor?.banned).toBe(true)
    expect(gains).toContainEqual(['在场举报成功',12])
    expect(gains).toContainEqual(['完成讨论',4])
  } else {
    expect(g.sentCount).toBe(5)
    expect(g.marks).toBe(1)
  }
  if(mode!=='normal') expect(p.comments.filter(c=>c.mentioned)).toHaveLength(1)
  expect(g.red).toBe(false)
  expect(g.ending).toBeNull()
})

it('最近三帖可以在刷新后恢复，同帖买技不触发退帖结案，已结案的旧楼不二次结算',()=>{
  const g=new Game(2,()=>.99)
  const p=g.posts[1]; g.enter(p);const c=p.comments[1]
  g.reply(c,'classic',g.choices(c).find(o=>o.tier==='classic')!.text)
  g.coins=200;g.clock.pauses.add('skills');expect(g.buy(4)).toBe(true)
  expect(g.current).toBe(p);expect(g.settledScore).toBe(0);g.clock.resume('skills')
  g.leave();const net=g.settledScore;g.refresh();g.enter(g.recent[0])
  expect(g.current!.comments[1]).toBe(c);expect(g.current!.chaos).toBe(0)
  g.leave();expect(g.settledScore).toBe(net)
  for(let i=0;i<3;i++){g.enter(g.posts.find(room=>g.feed.includes(room.id))!);g.leave()}
  expect(g.recent).toHaveLength(3);expect(g.posts).not.toContain(p)
})
it('同档不同话实际扫描与预览一致，低风险发言降低入场率，高风险发言重置',()=>{
  for(const [line,expected,violated] of [['看小票的确是这个价。',.12,false],['洗地的先看看小票。',.48,true]] as const) {
    const g=new Game(23,()=>.3),p=g.posts[0]
    g.enter(p);const base=g.patrolChance(p)
    expect(g.review('classic',line)).toBe(expected)
    g.reply(p.comments[0],'classic',line)
    expect(g.patrolChance(p)<base).toBe(!violated)
    const own=p.comments.find(c=>c.author==='main')!
    p.begin(g.now);g.leave();g.clock.advance(15000)
    expect(own.status).toBe(violated?'violated':'cleared')
  }
})
it('相同目标的收场和接梗奖励只能选一次',()=>{
  for(const tier of ['mild','classic'] as Tier[]) {
    const r=new GuidedRun(),g=r.game
    r.draw=.25;g.enter(r.room);r.draw=.99
    const pro=r.room.comments[2]
    g.reply(pro,'classic',r.room.story.toTroll.classic)
    g.clock.advance(5100)
    const p=r.room,c=p.followupFloor!,line=g.choices(c).find(o=>o.tier===tier)!.text
    expect(g.exchangeAction(p,c,tier,line)).toBe(tier==='mild'?'defuse':'callback')
    g.reply(c,tier,line);expect(g.exchangeAction(p,c,tier,line)).toBeUndefined()
  }
})
