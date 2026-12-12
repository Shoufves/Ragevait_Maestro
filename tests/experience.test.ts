import { describe,it,expect } from 'vitest'
import { Game } from '../src/core/gameStore'
import { interactive, Post } from '../src/core/posts'
import { stories } from '../src/data/feed'
import { tagReplies } from '../src/data/replyPools'
import { pack } from '../src/data/catalog'
import { topics,tierKeys,type Topic } from '../src/data/schema'
import { ContentDeck } from '../src/utils/contentGen'
import { seeded } from '../src/core/rng'
import type { Pace } from '../src/core/pacing'
import type { Tier } from '../src/core/calculator'

const strategies=['mixed','strong','retreat','reader'] as const
type Strategy=typeof strategies[number]
function run(seed:number, topic:Topic, strategy:Strategy|'guarded', pace:Pace) {
  const g=new Game(seed,undefined,pace)
  const strong=strategy==='strong' || strategy==='guarded'
  let enteredAt=0
  const enter=()=>{
    const post=g.posts.find(p=>g.feed.includes(p.id) && p.story.category===topic)!
    g.enter(post)
    enteredAt=g.sentCount
  }
  enter()
  function advance(ms:number) {
    const until=Math.min(90000,g.now+ms)
    while(g.now<until && !g.ending) {
      if(g.warning) g.acknowledge()
      else g.clock.advance(until-g.now)
    }
  }
  while(!g.ending && g.now<90000) {
    if(g.warning) {g.acknowledge();continue}
    if(!g.current) enter()
    const p=g.current!
    // Reading an open menu freezes the simulation. Reading the thread does not.
    if(strategy==='reader') {
      g.clock.pauses.add('reply'); g.clock.advance(4000); g.clock.resume('reply')
    }
    advance(strategy==='reader'?9000:strong?2000:4000)
    while(g.warning && !g.ending) g.acknowledge()
    if(g.ending || g.now>=90000) break
    const tier:Tier=g.red?'red_focus':strong?'aggressive':g.sentCount%3===0?'mild':'classic'
    const target=p.comments.find(c=>strong && interactive(c.actor) && c.actor.pro)
      ?? p.comments.find(c=>interactive(c.actor)) ?? p.composer
    const forecast=g.forecast(p,target,tier)
    if(strategy==='guarded' && (forecast.flood || g.carnival+forecast.risk>=85)) {
      g.leave()
      while(!g.ending && g.now<90000 && g.carnival>55) advance(3000)
      continue
    }
    const option=g.content.choices(p.story,target,[tier])[0]
    if(!g.reply(target,tier,option.text)) throw Error('scripted reply rejected')
    if(strategy==='retreat' && g.sentCount-enteredAt===3 && !g.ending) {
      while(g.warning && !g.ending) g.acknowledge()
      g.leave(); advance(6000)
    }
  }
  return {warn:Number(g.firstMarkAt!==null),marks:Number(g.marks>=3),full:Number(g.ending==='banned' && g.marks<3),
    early:Number(g.ending==='banned' && g.sentCount<=12),burn:Number(g.ending==='burnout'),sent:g.sentCount}
}

describe('paired play through the first 90 effective seconds',()=>{
  it('exercises 5 topics, 4 policies and 128 paired seeds across all four rule sets',()=>{
    const rows:(ReturnType<typeof run>&{pace:Pace;strategy:Strategy;n:number})[]=[]
    for(const pace of ['original','trial','v050','current'] as const) for(const strategy of strategies) {
      const counts={warn:0,marks:0,full:0,early:0,burn:0,sent:0}
      for(const topic of topics) for(let seed=1;seed<=128;seed++) {
        const result=run(seed,topic,strategy,pace)
        for(const k of Object.keys(counts) as (keyof typeof counts)[]) counts[k]+=result[k]
      }
      rows.push({pace,strategy,n:640,...counts})
    }
    console.log('PACING '+JSON.stringify(rows))
    const sum=(p:Pace,k:'warn'|'early'|'sent')=>rows.filter(r=>r.pace===p).reduce((n,r)=>n+r[k],0)
    expect(sum('trial','warn')).toBeLessThan(sum('original','warn'))
    expect(sum('trial','early')).toBeLessThan(sum('original','early'))
    expect(sum('trial','sent')).toBeGreaterThan(sum('original','sent'))
    expect(rows.find(r=>r.pace==='trial' && r.strategy==='reader')!.burn).toBeLessThan(128)
    expect(rows.find(r=>r.pace==='trial' && r.strategy==='strong')!.full).toBeGreaterThan(0)
    const strong=(pace:Pace)=>rows.find(r=>r.pace===pace && r.strategy==='strong')!
    expect(strong('v050').early).toBeLessThan(strong('trial').early)
    expect(strong('v050').full).toBeGreaterThan(0)
    expect(sum('v050','sent')).toBeGreaterThanOrEqual(sum('trial','sent'))
    expect(strong('current').marks).toBeGreaterThan(strong('v050').marks)
    for(const strategy of ['mixed','retreat','reader']) {
      const before=rows.find(r=>r.pace==='v050' && r.strategy===strategy)!
      const after=rows.find(r=>r.pace==='current' && r.strategy===strategy)!
      expect(after.early).toBeLessThanOrEqual(before.early)
    }
  },120000)
})

it('640 局强攻，看到刷屏提示或狂欢将达 85 就退帖，狂欢回到 55 再进场',()=>{
  let full=0,marks=0,burn=0,sent=0
  for(const topic of topics) for(let seed=1;seed<=128;seed++) {
    const row=run(seed,topic,'guarded','current')
    full+=row.full; marks+=row.marks; burn+=row.burn; sent+=row.sent
  }
  console.log('根据预览退帖',JSON.stringify({n:640,full,marks,burn,sent}))
  expect(full+marks+burn).toBeLessThan(320)
  expect(sent).toBeGreaterThan(640*10)
})

it('拉黑或封禁让已排队接话失效，其他 NPC 不会回复该角色或自己',()=>{
  for(const state of ['blocked','banned'] as const) for(let seed=1;seed<=32;seed++) {
    const g=new Game(seed,()=>.2), p=g.posts[1]
    g.enter(p)
    const rival=p.actors.find(a=>a.pro)!
    p.queueReply('followup',rival,1,'排队中的接话')
    if(state==='blocked') {
      g.learned=[7,8,9]
      expect(g.block(p.comments.find(c=>c.actor===rival)!)).toBe(true)
    } else rival.banned=true
    const start=p.comments.length
    g.clock.advance(35000)
    const later=p.comments.slice(start)
    expect(later.length).toBeGreaterThan(2)
    expect(later.every(c=>c.actor!==rival && c.text!=='排队中的接话')).toBe(true)
    for(const c of later.filter(c=>c.parent)) {
      expect(p.comments[c.parent-1].actor).not.toBe(rival)
      expect(p.comments[c.parent-1].actor).not.toBe(c.actor)
    }
  }
})

it('发言预览涵盖目标、余数、连击与红温，打开面板不改变游戏',()=>{
  for(const tier of tierKeys) for(const pro of [false,true]) for(const remainder of [0,39,79]) {
    const g=new Game(42,()=>.99), p=g.posts[0]
    g.enter(p)
    const c=p.comments[0]
    c.actor!.pro=pro; p.heat=75; p.anger=65; p.chaos=77
    p.comboTarget=c.id; p.comboCount=1; g.learned=[4,5,6]; g.remainder=remainder
    g.mood=tier.startsWith('red_')?20:80
    const x=g.forecast(p,c,tier)
    expect([g.score,g.remainder,p.comboCount,g.now]).toEqual([0,remainder,1,0])
    expect(g.reply(c,tier,'预览核账')).toBe(true)
    expect([g.score,g.carnival,g.remainder,p.chaos-77]).toEqual([x.points,x.risk,x.remainder,x.chaos])
  }
})

it('keeps the first five draws distinct per topic and avoids the last three after exhaustion',()=>{
  for(let seed=1;seed<=128;seed++) for(const topic of topics) {
    let deck=new ContentDeck(seeded(seed))
    const series:string[]=[]
    for(let turn=0;turn<20;turn++) {
      if(turn===3) deck=new ContentDeck(seeded(seed+1),deck.history)
      const next=deck.story(topic).id
      expect(series.slice(turn<5?-5:-3)).not.toContain(next)
      series.push(next)
    }
  }
})
it('keeps authored replies attached to their parent across all topics and six tiers',()=>{
  for(const story of stories) for(let seed=1;seed<=16;seed++) {
    const deck=new ContentDeck(seeded(seed))
    const p=new Post(1,story)
    for(const [text,expected] of [[story.intro,story.replies],[story.first,story.toWitness],[story.troll,story.toTroll]] as const) {
      const menu=deck.choices(story,p.add(null,text),[...tierKeys])
      expect(menu.map(x=>x.tier)).toEqual(tierKeys)
      for(const [tier,line] of Object.entries(expected)) {
        const shown=menu.find(x=>x.tier===tier)?.text
        const bait=story.bait
        if(bait && bait.tier===tier && text!==story.first && shown===bait.text) continue
        if(text!==story.first && pack.crossTopicBait.some(b=>b.topic===story.category && b.tier===tier && shown?.includes(b.text.split('[cross_entity]')[0]))) continue
        expect(shown).toBe(line)
      }
    }
  }
})
it('opening replies and generating crowd chatter leaves rule RNG untouched',()=>{
  for(let seed=1;seed<=128;seed++) {
    const a=new Game(seed),b=new Game(seed)
    a.enter(a.posts[1]); b.enter(b.posts[1])
    for(let i=0;i<8;i++) {
      a.content.bystander(a.current!.story)
      a.content.choices(a.current!.story,a.current!.comments[0],a.available)
    }
    expect(a.roll()).toBe(b.roll())
  }
})
it('plays each authored exchange once, from the original speaker, on the actual player floor',()=>{
  for(const story of stories) {
    const g=new Game(17,()=>.3)
    const p=new Post(91,story)
    g.posts.push(p); g.enter(p)
    const exchange=story.exchange!
    const witness=exchange.parent==='witness'
    const target=p.comments.find(c=>c.text===(witness?story.first:story.troll))!
    const line=(witness?story.toWitness:story.toTroll).classic
    expect(g.reply(target,'classic',line)).toBe(true)
    const own=p.comments.find(c=>c.author==='main')!
    g.clock.advance(5000)
    const answer=p.comments.find(c=>c.text===exchange.answer)!
    expect(answer.parent).toBe(own.id)
    expect(answer.actor).toBe(target.actor)
    expect(g.content.choices(story,answer,['classic'])[0].text).toBe(exchange.callback)
    expect(g.reply(target,'classic',line)).toBe(true)
    g.clock.advance(6000)
    expect(p.comments.filter(c=>c.text===exchange.answer)).toHaveLength(1)
  }
})
it('连回要等实际阅读时间，连点发送、停在抽屉或离开原帖均不会催熟',()=>{
  const g=new Game(7,()=>.99),p=g.posts[0]
  g.enter(p);const target=p.comments[1]
  target.actor!.primed=true
  expect(g.reply(target,'mild','接二楼')).toBe(true)
  const own=p.comments.at(-1)!
  expect(own.bursts).toEqual([])
  for(let i=0;i<4;i++) g.reply(target,'mild','接着说')
  g.clock.pauses.add('reply');g.clock.advance(10000);g.clock.resume('reply')
  g.leave();g.clock.advance(10000);g.enter(p)
  g.clock.advance(2900);expect(own.bursts).toEqual([])
  const expected=p.pendingReplies.filter(r=>r.kind==='burst' && r.parent===own.id).length
  expect(expected).toBeGreaterThanOrEqual(2)
  g.clock.advance(2000)
  expect(p.comments.some(c=>c.parent===own.id && c.actor===target.actor)).toBe(true)
  g.clock.advance(18000);expect(own.bursts.length).toBe(expected)
  g.clock.advance(5000);expect(own.bursts.length).toBe(expected)
})
it('prioritizes scenes matching selected interests in feed without affecting rule RNG',()=>{
  const interests=['重返未来1999','AI大模型']
  let matched=0
  for(let seed=1;seed<=12;seed++) {
    const g=new Game(seed,undefined,undefined,[],interests)
    const plain=new Game(seed)
    expect(g.roll()).toBe(plain.roll())
    const feedStories=g.feed.map(id=>g.posts.find(p=>p.id===id)!.story)
    matched+=feedStories.filter(s=>s.tags?.some(t=>interests.includes(t))).length
  }
  expect(matched).toBeGreaterThanOrEqual(18)
})
it('keeps bystander replies grounded in their own floor and spawns more NPCs in spicier threads',()=>{
  const story=stories.find(s=>s.id==='game_1999_buff')!
  const deck=new ContentDeck(seeded(7))
  const p=new Post(1,story)
  const npc=p.add({name:'路人',avatar:1,pro:false,banned:false,marked:false,healed:false,attackAt:9000},'路过围观一下',0,'npc',0,'sarcastic')
  const menu=deck.choices(story,npc,['classic','aggressive'])
  expect(tagReplies['重返未来1999'].classic).not.toContain(menu.find(m=>m.tier==='classic')?.text)
  npc.text='老角色加强还要再交一套共鸣洞悉材料？'
  expect(deck.choices(story,npc,['classic'])[0].text).toContain('共鸣洞悉材料')
  const calm=new Game(19,()=>.99), spicy=new Game(19,()=>.99)
  calm.enter(calm.posts[0]); spicy.enter(spicy.posts[0])
  spicy.posts[0].heat=90; spicy.posts[0].chaos=80
  calm.clock.advance(60000); spicy.clock.advance(60000)
  const crowd=(g:Game)=>g.current!.comments.filter(c=>c.ambient).length
  expect(crowd(spicy)).toBeGreaterThan(crowd(calm))
  expect(crowd(spicy)).toBeLessThanOrEqual(7)
})
