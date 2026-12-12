import {expect,it,vi} from 'vitest'
import {Game} from '../src/core/gameStore'
import {secrets,secretRoutes,returnWhisper} from '../src/data/secrets'
import {checkGameAchievements,loadAchievements,saveAchievements} from '../src/core/achievements'
import {Post,type Comment} from '../src/core/posts'
import {stories} from '../src/data/feed'
import {isChant} from '../src/data/threadLines'

for(const story of secrets) for(const {tier,opener,lines} of secretRoutes(story)) {
  it(story.id+' / '+tier+'：在实际菜单里按父楼走完十二层，收尾不接通用回嘴',()=>{
    const game=new Game(5,()=>.99),p=new Post(-10,story,true)
    p.bossGoal=story.secret.goal
    game.posts.push(p)
    game.enter(p)
    let target=p.composer
    const script=[opener,...lines]
    for(let i=0;i<script.length;i+=2) {
      const choice=game.choices(target).find(o=>o.tier===(i?'classic':tier))!
      expect(choice.text).toBe(script[i])
      expect(game.reply(target,choice.tier,choice.text)).toBe(true)
      const own=p.comments.filter(c=>c.author==='main').at(-1)!
      expect(own.diverted).toBe(false)
      game.clock.advance(5000)
      const reply=p.comments.find(c=>c.parent===own.id && c.actor && !c.text.startsWith('@你 '))
      expect(reply?.text).toBe(script[i+1])
      if(reply) target=reply
    }
    expect(game.ending).toBeNull()
  })
}

it('第四面墙忽略短暂切换，长时间离开不显示精确时长',()=>{
  for(const ms of [NaN,Infinity,-1,0,2999]) expect(returnWhisper(ms)).toBe('')
  expect(returnWhisper(3000)).toContain('3 秒')
  expect(returnWhisper(17999)).toContain('17 秒')
  expect(returnWhisper(60000)).toContain('好一阵子')
})

it('第四面墙的楼主延迟读出一条没发过的选项，不吃掉它也不顶掉真正的接话',()=>{
  const g=new Game(127,()=>.99),p=g.featured!
  g.enter(p)
  const menu=g.choices(p.composer)
  const send=menu.find(o=>o.tier==='classic')!
  const other=menu.find(o=>o.tier==='mild')!
  g.reply(p.composer,send.tier,send.text,menu)
  const own=p.comments.at(-1)!
  g.clock.advance(5000)
  const floor=p.comments.find(c=>c.parent===own.id)!
  expect(floor.text).toBe(p.story.short!.thread[0])
  g.clock.advance(5000)
  const echo=p.comments.filter(c=>c.text.includes(other.text))
  expect(echo).toHaveLength(1)
  expect(echo[0]).toMatchObject({parent:own.id,actor:p.comments[0].actor,ambient:true})
  expect(g.choices(floor).some(o=>o.text===p.story.short!.thread[1])).toBe(true)
  expect(g.choices(p.composer)).toContainEqual(other)
})

it('普通信息流按固定种子抽样，五个话题都能看到配图，纯文字帖仍占多数',()=>{
  const total=new Map<string,number>()
  let illustrated=0
  for(let seed=0;seed<1000;seed++) {
    const g=new Game(seed)
    for(const id of g.feed) {
      const story=g.posts.find(p=>p.id===id)!.story
      if(!story.image) continue
      illustrated++
      total.set(story.category,1+(total.get(story.category)??0))
    }
  }
  console.log('首页 5000 条普通帖配图',illustrated,Object.fromEntries(total))
  expect(total.size).toBe(5)
  expect(Math.min(...total.values())).toBeGreaterThan(200)
  expect(illustrated).toBeGreaterThan(1800)
  expect(illustrated).toBeLessThan(2500)
})

it('彩蛋独立抽取，兴趣不改变命中、种类或热搜阈值，普通五席保留',()=>{
  let hits=0
  const ids=new Set<string>()
  for(let seed=0;seed<1000;seed++){
    const a=new Game(seed), b=new Game(seed,undefined,'current',[],['职场打工人','AI大模型'])
    expect(a.featured?.story.id).toBe(b.featured?.story.id)
    expect(a.nextTrendScore).toBe(b.nextTrendScore)
    if(!a.featured) continue
    hits++
    ids.add(a.featured.story.id)
    expect(a.visibleFeed).toHaveLength(6)
    expect(a.bossPosts.size).toBe(0)
    expect(a.featured.bossGoal).toBeGreaterThan(800)
    expect(a.feed).toHaveLength(5)
  }
  expect(hits).toBeGreaterThan(15)
  expect(hits).toBeLessThan(50)
  expect(ids).toEqual(new Set(secrets.map(s=>s.id)))
  const known=secrets.map(s=>s.id)
  expect(new Game(3,undefined,'current',[],[],false,known).featured).toBeTruthy()
  const remaining=new Game(3,undefined,'current',[],[],false,known.slice(0,2)).featured!
  expect(remaining.story.id).toBe(known[2])
},20000)

it('未读彩蛋随刷新离开，进入后跨刷新保留；置顶热搜和拉黑不影响挑战',()=>{
  const g=new Game(3,()=>.99), p=g.featured!
  const other=new Game(3)
  const old=other.featured!
  other.refresh()
  expect(other.posts).not.toContain(old)
  g.enter(p)
  expect(p.story.secret?.kind).toBe('speakers')
  g.learned=[9]
  p.actors[0].blocked=true
  expect(g.block(p.comments[2])).toBe(true)
  g.settle(p,p.add(null,'再等等',0,'main',3000),false)
  expect(p.archived).toBe(false)
  g.leave()
  g.refresh()
  expect(g.visibleFeed.slice(0,2)).toEqual([g.pinned!.id,p.id])
  expect(g.bossPosts.size).toBe(1)
  g.enter(p)
  expect(g.current).toBe(p)
})

it('十层挑战必须同一条正题链，不能拼两条短链、违规楼或复读楼；解锁只存一次',()=>{
  const g=new Game(127,()=>.99),p=g.featured!
  g.enter(p)
  expect(p.story.secret?.kind).toBe('chain')
  const append=(parent:Comment)=>{
    const response=p.add(p.actors[1],'回信',parent.id)
    const own=p.add(null,'回信的回信',response.id,'main',40)
    g.settle(p,own,false)
    return own
  }
  const root=(text:string,violation=false)=>{
    const c=p.add(null,text,0,'main',1800)
    g.settle(p,c,violation)
    return c
  }
  const x=root('67676767'),y=root('违规',true)
  const flood=p.add(null,'刷屏',0,'main',1800);flood.flood=1;g.settle(p,flood,false)
  const deleted=p.add(null,'删掉',0,'main',1800);g.settle(p,deleted,false,false,true)
  expect(p.secretProgress?.score).toBe(0)
  for(let line of [x,y,deleted,flood]) for(let n=0;n<5;n++) line=append(line)
  expect(p.secretProgress?.progress).toBe(0)
  let a=root('开场'),b=root('开场二')
  for(let n=0;n<3;n++){a=append(a);b=append(b)}
  expect(p.secretProgress?.progress).toBe(6)
  expect(g.clearedSecrets.size).toBe(0)
  const store=loadAchievements()
  checkGameAchievements(g,store)
  append(append(a))
  expect(p.archived).toBe(true)
  expect(g.featured).toBeNull()
  expect(g.practice).toBe(3)
  expect(checkGameAchievements(g,store,1234).map(a=>a.id)).toEqual([p.story.id])
  expect(checkGameAchievements(g,store)).toEqual([])
  const storage=new Map()
  vi.stubGlobal('localStorage',{setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k)})
  try {
    expect(saveAchievements(store)).toBe(true)
    expect(loadAchievements().unlocked).toContainEqual({id:p.story.id,unlockedAt:1234})
  } finally {vi.unstubAllGlobals()}
})

it('三条独立分支需要三次主动开楼并收到回信再追评，光有净分不行',()=>{
  const g=new Game(260,()=>.99),p=g.featured!
  g.enter(p)
  expect(p.story.secret?.kind).toBe('branches')
  for(let i=1;i<=3;i++) {
    const root=p.add(null,'主动开楼',0,'main',800)
    g.settle(p,root,false)
    expect(p.archived).toBe(false)
    const npc=p.add(p.actors[1],'回信',root.id)
    for(let n=0;n<2;n++) g.settle(p,p.add(null,'追评',npc.id,'main',15),false)
    expect(p.secretProgress?.progress).toBe(i)
  }
  expect(p.archived).toBe(true)
  expect(g.clearedSecrets.has(p.story.id)).toBe(true)
})

it.each([3,127,260])('实际菜单与时钟可打通彩蛋，不直接写入分数或进度 %i',seed=>{
  const game=new Game(seed,()=>.99),p=game.featured!
  game.enter(p)
  const send=(target:Comment,tier:'classic'|'aggressive'='classic')=>{
    const line=game.choices(target).find(o=>o.tier===tier)!
    expect(game.reply(target,tier,line.text)).toBe(true)
    const mine=p.comments.filter(c=>c.author==='main').at(-1)!
    game.clock.advance(5000)
    return p.comments.find(c=>c.actor && c.parent===mine.id && !c.text.startsWith('@你'))!
  }
  if(seed===3) {
    game.clock.advance(24000)
    const actors=new Set()
    for(const c of [...p.comments]) if(!actors.has(c.actor)){
      actors.add(c.actor)
      send(c)
    }
  } else if(seed===127) {
    let next=send(p.composer)
    for(let i=0;i<5;i++) next=send(next)
  } else {
    for(let i=0;i<3;i++) send(send(p.composer))
  }
  for(let i=0;i<6 && p.comments.reduce((n,c)=>n+c.points,0)<p.bossGoal;i++) {
    send(p.comments[i%2?2:0],i<2?'aggressive':'classic')
  }
  game.leave()
  expect(game.ending).toBeNull()
  expect(p.secretProgress).toMatchObject({done:true})
  expect(p.archived).toBe(true)
})

it('连续硬拐时仍有原帖路人，正题主动开楼优先，旧队列不跨楼、不复读',()=>{
  let ambient=0,diverted=0
  for(const [i,story] of stories.entries()){
    const g=new Game(i,()=>.99),p=new Post(8000,story)
    g.posts.push(p);g.enter(p)
    const bait=/67|six seven|六七/i.test(story.title)?'What about 原神？':'67676767'
    for(let j=0;j<4;j++) {
      g.comment('classic',bait)
      g.clock.advance(5000)
    }
    const discussion=p.comments.filter(c=>c.ambient)
    ambient+=discussion.length
    diverted+=discussion.filter(c=>c.diverted).length
    const chants=p.comments.filter(c=>c.actor && c.diverted && !c.text.startsWith('@你'))
    expect(chants.filter(c=>isChant(c.text)).length).toBeLessThanOrEqual(1)
    expect(new Set(chants.map(c=>c.text)).size,story.id).toBe(chants.length)
    g.comment('classic',bait)
    g.comment('classic',bait)
    const topic=g.choices(p.composer).find(c=>c.tier==='mild')!
    g.comment(topic.tier,topic.text)
    const root=p.comments.at(-1)!
    expect(root.diverted,story.id).toBe(false)
    expect(p.topicUntil,story.id).toBe(p.readingMs+30000)
    g.clock.advance(4900)
    const response=p.comments.find(c=>c.id>root.id && c.actor && !c.ambient && !c.text.startsWith('@你'))!
    expect(response,story.id).toMatchObject({parent:root.id,diverted:false})
    g.clock.advance(51000)
    const offTopic=p.comments.filter(c=>c.id>root.id && c.ambient && c.diverted)
    expect(offTopic,story.id).toHaveLength(0)
    const lines=p.comments.filter(c=>c.ambient).map(c=>c.text)
    expect(new Set(lines).size,story.id).toBe(lines.length)
  }
  expect(ambient).toBeGreaterThanOrEqual(stories.length)
  expect(diverted).toBe(0)
  console.log('连续硬拐',stories.length,'帖，围观',ambient,'跑题',diverted)
},30000)

it('接路人硬拐后主动回到原帖：追评只在原链，退帖再进也不会重新带偏',()=>{
  const g=new Game(41,()=>.99),p=new Post(701,{...stories[0],troll:'67676767',baitPoster:true,short:{thread:[]}})
  g.posts.push(p)
  g.enter(p)
  const npc=p.comments[2]
  expect(npc.diverted).toBe(true)
  const response=g.choices(npc).find(o=>o.tier==='aggressive')!
  expect(response.text).toContain('67')
  g.reply(npc,response.tier,response.text)
  const detour=p.comments.at(-1)!
  expect(detour.diverted).toBe(true)
  const mild=g.choices(p.composer).find(o=>o.tier==='mild')!
  g.comment(mild.tier,mild.text)
  const main=p.comments.at(-1)!
  expect(main.diverted).toBe(false)
  g.leave()
  g.enter(p)
  g.clock.advance(4500)
  expect(p.comments.at(-1)).toMatchObject({parent:main.id,diverted:false})
  g.clock.advance(50000)
  expect(p.comments.filter(c=>c.parent===detour.id)).toHaveLength(1)
  expect(p.comments.filter(c=>c.id>main.id && c.diverted && c.parent!==detour.id)).toHaveLength(0)
  expect(p.comments.some(c=>c.ambient && !c.diverted)).toBe(true)
})

it('普通帖换人后温和接正题减轻点名，硬拐与热搜不享受',()=>{
  function hit(boss:boolean,diverted:boolean){
    const g=new Game(0,()=>.99),p=new Post(700,{...stories[0],baitPoster:true},boss)
    g.posts.push(p)
    g.enter(p)
    g.reply(p.comments[0],'classic',p.story.replies.classic)
    const target=diverted?p.add(p.actors[1],'67676767'):p.comments[1]
    g.reply(target,'mild',g.choices(target)[0].text)
    g.clock.advance(16000)
    const note=g.notes.find(n=>n.includes('@ 了你'))
    expect(note).toBeDefined()
    return note?.slice(-2)
  }
  expect(hit(false,false)).toBe('−6')
  expect(hit(false,true)).toBe('−7')
  expect(hit(true,false)).toBe('−7')
})
