import { expect, it } from 'vitest'
import { Game } from '../src/core/gameStore'
import { interactive } from '../src/core/posts'
import { topics, type Topic } from '../src/data/schema'

type Strategy = '同楼强攻' | '换楼强攻' | '三句换帖' | '混合留帖'

function replay(seed: number, topic: Topic, strategy: Strategy, pace:'v050'|'current', limit:number) {
  const g = new Game(seed,undefined,pace)
  let turns = 0
  const advance = (ms: number) => {
    const end = Math.min(limit, g.now + ms)
    while (g.now < end && !g.ending) {
      if (g.warning) g.acknowledge()
      else g.clock.advance(end - g.now)
    }
    while (g.warning && !g.ending) g.acknowledge()
  }
  while (!g.ending && g.now < limit) {
    if (!g.current) {
      const post = g.posts.find(p => g.feed.includes(p.id) && p.story.category === topic)!
      g.enter(post)
      turns = 0
    }
    const p = g.current!
    advance(2000)
    if (g.ending || g.now >= limit) break
    const floors = p.comments.filter(c => interactive(c.actor))
    const target = strategy === '换楼强攻' ? floors[turns % floors.length] : floors[0]
    const tier = g.red ? 'red_focus' : strategy !== '混合留帖' || turns % 3 === 0 ? 'aggressive' : turns % 3 === 1 ? 'classic' : 'mild'
    const line = g.choices(target).find(x => x.tier === tier)!
    if (!g.reply(target, tier, line.text)) throw Error('回放未成功发送')
    while (g.warning && !g.ending) g.acknowledge()
    if (++turns === 3 && strategy === '三句换帖' && !g.ending) {
      g.leave()
      advance(6000)
    }
  }
  if(limit>90000 && !g.ending) throw Error('终局对照超时')
  return { score:g.finalScore, settled:g.settledScore, bonus:g.survivalBonus, sent:g.sentCount, banned:g.marks >= 3 }
}

it.each([90000,900000])('五话题配对回放，90 秒快照或完整战报（上限 %i ms）', limit => {
  for(const pace of ['v050','current'] as const) {
    const rows = (['同楼强攻','换楼强攻','三句换帖','混合留帖'] as const).map(strategy => {
      const runs = topics.flatMap(topic => Array.from({length:128}, (_,i) => replay(i+1,topic,strategy,pace,limit)))
      const percentile = (field:'score'|'settled'|'bonus'|'sent', q:number) =>
        runs.map(r => r[field]).sort((a,b) => a-b)[Math.floor(runs.length*q)]
      return {strategy, n:runs.length, median:percentile('score',.5), p90:percentile('score',.9),
        settled:percentile('settled',.5), bonus:percentile('bonus',.5), sent:percentile('sent',.5), threeMarks:runs.filter(r=>r.banned).length}
    })
    console.log('同帖刷屏对照', pace, JSON.stringify(rows))
    for(const spam of rows.slice(0,2)) {
      if(pace==='v050') expect(spam.median).toBeGreaterThan(rows[2].median)
      else for(const measured of rows.slice(2)) {
        expect(spam.p90).toBeLessThan(measured.median)
        expect(spam.settled).toBeLessThan(measured.settled)
        expect(spam.threeMarks).toBeGreaterThan(measured.threeMarks)
      }
    }
  }
}, 90000)
