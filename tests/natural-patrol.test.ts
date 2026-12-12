import {expect,it} from 'vitest'
import {Game} from '../src/core/gameStore'
import {Post,interactive} from '../src/core/posts'
import {stories} from '../src/data/feed'
import {seeded} from '../src/core/rng'

function setup(seed:number,boss=false) {
  const game=new Game(seed,()=>.99)
  const room=new Post(-20,stories.find(s=>s.short && !s.baitPoster)!,boss)
  game.posts.push(room)
  game.enter(room)
  const rival=room.comments[2]
  rival.text='我看你还是没看完吧'
  return {game,room,rival}
}
const unlucky=Array.from({length:256},(_,i)=>i).find(i=>seeded(i ^ 0x71af3)()<.05)!

it('没买举报：刚对线的职业串子可被巡逻封禁，保留玩家的待审楼，不送举报收益',()=>{
  const {game:g,room:p,rival:c}=setup(unlucky)
  const a=c.actor!
  expect(g.reply(c,'classic','不是，前半句呢？')).toBe(true)
  const own=p.comments.find(x=>!x.actor)!
  p.queueReply('thread',a,own.id,'迟来的回信',12000)
  p.begin(g.now)
  g.clock.advance(4500)
  expect(p.lastBan?.id).toBe(c.id)
  expect(p.scanAt).toBeGreaterThan(g.now)
  expect(p.pending()).toBe(1)
  expect(g.notes.some(n=>n.includes('巡逻封禁'))).toBe(true)
  expect(g.learned).toEqual([])
  expect(g.provokedActors.size).toBe(0)
  expect(g.moodEvents.some(e=>e.amount>0)).toBe(false)
  expect(interactive(a)).toBe(false)
  expect(g.choices(c)).toEqual([])
  expect(g.reply(c,'classic','再问一句')).toBe(false)
  expect(p.pendingReplies.some(r=>r.actor===a)).toBe(false)
  const count=p.comments.filter(f=>f.actor===a).length
  g.clock.advance(30000)
  expect(p.comments.filter(f=>f.actor===a)).toHaveLength(count)
  expect(own.status).toBe('cleared')
})

it('后台也审查 NPC；独立抽值不挪用玩家的判定，热搜最后一人不白送',()=>{
  const {game:g,room:p,rival:c}=setup(unlucky)
  g.reply(c,'classic','前半句呢？')
  p.begin(g.now)
  g.leave()
  g.clock.advance(12000)
  expect(c.actor?.banned).toBe(true)
  expect(g.audit.some(s=>s.includes('巡逻抽值 0.990'))).toBe(true)
  const {game,room,rival}=setup(unlucky,true)
  room.comments[3].actor!.blocked=true
  rival.actor!.lastExchangeAt=game.now
  room.begin(game.now)
  game.clock.advance(6000)
  expect(rival.actor?.marked).toBe(true)
  expect(interactive(rival.actor)).toBe(true)
  expect(room.archived).toBe(false)
})

it('512 组对照：安静路人不受罚，激烈路人也有风险，点名和已标记的串子更危险',()=>{
  const counts={calm:0,ordinary:0,pro:0,mention:0,marked:0}
  for(let seed=0;seed<512;seed++) {
    for(const key of Object.keys(counts) as (keyof typeof counts)[]) {
      const {game:g,room:p,rival:c}=setup(seed)
      const a=c.actor!
      a.pro=key!=='ordinary' && key!=='calm'
      a.marked=key==='marked'
      a.lastExchangeAt=g.now
      c.mentioned=key==='mention'||key==='marked'
      if(key==='calm') c.tier='mild'
      p.begin(g.now)
      g.clock.advance(4500)
      if(a.banned) counts[key]++
    }
  }
  console.log('同一楼首次巡逻封禁数 / 512',counts)
  expect(counts.calm).toBe(0)
  expect(counts.ordinary).toBeGreaterThan(0)
  expect(counts.ordinary).toBeLessThan(40)
  expect(counts.pro).toBeGreaterThan(85)
  expect(counts.mention).toBeGreaterThan(counts.pro)
  expect(counts.marked).toBeGreaterThan(counts.mention)
  expect(counts.marked).toBeLessThan(390)
})
