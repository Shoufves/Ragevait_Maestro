import {expect,it,vi} from 'vitest'
import {Game} from '../src/core/gameStore'
import {modes,pingChance,type Difficulty} from '../src/core/difficulty'
import {Post} from '../src/core/posts'
import {tutorialScene} from '../src/data/tutorialScene'
import {subjectLines} from '../src/data/threadLines'
import {getCombinedLeaderboard,recordLeaderboardRun,SEED_LEADERBOARD} from '../src/core/leaderboard'
import {tiers,type Tier} from '../src/core/calculator'

const levels=Object.keys(modes) as Difficulty[]
function room(level:Difficulty,seed=5,boss=false) {
  const g=new Game(seed,()=>.99,'current',[],[],false,[],level)
  const p=new Post(-1,{...tutorialScene,exclusiveDeck:false,baitPoster:true,openingReplies:undefined},boss)
  g.posts.push(p)
  g.enter(p)
  return {g,p}
}

it.each(levels)('%s 主动退出冻结当前总分，不提前判定待查发言或补发奖励',level=>{
  const {g,p}=room(level)
  g.comment('classic','先说一句')
  g.clock.advance(3900)
  g.clock.pauses.add('meta')
  const snapshot=[g.now,g.score,g.survivalBonus,g.mood,g.carnival,p.pending()]
  expect(g.score).toBeGreaterThan(0)
  expect(g.survivalBonus).toBeGreaterThan(0)
  g.retire()
  g.clock.resume('meta')
  g.clock.advance(60000)
  g.retire()
  expect(g.ending).toBe('retired')
  expect([g.now,g.score,g.survivalBonus,g.mood,g.carnival,p.pending()]).toEqual(snapshot)
  expect(g.finalScore).toBe(snapshot[1]+snapshot[2])
})

it('主动退出不能改写自然结局',()=>{
  const {g}=room('hard')
  g.mood=1
  g.clock.advance(g.moodInterval)
  g.retire()
  expect(g.ending).toBe('burnout')
})

it.each(levels)('%s 阅读保护、开口结束保护、暂停与无人发言',level=>{
  const {g,p}=room(level)
  const {grace,room:interval}=modes[level]
  g.clock.advance(grace+interval-100)
  expect(g.mood).toBe(80)
  g.clock.advance(100)
  expect(g.mood).toBe(79)
  g.clock.pauses.add('reply');g.clock.advance(90000)
  expect(g.mood).toBe(79)
  g.clock.resume('reply');g.clock.advance(90000)
  expect(p.comments.filter(c=>c.mentioned)).toHaveLength(0)
  const early=room(level).g
  early.comment('classic','录屏在哪儿？')
  expect(early.readingGrace).toBe(0)
  early.clock.advance(interval-1000)
  expect(early.mood).toBe(79)
})

it.each(levels)('%s 预览与实际发言一致，不把破防、封顶或冷却算成必得',level=>{
  for(const tier of ['mild','classic','aggressive','sarcastic'] as const) {
    for(const index of [0,1]) {
      const {g,p}=room(level)
      g.learned.push(4)
      g.mood=98
      const c=p.comments[index],text='等下，我找下完整录屏。'
      if(index) c.actor!.primed=true
      const f=g.forecast(p,c,tier,text)
      expect(g.reply(c,tier,text)).toBe(true)
      expect([g.score,g.coins,g.carnival,g.mood]).toEqual([f.points,f.points,f.risk,98+f.moodDelta+f.breakGain])
      if(index) {
        expect(f.breakGain).toBe(2)
        expect(g.forecast(p,c,tier,text).breakGain).toBe(0)
      }
    }
  }
})

it('同场只开一次楼，240 个种子 × 三档，比较阅读负担和首次点名',()=>{
  const results=levels.map(level=>{
    let mentions=0,loss=0,risk=0
    for(let i=1;i<=240;i++) {
      const {g,p}=room(level,i)
      g.comment('classic','等一下我有原片')
      g.clock.advance(30000)
      const count=p.comments.filter(c=>c.mentioned).length
      expect(count).toBeLessThanOrEqual(1)
      mentions+=count
      loss+=80-g.mood
      for(let j=0;j<5;j++) g.comment('classic','有没有没剪的')
      risk+=g.carnival
    }
    return {level,mentions,loss:loss/240,risk:risk/240}
  })
  console.log('同种子对比',JSON.stringify(results))
  for(const key of ['mentions','loss','risk'] as const) {
    expect(results[0][key]).toBeLessThan(results[1][key])
    expect(results[1][key]).toBeLessThan(results[2][key])
  }
  expect(results[2].mentions).toBe(240)
},30000)

it.each(['easy','normal'] as const)('%s 同一发言在热搜只能抽一次，重入不再点名',level=>{
  for(const roll of [0,.99]) {
    const {g,p}=room(level,77,true)
    const draw=vi.spyOn(g as unknown as {pingRoll:()=>number},'pingRoll').mockReturnValue(roll)
    const f=g.forecast(p,p.comments[0],'aggressive')
    expect(f.ping).toBe(pingChance(level,'aggressive',true,true))
    g.reply(p.comments[0],'aggressive','你看回放了吗')
    g.clock.advance(modes[level].firstPing-100)
    expect(draw).not.toHaveBeenCalled()
    g.clock.advance(60000)
    g.leave();g.enter(p);g.clock.advance(45000)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(p.comments.filter(c=>c.mentioned)).toHaveLength(roll?0:1)
  }
})

it('上下文只继承紧邻的一句，十二组各六档、每档三种不同接法',()=>{
  const distinct=new Set<string>()
  for(const subject of ['凑单','退租','工位','配送费','少冰','补位','复奏','保底','亮屏','掉帧','弹幕','时间戳']) {
    for(const tier of Object.keys(tiers) as Tier[]) {
      const lines=subjectLines(subject,tier)
      expect(lines).toHaveLength(3)
      expect(subjectLines('真的吗',tier,[subject])).toEqual(lines)
      expect(subjectLines('真的吗',tier,[subject,'我没听清'])).toEqual([])
      lines.forEach(line=>distinct.add(line))
    }
  }
  expect(distinct.size).toBe(216)
  expect(subjectLines('下班了','classic',['保底'])).toEqual(subjectLines('下班','classic'))
})

it('旧战绩保留在困难；个人最高分、名次和容量按难度分开',()=>{
  let data='[]'
  vi.stubGlobal('localStorage',{getItem:()=>data,setItem:(_:string,value:string)=>{data=value}})
  try {
    const old=SEED_LEADERBOARD[0]
    recordLeaderboardRun(old)
    for(const level of ['easy','normal'] as const) {
      const result=recordLeaderboardRun({...old,score:500,difficulty:level})
      expect(result.isPersonalBest).toBe(true)
      expect(result.placement).toBe(7)
    }
    for(let i=0;i<55;i++) recordLeaderboardRun({...old,difficulty:'easy',score:600+i})
    expect(getCombinedLeaderboard(false,'hard')).toHaveLength(1)
    expect(getCombinedLeaderboard(false,'normal')).toHaveLength(1)
    expect(getCombinedLeaderboard(false,'easy')).toHaveLength(50)
  } finally {vi.unstubAllGlobals()}
})
