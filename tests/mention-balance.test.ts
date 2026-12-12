import {expect,it} from 'vitest'
import {Game} from '../src/core/gameStore'
import {Post} from '../src/core/posts'
import {stories} from '../src/data/feed'

// Same opening board, one guaranteed rival, no purchases, one minute in the thread.
function sample(seed:number, interval:number) {
  const game=new Game(seed)
  const post=new Post(8000,{...stories[seed%stories.length],baitPoster:true})
  game.posts.push(post)
  game.enter(post)
  let next=0
  while(game.now<60000 && !game.ending) {
    if(game.warning) { game.acknowledge();continue }
    if(game.now<next) { game.clock.advance(Math.min(next,60000)-game.now);continue }
    const tier=game.red?'red_focus':'classic'
    const option=game.choices(post.composer).find(o=>o.tier===tier)!
    game.comment(tier,option.text)
    next+=interval
  }
  const mentions=post.comments.filter(c=>c.text.startsWith('@你 '))
  const loss=game.notes.reduce((sum,n)=>sum+Number(n.match(/@ 了你，心情 −(\d+)/)?.[1]??0),0)
  return {count:mentions.length,loss,mood:game.mood,repeat:mentions.length-new Set(mentions.map(c=>c.parent)).size}
}

it.each([60000,8000])('同帖阅读一分钟，主动发言间隔 %i 毫秒',interval=>{
  const rows=Array.from({length:200},(_,i)=>sample(i+1,interval))
  const mean=(key:keyof typeof rows[number])=>rows.reduce((n,row)=>n+row[key],0)/rows.length
  console.log('点名回放',interval,{n:rows.length,count:mean('count'),loss:mean('loss'),mood:mean('mood'),repeat:mean('repeat')})
  expect(mean('count')).toBeGreaterThan(0)
  expect(mean('repeat')).toBe(0)
  expect(mean('count')).toBeLessThanOrEqual(interval===60000?1:2.2)
  expect(mean('loss')).toBeLessThan(interval===60000?6:12)
})

it('再进帖只看不说不会翻旧楼，低心情点名保留厚脸皮减伤',()=>{
  const g=new Game(17,()=>.99)
  const p=new Post(500,{...stories[0],baitPoster:true})
  g.posts.push(p)
  g.enter(p)
  g.comment('classic','先说一句')
  g.leave()
  g.enter(p)
  g.clock.advance(15000)
  expect(p.comments.some(c=>c.text.startsWith('@你 '))).toBe(false)
  g.learned=[3]
  g.mood=25
  g.comment('classic','刚才忘了说')
  g.clock.advance(12000)
  expect(p.comments.find(c=>c.text.startsWith('@你 '))?.receipt).toBe('点名 · 心情 −2')
})
