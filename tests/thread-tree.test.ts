import {it,expect} from 'vitest'
import {Game} from '../src/core/gameStore'
import {Post,type Comment} from '../src/core/posts'
import {stories,type Story} from '../src/data/feed'
import {hardReply,isChant} from '../src/data/threadLines'
import {tierKeys} from '../src/data/schema'
import {ContentDeck} from '../src/utils/contentGen'
import {seeded} from '../src/core/rng'

const shorts=stories.filter(s=>s.short)
function room(story:Story) {
  const game=new Game(41,()=>.99),post=new Post(1501,story)
  game.posts.push(post)
  game.enter(post)
  return {game,post}
}

it('全部短帖在真实时钟下从主动评论走到第十二层，对手、台词、根楼和父楼都不变',()=>{
  expect(shorts.length).toBeGreaterThanOrEqual(stories.length-shorts.length)
  for(const story of shorts) {
    const {game,post}=room(story)
    expect(post.comments[0].actor?.pro).toBe(!!story.baitPoster)
    expect(game.choices(post.composer).find(o=>o.tier==='classic')?.text).toBe(story.replies.classic)
    expect(game.comment('classic',story.replies.classic)).toBe(true)
    const root=post.comments.at(-1)!
    expect(root).toMatchObject({root:root.id,parent:0,depth:0,author:'main'})
    let parent=root
    for(let i=0;i<12;i+=2) {
      game.clock.advance(2900)
      expect(post.comments.some(c=>c.parent===parent.id)).toBe(false)
      game.clock.advance(2100)
      const child=post.comments.find(c=>c.parent===parent.id)!
      expect(child,story.id+' depth '+(i+1)).toMatchObject({text:story.short!.thread[i],root:root.id,depth:i+1})
      expect(child.actor).toBe(post.comments[root.id].actor)
      const choice=game.choices(child).find(o=>o.tier==='classic')!
      expect(choice.text).toBe(story.short!.thread[i+1])
      expect(game.reply(child,choice.tier,choice.text)).toBe(true)
      parent=post.comments.find(c=>c.parent===child.id && !c.actor)!
      expect(parent).toMatchObject({root:root.id,depth:i+2})
    }
    expect(new Set(post.comments.filter(c=>c.root===root.id).map(c=>c.text)).size).toBeGreaterThanOrEqual(13)
  }
},30000)

it('所有帖子六档开楼均能往下接十层；未选的选项不会被标成用过',()=>{
  for(const [seed,story] of stories.entries()) {
    for(const tier of tierKeys) {
      const deck=new ContentDeck(seeded(seed))
      const post=new Post(seed,story)
      const menu=deck.choices(story,post.composer,[...tierKeys])
      const chosen=menu.find(o=>o.tier===tier)!
      deck.recordChoice(story,post.composer,tier,chosen.text)
      const again=deck.choices(story,post.composer,[...tierKeys])
      expect(again.filter(o=>o.tier!==tier)).toEqual(menu.filter(o=>o.tier!==tier))
      let own=post.add(null,chosen.text,0,'main',0,tier)
      for(let hop=0;hop<5;hop++) {
        const npc=deck.continueThread(story,own,story.heat,0)
        expect(npc.text).toBeTruthy()
        const child:Comment=post.add(null,npc.text,own.id,'npc',0,npc.tier)
        const next=deck.choices(story,child,[...tierKeys])
        expect(next.every(o=>o.text && o.text!==child.text)).toBe(true)
        const pick=next[(seed+hop)%next.length]
        deck.recordChoice(story,child,pick.tier,pick.text)
        own=post.add(null,pick.text,child.id,'main',0,pick.tier)
      }
      expect([own.root,own.depth]).toEqual([1,10])
    }
  }
},30000)

it('独立开楼的硬拐与专属分支各接各的，换档以后不继续照本宣科',()=>{
  const {game,post}=room(shorts[0])
  game.comment('classic',post.story.replies.classic)
  const joke=post.comments.at(-1)!
  game.comment('classic','67676767')
  const chant=post.comments.at(-1)!
  game.clock.advance(7500)
  const first=post.comments.find(c=>c.parent===joke.id)!
  const second=post.comments.find(c=>c.parent===chant.id)!
  expect(first.text).toBe(post.story.short!.thread[0])
  expect(['676767','扎啤吧，这里哪里提到67了']).toContain(second.text)
  expect(second.root).toBe(chant.id)
  const mild=game.choices(first).find(o=>o.tier==='mild')!
  expect(game.reply(first,mild.tier,mild.text)).toBe(true)
  expect(post.pendingReplies.find(r=>r.kind==='thread')?.text).not.toBe(post.story.short!.thread[2])
  expect(game.choices(first).find(o=>o.tier==='classic')?.text).toBe(post.story.short!.thread[1])
})

it('单独的数字梗优先于原帖标签；价格、年份、段位和局部数字不串台',()=>{
  const deck=new ContentDeck(seeded(123))
  for(const story of stories) {
    for(const text of ['67676767','６７６７！','6 7 6 7','six seven','@你 六七六七']) {
      expect(isChant(text)).toBe(true)
      expect(['676767','扎啤吧，这里哪里提到67了']).toContain(deck.npcReply(story,text).text)
      const p=new Post(1,story)
      const floor=p.add(null,text)
      expect(deck.choices(story,floor,[...tierKeys]).every(o=>/67|6 7|six seven/.test(o.text))).toBe(true)
    }
  }
  for(const normal of ['我说那杯饮料67元','第67名算强吗','怎么又刷了67分','花了六七十块','我在看6657','报数1678']) {
    expect(hardReply(stories[0],normal,'classic')).toBeNull()
  }
  expect(hardReply(stories[0],'扎啤吧，这里哪里提到67了','classic')?.join()).toMatch(/现在你也刷了个67/)
  expect(hardReply(stories[0],'康神开播了？真的假的？','classic')).toContain('zdjd')
  expect(hardReply(stories[0],'zdjd','classic')).toContain('wkzkbl')
})

it('67 跟刷与质疑两条路径都接到十层，不误用楼主、路人或兄弟楼的内容',()=>{
  for(const draw of [0,.99]) for(const story of stories) {
    const deck=new ContentDeck(()=>draw)
    const post=new Post(17,story)
    let node=post.add(null,'67676767',0,'main',0,'classic')
    for(let i=0;i<5;i++) {
      const next=deck.continueThread(story,node,100,100)
      const child=post.add(null,next.text,node.id,'npc',0,next.tier)
      const classic=deck.choices(story,child,['classic'])[0]
      node=post.add(null,classic.text,child.id,'main',0,'classic')
    }
    expect(new Set(post.comments.map(c=>c.text)).size).toBe(11)
    expect(node.text).toBe(draw?'谁提的67谁先撤，往上翻吧':'那咱俩前面那堆67是谁打的')
  }
},15000)

it('六种硬拐实走十层；复读、对暗号和质疑录播分开接，插话不能抢走主线',()=>{
  const cases:[string,string,string][]=[
    ['67676767','那咱俩前面那堆67是谁打的','谁提的67谁先撤，往上翻吧'],
    ['康神开播了？真的假的？','查个房还有进度条？','你连我昨天那场也看了啊'],
    ['What about 原神？','你往上数数，咱俩谁回得多',''],
    ['勇哥，楼租好了，下一步呢？','没开他不一定接，开了他一定问我为啥开',''],
    ['感觉不如冰中式，起码能续杯','不信你等它化了尝一口',''],
    ['感觉不如两根内存条保值','行，两根能不能按昨天的价',''],
  ]
  const reached=new Set<string>()
  for(const [text,a,b] of cases) for(let seed=0;seed<12;seed++){
    const game=new Game(seed,()=>.99),post=new Post(1501,shorts[0])
    game.posts.push(post)
    game.enter(post)
    expect(game.comment('classic',text)).toBe(true)
    let node=post.comments.at(-1)!
    const root=node.id
    for(let i=0;i<5;i++){
      game.clock.advance(5000)
      const npc=post.comments.find(c=>c.parent===node.id && c.actor && !c.text.startsWith('@你'))!
      expect(npc,text+' step '+i).toBeDefined()
      const choice=game.choices(npc).find(o=>o.tier==='classic')!
      expect(game.reply(npc,choice.tier,choice.text)).toBe(true)
      node=post.comments.find(c=>c.parent===npc.id && !c.actor)!
    }
    expect(node).toMatchObject({depth:10,root})
    expect([a,b]).toContain(node.text)
    reached.add(node.text)
  }
  expect(reached.size).toBe(8)
})

it('点名沿用可见父楼，跳过新发和已删的评论，并避开路人已发的同一句',()=>{
  const {game,post}=room(shorts[0])
  game.comment('classic','67676767')
  const original=post.comments.at(-1)!
  expect(post.mentionTarget()).toBeUndefined()
  game.clock.advance(5000)
  expect(post.mentionTarget()).toBe(original)
  const removed=post.add(null,'已删除',0,'main')
  removed.status='deleted_by_player'
  game.clock.advance(23000)
  const mention=post.comments.find(c=>c.text.startsWith('@你'))!
  expect(mention).toMatchObject({root:original.id,parent:original.id,depth:1})
  expect(mention.text).toMatch(/67/)
  expect(mention.text.slice(3)).not.toBe(post.comments.find(c=>c.parent===original.id)!.text)
})

it('主动开楼按相同规则查刷屏、禁用锁定档，并在删除时丢弃尚未送达的回复',()=>{
  const {game,post}=room(shorts[0])
  expect(game.comment('red_aoe','不应发出')).toBe(false)
  expect(game.comment('mild','  ')).toBe(false)
  game.learned=[1,2]
  game.switchAlt()
  expect(game.comment('classic','67676767')).toBe(true)
  const root=post.comments.at(-1)!
  expect(root.author).toBe('alt')
  expect(game.remove(root)).toBe(true)
  game.clock.advance(6000)
  expect(post.comments.some(c=>c.parent===root.id)).toBe(false)
  for(let i=0;i<4;i++) expect(game.comment('aggressive',post.story.replies.aggressive)).toBe(true)
  expect(post.locked[0].flood).toBe(1)
  expect(post.locked.some(c=>!c.id)).toBe(false)
})
