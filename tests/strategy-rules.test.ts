import {expect,it} from 'vitest'
import {Game} from '../src/core/gameStore'
import {Post,interactive} from '../src/core/posts'
import {skills,stories} from '../src/data/feed'
import type {Tier} from '../src/core/calculator'

function room(id=3) {
  const g=new Game(1,()=>.99),p=new Post(id+900,stories[0])
  g.posts.push(p);g.enter(p)
  return {g,p,a:p.comments[0],b:p.comments[1]}
}
it('预告跨帖复核，空进空出和小号不能重置关注，后台按发言身份只结一次',()=>{
  const {g,p,a}=room()
  g.learned=[1]
  for(let i=0;i<2;i++) {
    g.reply(a,'classic','普通话术');expect(g.exitPlan(p).next).toBe(i+1)
    g.leave();g.enter(p);g.leave();g.enter(p)
  }
  g.switchAlt()
  g.reply(a,'classic','这句来自小号')
  const last=p.comments.at(-1)!
  expect(g.exitPlan(p)).toMatchObject({review:true,next:3,loss:3})
  const before=g.mood
  g.leave()
  expect([g.attention,last.author,g.backgroundCount,g.mood]).toEqual([3,'alt',1,before-3])
  g.clock.pauses.add('skills');g.clock.advance(60000);g.clock.resume('skills')
  expect(g.attention).toBe(3)
  g.clock.advance(30000)
  expect([g.attention,last.status,g.backgroundCount,p.net]).toEqual([2,'cleared',0,g.settledScore])
})
it('保留现场十八秒可稳退，退帖重进不能重复赚取已放行楼层历练',()=>{
  const {g,p,a}=room()
  g.attention=3
  g.reply(a,'mild','观察')
  g.clock.advance(17000)
  expect(g.exitPlan(p)).toMatchObject({raises:false,review:false})
  p.begin(g.now);g.clock.advance(6000)
  expect(g.practice).toBe(1)
  g.leave();g.enter(p);g.reply(a,'classic','下一轮');p.begin(g.now);g.clock.advance(3000)
  expect(g.practice).toBe(1)
})
it('讨论目标按发言人判定，预览不消耗进度，返回和换楼无法重复兑现',()=>{
  const {g,p,a,b}=room()
  const again=p.add(a.actor,'同一人发了新楼')
  g.attention=3;g.learned=[13,15];g.mood=40
  g.reply(a,'mild','试探')
  expect(g.forecast(p,again,'classic').advances).toBe(false)
  g.reply(b,'classic','接话')
  const receipt=g.forecast(p,a,'classic')
  expect(receipt.completes).toBe(true);expect(p.discussion.progress).toBe(2)
  const before=g.coins
  g.reply(a,'classic','收尾')
  expect(g.coins-before).toBe(receipt.points)
  expect([g.practice,g.attention,g.exitPlan(p).raises,g.rallyAt]).toEqual([1,1,false,42000])
  g.leave();g.enter(p)
  expect(g.forecast(p,a,'classic').completes).toBe(false)
})
it('破防与阴阳回心共用账号冷却，同一路人不能靠反复破防回心',()=>{
  const g=new Game(2,()=>0),p=g.posts.find(p=>p.story.category==='food')!
  g.enter(p);g.learned=[4];g.mood=50
  const a=p.comments.find(c=>c.actor && !c.actor.pro)!,r=p.comments.find(c=>c.actor?.pro)!
  g.reply(a,'classic','接一句');expect(g.mood).toBe(56)
  g.reply(r,'sarcastic','接一句');expect(r.actor!.healed).toBe(false)
  g.leave();g.clock.advance(20000);g.enter(p)
  const before=g.mood
  g.reply(a,'classic','再破防');expect(g.mood).toBeLessThanOrEqual(before)
  g.reply(r,'sarcastic','新对手');expect(r.actor!.healed).toBe(true)
})
it('三线专精永久二选一，跨系需要更多历练，钱多也不能跳前置',()=>{
  const {g}=room()
  g.coins=50000
  for(const id of [1,4,7]) expect(g.buy(id)).toBe(true)
  expect(g.buy(2)).toBe(false)
  g.practice=6
  for(const id of [2,3,5,6,8,9,10]) expect(g.buy(id)).toBe(true)
  const before=g.coins
  expect(g.buy(11)).toBe(false);expect(g.buy(12)).toBe(false);expect(g.coins).toBe(before)
  g.practice=10;expect(g.buy(12)).toBe(true);expect(g.buy(14)).toBe(false)
  g.practice=14;expect(g.buy(14)).toBe(true)
  expect(g.learned).toHaveLength(12);expect(skills).toHaveLength(15)
})
it('退路只保护一次且不能取消已有扫描；澄清只在本次留场放行后生效',()=>{
  const {g,p,a}=room()
  g.learned=[10]
  g.attention=3;g.reply(a,'classic','试探');p.begin(g.now)
  expect(g.exitPlan(p).cover).toBe(true)
  g.leave();expect(g.backgroundCount).toBe(1)
  g.enter(p);g.reply(a,'classic','再发');expect(g.exitPlan(p).cover).toBe(false)
  g.learned=[11];g.mood=40
  g.clock.advance(9000)
  expect(g.attention).toBe(2);expect(g.exitPlan(p).raises).toBe(false)
})
it('逆风额外收益每帖一次；顺水推舟仅改变高攻击性的降调',()=>{
  const {g,p,a}=room()
  g.learned=[12,14];a.actor!.pro=true;p.anger=70;g.carnival=30
  const preview=g.forecast(p,a,'aggressive')
  expect(preview.counter).toBe(true);g.reply(a,'aggressive','回应');expect(g.score).toBe(preview.points)
  expect(g.forecast(p,a,'aggressive').counter).toBe(false)
  expect(g.forecast(p,a,'mild').risk).toBeLessThan(0)
  g.reply(a,'mild','收场');expect(g.forecast(p,a,'mild').deescalate).toBe(false)
  g.clock.advance(11000)
  expect(g.forecast(p,a,'mild').deescalate).toBe(true)
})
it('三类帖子都能按提示用基础话术走通，错误操作保留进度',()=>{
  for(let id=0;id<3;id++) {
    const {g,p}=room(id)
    for(let n=0;n<3;n++) {
      const option=p.comments.filter(c=>interactive(c.actor)).flatMap(c=>(['mild','classic','aggressive'] as Tier[])
        .filter(t=>g.forecast(p,c,t).advances).map(t=>({c,t})))[0]
      expect(g.reply(option.c,option.t,'目标')).toBe(true)
    }
    expect(p.discussion.done).toBe(true)
  }
})
it('守楼与现场通过复核共用每帖一次的历练，切换界面不重复发奖励',()=>{
  const {g,p,a,b}=room()
  g.reply(a,'classic','回应');g.reply(b,'mild','回应')
  g.clock.advance(16000)
  expect(g.exitPlan(p).observed).toBe(true)
  const before=g.mood
  g.leave();expect([g.mood,g.practice]).toEqual([before+5,1])
  g.enter(p);g.reply(a,'classic','再回应');p.begin(g.now);g.clock.advance(20000)
  expect(g.practice).toBe(1);expect(g.exitPlan(p).observed).toBe(false)
})
