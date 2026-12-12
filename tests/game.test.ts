import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/gameStore'
import type { Actor } from '../src/core/posts'

function scene() {
  let value = .99
  const g = new Game(42, () => value, 'original')
  const p = g.posts[0]
  g.enter(p)
  return { g, p, draw: (n: number) => { value = n } }
}
function eighty() {
  const s = scene()
  s.p.heat = s.p.anger = 50
  s.p.chaos = 17
  expect(s.g.reply(s.p.comments[0], 'aggressive', '能解释一下吗？')).toBe(true)
  const c = s.p.comments.at(-1)!
  expect([c.points, s.g.score, s.g.coins, s.g.now]).toEqual([80, 80, 80, 1000])
  return { ...s, c }
}

describe('同一条 80 分回复的三种去向', () => {
  it('入场前退帖免查，重复结案不改账', () => {
    const { g, p, c } = eighty()
    g.leave()
    p.begin(g.now)
    g.settle(p,c,true)
    expect([c.status,p.pending(),g.settledScore,g.coins,g.score]).toEqual(['cleared',0,80,80,80])
    expect(g.audit[0]).toContain('退帖免查')
    expect(g.posts.filter(post=>g.feed.includes(post.id))).toHaveLength(5)
    expect(g.feed).not.toContain(p.id)
  })
  it.each([[.99,80,'cleared'],[.1,40,'violated']] as const)('先登记，在 B 帖时用实际巡逻时钟结案 %s', (roll, net, status) => {
    const { g,p,c,draw } = eighty()
    p.begin(g.now); g.leave()
    const other = g.posts.find(post=>post.id===g.feed[1])!
    g.enter(other)
    draw(roll)
    expect(g.backgroundCount).toBe(1)
    g.clock.advance(4499)
    expect(c.status).toBe('pending_mod')
    g.clock.advance(1)
    g.settle(p,c,true)
    expect([c.status,g.settledScore,g.score,g.coins,g.backgroundCount]).toEqual([status,net,net,80,0])
    expect(g.current).toBe(other)
  })
  it('锁定十条，新四条离帖后再查，弹幕不占位置', () => {
    const {g,p} = scene()
    for (let i=2; i<10; i++) p.add(null,'A',1,'main',0)
    p.begin(0)
    for (let i=0; i<4; i++) p.add(null,'B',1,'main',0).bursts=['旁听']
    expect([p.locked.length,p.backlog.length]).toEqual([10,4])
    g.leave()
    g.clock.advance(15000)
    expect([p.locked.length,p.backlog.length,p.pending()]).toEqual([4,0,4])
    g.clock.advance(6000)
    expect([p.scanAt,p.pending(),p.comments.length]).toEqual([0,0,14])
  })
})
describe('技能、暂停与优先级', () => {
  it('退 A、购买、进 B 发言，A 在后台判罚且钱包保留购技余额', () => {
    const {g,p,c,draw} = eighty()
    g.coins += 150
    p.begin(g.now); g.leave()
    g.clock.pauses.add('skills')
    expect(g.buy(1)).toBe(true)
    expect(g.buy(1)).toBe(false)
    g.clock.resume('skills')
    const other = g.posts.find(post=>post.id===g.feed[1])!
    g.enter(other); draw(.1)
    g.reply(other.comments[0],'mild','先听听。')
    const coins = g.coins
    g.clock.advance(3500)
    expect([g.current,c.status,g.backgroundCount,g.coins]).toEqual([other,'violated',0,coins])
    expect(g.notes.join('')).toContain(p.story.title)
  })
  it('小号到期后旧评保留归属，再查大号仍会标记', () => {
    const {g,p,draw} = scene()
    g.learned.push(1)
    g.switchAlt()
    g.reply(p.comments[0],'classic','小号')
    const alt = p.comments.at(-1)!
    g.clock.advance(14000)
    expect([g.alt,g.altCd]).toEqual([false,45000])
    g.reply(p.comments[0],'classic','大号')
    const main = p.comments.at(-1)!
    g.carnival=40; draw(0)
    g.settle(p,alt,true)
    expect([alt.author,p.altBanned,g.carnival,g.marks]).toEqual(['alt',true,40,0])
    g.settle(p,main,true)
    expect([main.author,g.marks,g.carnival]).toEqual(['main',1,60])
  })
  it('对同一个账号的不同楼层阴阳仅回一次，换人可再回', () => {
    const {g,p} = scene()
    g.learned.push(4)
    const pro: Actor = {...p.actors[0],pro:true}
    const a=p.add(pro,'第一楼'), b=p.add(pro,'第二楼'), c=p.add({...pro},'另一人')
    g.reply(a,'sarcastic','A'); expect(g.mood).toBe(85)
    g.reply(b,'sarcastic','B'); expect(g.mood).toBe(85)
    g.reply(c,'sarcastic','C'); expect(g.mood).toBe(89) // third second includes natural decay
  })
  it.each([[.84,true,92],[.85,false,80]] as const)('举报把目标移到满队队首，结果按 85/15 结算 %s',(roll,banned,mood)=>{
    const {g,p,draw}=scene()
    g.learned.push(7)
    for(let i=2;i<10;i++) p.add(null,'普通楼',1,'main')
    p.begin(0)
    const pro=p.add({...p.actors[0],pro:true},'我有意见')
    g.report(pro)
    expect([p.locked.length,p.locked[0],p.backlog[0]?.id,p.reportUsed]).toEqual([10,pro,10,true])
    draw(roll); g.clock.advance(1500)
    expect([pro.actor?.banned,pro.actor?.marked,g.mood]).toEqual([banned,!banned,mood])
  })
  it('30 可用常规，29 只剩两种红温话术', () => {
    const {g} = scene()
    g.mood=30; expect(g.available).toContain('mild')
    g.mood=29; expect(g.available).toEqual(['red_focus','red_aoe'])
  })
  it('第三个标记单独触发封号，冻结两套时长',()=>{
    const {g,p,draw}=scene()
    g.marks=2; g.carnival=25; draw(.1)
    const c=p.add(null,'待查',1,'main',80,'aggressive')
    g.score=g.coins=80
    g.settle(p,c,true)
    g.settle(p,c,true)
    g.clock.advance(5000)
    expect([g.ending,g.marks,g.carnival,g.score,g.coins,g.settledScore,g.clock.realPlayMs,g.now])
      .toEqual(['banned',3,45,40,80,40,0,0])
  })
  it('前台心情归零即退网，重开重置资源和技能',()=>{
    const {g}=scene()
    g.mood=1; g.coins=180; g.learned.push(1)
    g.clock.advance(4500)
    expect([g.ending,g.now,g.clock.realPlayMs]).toEqual(['burnout',3000,3000])
    const fresh=new Game(g.seed)
    expect([fresh.mood,fresh.carnival,fresh.coins,fresh.score,fresh.learned,fresh.ending]).toEqual([80,0,0,0,[],null])
  })
  it('手动刷新冷却 5 秒，保留五类话题并使用新的帖子 ID',()=>{
    const g=new Game(123)
    const old=g.feed.slice()
    g.refresh()
    expect(g.feed.some(id=>old.includes(id))).toBe(false)
    const first=g.feed.slice()
    g.clock.advance(4999); g.refresh()
    expect(g.feed).toEqual(first)
    g.clock.advance(1); g.refresh()
    expect(g.feed.some(id=>first.includes(id))).toBe(false)
    expect(new Set(g.posts.map(p=>p.story.topic)).size).toBe(5)
    expect(g.posts.every(p=>!p.story.title.includes('['))).toBe(true)
  })
  it('帖内 2999ms 转主页 1ms 不会触发主页降温，切回帖内立即按较短周期扣心情', () => {
    const {g} = scene()
    g.carnival=20; g.clock.advance(2999); g.leave(); g.clock.advance(1)
    expect([g.carnival,g.mood]).toEqual([20,80])
    g.enter(g.posts[0]); expect(g.mood).toBe(79)
  })
  it('同刻标记优先于降温和心情衰减，触发封号后终止计时', () => {
    const {g,p,draw}=scene()
    p.comments.splice(0)
    p.add(null,'第一条',0,'main',0)
    p.add(null,'会被标记',0,'main',80,'aggressive')
    p.begin(0); g.leave(); g.carnival=82; draw(.1)
    g.clock.advance(2900)
    g.clock.advance(1000)
    expect([g.ending,g.carnival,g.marks,g.now,g.clock.realPlayMs]).toEqual(['banned',100,1,3000,3000])
  })
  it('警告暂停同刻剩余巡逻，确认后继续；终局优先于发送耗时', () => {
    const {g,p,draw}=scene()
    p.comments.splice(0)
    p.add(null,'A',0,'main',80,'aggressive'); p.begin(0); g.leave()
    const b=g.posts.find(post=>post.id===g.feed[1])!
    g.enter(b); b.begin(0); draw(.1); g.carnival=50
    g.clock.advance(1500)
    expect([g.marks,b.lastScan,g.now]).toEqual([1,0,1500])
    g.acknowledge()
    expect([b.lastScan,g.now]).toEqual([1,1500])
    g.carnival=99
    g.reply(b.comments[0],'aggressive','最后一条')
    expect([g.ending,g.now]).toEqual(['banned',1500])
  })
})
