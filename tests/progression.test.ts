import {expect,it} from 'vitest'
import {Game} from '../src/core/gameStore'
import {interactive} from '../src/core/posts'
import {skills,voices} from '../src/data/feed'
import {ContentDeck} from '../src/utils/contentGen'
import {pack,variants} from '../src/data/catalog'
import {seeded} from '../src/core/rng'
import {topics} from '../src/data/schema'

function unlock(score=1000,roll=()=>.99) {
  const g=new Game(31,roll,undefined,[],[],true)
  const p=g.posts[0]
  g.enter(p)
  const c=p.add(null,'初始积分',0,'main',score)
  g.score=g.coins=score
  g.leave()
  expect(c.settled).toBe(true)
  return g
}

it.each([[.99,1030,true],[0,990,false]] as const)('后台扫描抽值 %s，950 分结案后达到 %s', (roll,score,unlocked)=>{
  const g=new Game(1,()=>roll,undefined,[],[],true),p=g.posts[0]
  g.enter(p)
  g.settledScore=950
  const c=p.add(null,'八十分',0,'main',80,'aggressive')
  g.coins=g.score=80
  p.begin(g.now); g.leave()
  g.clock.advance(1500*c.id-100)
  expect(g.settledScore).toBe(950)
  g.clock.advance(100)
  expect(g.settledScore).toBe(score)
  expect(!!g.pinned).toBe(unlocked)
  g.settle(p,c,false)
  expect(g.settledScore).toBe(score)
  expect(g.coins).toBe(80)
})

it('三篇热搜置顶五席、离帖保留现场，前后台结案都只发一次通关奖励',()=>{
  for(const background of [false,true]) {
    const g=unlock(5000),p=g.pinned!
    expect([...g.bossPosts.keys()]).toEqual(['boss_score','boss_cup','boss_replay'])
    expect(g.visibleFeed).toHaveLength(5)
    expect(g.visibleFeed[0]).toBe(p.id)
    g.enter(p)
    expect([p.heat,p.anger,p.actors.filter(a=>a.pro).length]).toEqual([75,75,2])
    p.heat=62; p.chaos=70; p.comboCount=3; p.reportUsed=true; p.altBanned=true
    g.leave(); g.enter(p)
    expect([p.heat,p.chaos,p.comboCount,p.reportUsed,p.altBanned]).toEqual([62,0,0,true,true])
    const c=p.add(null,'过线评论',0,'main',800)
    p.begin(g.now); g.mood=40
    if(background) g.leave()
    g.clock.advance(1200)
    expect([p.net,p.archived,g.mood]).toEqual([800,true,65])
    g.settle(p,c,true)
    expect([p.net,g.mood,g.settledScore]).toEqual([800,65,5800])
    expect(g.pinned).toBe(g.bossPosts.get('boss_cup'))
  }
})

it('剧本沿三篇真实路径进入下一楼，两种红温回退可以继续或收束',()=>{
  for(const bossId of ['boss_score','boss_cup','boss_replay']) for(const hot of [false,true]) {
    const g=unlock(5000),p=g.bossPosts.get(bossId)!
    g.enter(p)
    for(const floor of p.script!.scriptedFloors) {
      const c=p.comments.find(c=>c.floorId===floor.id)!
      g.mood=hot?24:90
      g.carnival=0 // Exercise the entire authored path independently of account burnout.
      const menu=g.choices(c)
      if(!floor.playerChoices.length && !floor.allowTopicRedFallback) {expect(menu).toEqual([]);break}
      const option=menu.find(o=>o.tier===(hot?'red_focus':'classic'))!
      expect(option,JSON.stringify({bossId,hot,floor:floor.id,ending:g.ending,queue:p.pendingReplies,archived:p.archived})).toBeTruthy()
      if(hot && floor.allowTopicRedFallback) expect(voices[p.story.category].red_focus).toContain(option.text)
      expect(g.reply(c,option.tier,'不属于这层的临时句子')).toBe(false)
      expect(g.reply(c,option.tier,option.text)).toBe(true)
      g.clock.advance(5000)
      expect(g.choices(c)).toEqual([])
    }
    expect(p.comments.filter(c=>c.floorId)).toHaveLength(6)
  }
  const g=unlock(),p=g.pinned!
  g.enter(p); g.mood=21
  for(const floor of p.script!.scriptedFloors.slice(0,4)) {
    const c=p.comments.find(c=>c.floorId===floor.id)!
    g.carnival=0
    const option=g.choices(c).find(o=>o.tier==='red_focus')!
    expect(g.reply(c,option.tier,option.text)).toBe(true)
    g.clock.advance(5000)
    g.mood=21
  }
  const c=p.comments.find(c=>c.floorId===p.script!.scriptedFloors[4].id)!
  const option=g.choices(c).find(o=>o.tier==='red_aoe')!
  expect(g.reply(c,option.tier,option.text)).toBe(true)
  expect(p.comments.filter(c=>c.floorId)).toHaveLength(5)
})
it('同一种子重现门槛，多局出现多个间隔，曝光与真实波次同步',()=>{
  const first=new Set<number>()
  for(let seed=1;seed<=64;seed++) {
    const g=new Game(seed)
    expect(g.nextTrendScore).toBe(new Game(seed).nextTrendScore)
    first.add(g.nextTrendScore)
    const p=g.posts[0];g.enter(p);p.add(null,'多波结案',0,'main',10000);g.leave()
    let previous=0
    for(const b of g.bossPosts.values()) {
      expect(b.unlockScore-previous).toBeGreaterThanOrEqual(1600)
      expect(b.unlockScore-previous).toBeLessThanOrEqual(2400)
      previous=b.unlockScore
    }
    expect(g.exposure).toBe(3)
  }
  expect(first.size).toBeGreaterThan(3)
})

it('购买需依次满足三条路线前置，余额只扣一次',()=>{
  const g=new Game(2)
  expect(g.buy(1)).toBe(false)
  g.coins=8000
  g.practice=3
  for(const first of [1,4,7]) {
    expect(g.buy(first+2)).toBe(false)
    for(const id of [first,first+1,first+2]) {expect(g.buy(id)).toBe(true);expect(g.buy(id)).toBe(false)}
  }
  expect(g.coins).toBe(8000-skills.filter(s=>s.id<=9).reduce((n,s)=>n+s.price,0))
})

it.each(['unregistered','pending_mod','pending_next_round'] as const)('从 %s 删评免重复追责和扣币',status=>{
  const g=new Game(2,()=>.99),p=g.posts[0]
  g.enter(p); g.learned=[2]; g.score=g.coins=100
  if(status==='pending_next_round') p.begin(g.now)
  const c=p.add(null,'要删除的评论',0,'main',100,'aggressive')
  if(status==='pending_mod') p.begin(g.now)
  expect(c.status).toBe(status)
  expect(g.remove(c)).toBe(true)
  expect(g.remove(c)).toBe(false)
  expect([...p.locked,...p.backlog]).not.toContain(c)
  expect([g.score,g.coins,g.settledScore,g.deleteAt]).toEqual([70,100,70,12000])
  g.clock.pauses.add('reply'); g.clock.advance(13000); g.clock.resume('reply')
  expect(g.remove(p.add(null,'下一条',0,'main',0))).toBe(false)
  g.clock.advance(12000)
  expect(g.remove(p.add(null,'冷却结束',0,'main',0))).toBe(true)
})

it('最后一项删评后后备晋级；水军只允许本轮温和楼、额外扣币并延时',()=>{
  const g=new Game(2,()=>.99),p=g.posts[0]
  g.enter(p); g.leave()
  const b=g.posts.find(x=>g.feed.includes(x.id))!
  g.enter(b); g.learned=[2,8]; g.coins=159
  b.comments.forEach(c=>g.settle(b,c,false))
  const first=b.add(null,'温和楼',0,'main',10)
  b.begin(g.now)
  const later=b.add(null,'排队楼',0,'main',10)
  expect(g.promote(later)).toBe(false)
  expect(g.promote(first)).toBe(true)
  expect([g.coins,b.scanAt,b.promoted]).toEqual([79,4500,true])
  expect(g.promote(first)).toBe(false)
  expect(g.remove(first)).toBe(true)
  expect(b.locked).toEqual([later]); expect(b.promoted).toBe(false)
  expect(g.promote(later)).toBe(false)
  g.coins=80; expect(g.promote(later)).toBe(true)
  g.leave(); g.clock.advance(7500)
  expect([b.scanAt,later.settled,g.coins]).toEqual([0,true,0])
})

it('同一名路人跨楼只吃一次私信，连击换楼及退帖重置',()=>{
  const g=new Game(1,()=>.99),p=g.posts[0]
  g.enter(p); g.learned=[5,6]
  const a=p.comments[1],other=p.add(a.actor,'同一作者又发了一层')
  expect(g.message(a)).toBe(true)
  expect([g.carnival,p.anger,g.messageAt]).toEqual([8,25,20000])
  expect(g.reply(other,'mild','回应私信')).toBe(true)
  expect(g.breaks).toBe(1); expect(g.message(a)).toBe(false)
  for(let i=0;i<4;i++) g.reply(other,'mild','继续')
  expect([p.comboCount,g.breaks]).toEqual([4,1])
  expect(g.audit.some(s=>s.includes('×1.6'))).toBe(true)
  g.reply(a,'mild','换一楼'); expect(p.comboCount).toBe(1)
  g.clock.advance(14000); expect(g.message(a)).toBe(true)
  g.leave(); expect(p.comboCount).toBe(0)
})

it('厚脸皮阈值15/14，只减主动 @ 伤害；封禁再拉黑清场先于补员',()=>{
  const g=unlock(1000,()=>.2),p=g.pinned!
  g.enter(p); g.learned=[3,7,9]; g.mood=15; expect(g.red).toBe(false)
  g.mood=14; expect(g.red).toBe(true)
  const rivals=p.actors.filter(a=>a.pro)
  const first=p.comments.find(c=>c.actor===rivals[0])!,second=p.comments.find(c=>c.actor===rivals[1])!
  g.mood=80; g.reply(first,'mild','温和回复'); expect(g.mood).toBe(70)
  p.time=10900; g.clock.advance(100); expect(g.mood).toBe(70)
  // A coincident ambient floor can postpone a mention by four seconds.
  for(let i=0;i<80 && !g.notes.some(n=>n.includes('@ 了你'));i++) g.clock.advance(100)
  expect(g.notes.some(n=>n.includes('@ 了你，心情 −2'))).toBe(true)
  g.report(first); g.clock.advance(1200)
  expect(rivals[0].banned).toBe(true)
  expect(g.block(first)).toBe(false)
  g.mood=50; expect(g.block(second)).toBe(true)
  expect([p.archived,g.mood,g.blockAt-g.now]).toEqual([true,75,25000])
  expect(g.block(second)).toBe(false)
  expect(g.reply(second,'classic','被拉黑不能回复')).toBe(false)
  g.clock.advance(8000)
  expect(p.actors.filter(a=>a.pro && interactive(a))).toHaveLength(0)
})

it('跨十局保存模板及实体，强制过滤未发行游戏、年代、同体、美食错配',()=>{
  let history:string[]=[]
  for(let n=0;n<10;n++) {
    const deck=new ContentDeck(seeded(n),history)
    const previous=history.filter(x=>x.includes(':'))
    expect(deck.savedHistory.filter(x=>x.includes(':'))).toEqual(previous)
    for(const topic of topics) for(let draw=0;draw<2;draw++) {
      const s=deck.story(topic)
      expect(s.title).not.toMatch(/\[|暮钟前传/)
    }
    history=deck.savedHistory
  }
  expect(history.filter(x=>x.includes(':')).length).toBeGreaterThanOrEqual(5)
  for(const t of pack.tweets) for(const v of variants(t,pack.entities)) {
    const [,a,b]=v.key.split(':')
    expect(a).not.toBe(b)
    if(t.topic==='food') expect(pack.entities.find(e=>e.id===a)?.pairId).toBe(b)
    expect(variants({...t,era:'不存在的年代'},pack.entities)).toEqual([])
  }
})

it('热搜熟度仅按在帖时间衰减，战报跨归档按净分重新比较',()=>{
  const g=unlock(),p=g.pinned!
  g.enter(p);p.time=60000;p.heat=19
  g.clock.advance(1000)
  expect([p.heat,p.time]).toEqual([15,61000])
  g.leave();g.clock.advance(1000);expect(p.time).toBe(61000)
  g.enter(p);p.heat=12;g.clock.advance(1000);expect(p.heat).toBe(12)
  const a=p.add(null,'待结案高分',0,'main',1800), b=p.add(null,'最终净分更高',0,'main',1400)
  expect(g.bestReply?.text).toBe(a.text)
  g.settle(p,a,true)
  expect(g.bestReply).toEqual({text:b.text,net:1400})
  g.leave();g.refresh()
  expect(g.bestReply).toEqual({text:b.text,net:1400})
})

it('动态热搜：逐波抽取可复现的结案门槛，难度逐波递增',()=>{
  const g=new Game(101,()=>.42,undefined,['明日方舟'])
  expect(g.scriptedBosses).toBe(false)
  const threshold=g.nextTrendScore
  expect(threshold).toBeGreaterThanOrEqual(1600);expect(threshold).toBeLessThanOrEqual(2400)

  const p=g.posts[0]
  g.enter(p)
  p.add(null,'铺垫积分',0,'main',threshold-10)
  g.leave()
  expect(g.settledScore).toBe(threshold-10)
  expect(g.bossPosts.size).toBe(0)

  g.enter(p)
  p.add(null,'突破两千',0,'main',10)
  g.leave()
  expect(g.settledScore).toBe(threshold)
  expect(g.trendWave).toBe(1)
  const next=g.nextTrendScore
  expect(next-threshold).toBeGreaterThanOrEqual(1600)
  const wave1=g.pinned!
  expect(wave1.boss).toBe(true)
  expect(wave1.bossWave).toBe(1)
  expect(wave1.bossGoal).toBe(800)
  expect([wave1.heat,wave1.anger]).toEqual([75,75])
  g.enter(wave1)
  expect(wave1.actors.filter(a=>a.pro)).toHaveLength(2)
  expect(wave1.comments.filter(c=>c.actor?.pro)).toHaveLength(2)
  g.leave()

  g.enter(p)
  p.add(null,'再冲一波',0,'main',next-threshold)
  g.leave()
  expect(g.settledScore).toBe(next)
  expect(g.trendWave).toBe(2)
  expect(g.nextTrendScore-next).toBeLessThanOrEqual(2400)
  const wave2=[...g.bossPosts.values()][1]
  expect(wave2.bossWave).toBe(2)
  expect(wave2.bossGoal).toBe(1100)
  expect([wave2.heat,wave2.anger]).toEqual([80,80])
})
