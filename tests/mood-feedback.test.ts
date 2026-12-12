import { expect,it } from 'vitest'
import { Game } from '../src/core/gameStore'
import { Post } from '../src/core/posts'
import { stories } from '../src/data/feed'

function room(id=3,g=new Game(42,()=>.99),boss=false) {
  const p=new Post(id+6000,{...stories[0],baitPoster:false,exchange:undefined},boss)
  g.posts.push(p)
  g.enter(p)
  return {p,g,a:p.comments[0],b:p.comments[1]}
}

it('满曝光每分钟帖内掉 25，主页更慢，暂停时不变',()=>{
  const {g}=room()
  g.trendWave=4
  expect(g.moodInterval).toBe(2400)
  g.clock.advance(60000)
  expect(g.mood).toBe(55)
  expect(g.moodEvents.every(e=>e.passive)).toBe(true)
  g.leave()
  expect(g.moodInterval).toBe(3000)
  g.clock.pauses.add('mood')
  g.clock.advance(25000)
  expect(g.mood).toBe(55)
  g.clock.resume('mood')
  g.clock.advance(3000)
  expect(g.mood).toBe(54)
})

it('破防与自然消耗同一秒分开反馈，溢出部分不算回血',()=>{
  const {g,a}=room()
  g.clock.advance(2000)
  g.mood=99
  a.actor!.primed=true
  g.reply(a,'classic','说的有道理')
  expect(g.mood).toBe(99)
  expect(g.moodEvents.map(e=>[e.amount,e.reason])).toEqual([[1,'路人破防'],[-1,'帖内消耗']])
  expect(g.current!.comments.at(-1)!.receipt).toContain('心情 +1')
})

it('接住普通路人真正的直回可以独立回心，每帖一次，换帖不能刷新冷却',()=>{
  const {g,p,a}=room()
  g.recoverAt=99999
  function chat(post:Post,c:typeof a) {
    g.reply(c,'classic','接一句')
    const parent=post.comments.at(-1)!
    g.clock.advance(5100)
    const direct=post.comments.find(row=>row.directReply && row.parent===parent.id)!
    expect(direct).toBeDefined()
    g.reply(direct,'classic','原来是这样')
    return direct
  }
  const direct=chat(p,a)
  const count=()=>g.moodEvents.filter(e=>e.reason==='聊起来了').length
  expect(count()).toBe(1)
  g.leave()
  const next=room(6,g)
  const other=chat(next.p,next.a)
  expect(count()).toBe(1)
  g.clock.advance(25000)
  g.reply(other,'classic','继续')
  expect(count()).toBe(2)
  g.leave();g.enter(p);g.clock.advance(25000)
  g.reply(direct,'classic','再来')
  expect(count()).toBe(2)
})

it.each(['ambient','pro','diverted','deleted','flood','boss','strong'])('%s 不发路人对话奖励',kind=>{
  const {g,p,b}=room(3,undefined,kind==='boss')
  const own=p.add(null,'我的话',0,'main')
  if(kind==='deleted') own.status='deleted_by_player'
  if(kind==='flood') own.flood=1
  if(kind==='diverted') own.diverted=true
  const direct=p.add(b.actor,'路人的回信',own.id)
  if(kind==='pro') b.actor!.pro=true
  if(kind!=='ambient') direct.directReply=true
  g.reply(direct,kind==='strong'?'aggressive':'classic','再聊两句')
  expect(p.conversationRewarded).toBe(false)
})

it('三步讨论在普通帖可独立回心，快速换帖不影响历练但不能刷心情',()=>{
  const g=new Game(42,()=>.99)
  g.recoverAt=99999
  for(const id of [3,6]) {
    const {a,b,p}=room(id,g)
    g.reply(a,'mild','我问一句')
    g.reply(b,'classic','确实')
    g.reply(a,'classic','还有呢')
    expect(p.discussion.done).toBe(true)
    g.leave()
  }
  expect(g.practice).toBe(2)
  expect(g.moodEvents.filter(e=>e.reason==='完成讨论').map(e=>e.amount)).toEqual([4])
})

it('举报冷却只限回血，不影响封禁，离场不消耗冷却',()=>{
  const g=new Game(12,()=>0)
  g.learned=[7]
  g.mood=50
  for(const id of [1,2,3,4]){
    const {a}=room(id,g)
    a.actor!.pro=true
    g.report(a)
    if(id===1) g.leave()
    g.clock.advance(1500)
    expect(a.actor!.banned).toBe(true)
    if(id===1) expect(g.reportRewardAt).toBe(0)
    if(id===3) expect(g.notes.some(n=>n.includes('举报恢复冷却中'))).toBe(true)
    if(g.current) g.leave()
    if(id===3) g.clock.advance(30000)
  }
  expect(g.moodEvents.filter(e=>e.reason==='在场举报成功').map(e=>e.amount)).toEqual([12,12])
})
