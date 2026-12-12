import { expect,it } from 'vitest'
import { validateBatch } from '../scripts/content-check.mjs'
import bundle from '../src/data/content-pack.json'
import scenes from '../src/data/scenes.json'

it('accepts existing illustrated scenes and checks new local media paths and descriptions',()=>{
  const sample=scenes.find(s=>s.id==='daily_window')
  const {imageAlt,...legacy}=sample
  expect(imageAlt.trim().length).toBeGreaterThan(0)
  expect(validateBatch('scene',legacy)).toBe(1)
  expect(()=>validateBatch('scene',{...sample,imageAlt:'  '})).toThrow()
  expect(()=>validateBatch('scene',{...sample,image:'media/第二张.webp'})).toThrow(/缺少配图/)
  expect(()=>validateBatch('scene',{...sample,image:'media/../avatars/1.webp'})).toThrow()
})

function script() {
  return {
    bossPost:{id:'f01_boss',topic:'food',title:'去冰空两指',text:'排队的时候我一直拿着那张小票。'.repeat(6)},
    scriptedFloors:Array.from({length:6},(_,i)=>{
      const id='floor_'+i, to='floor_'+(i+1)
      const node={id,speaker:'npc',text:'柜台那位又把小票展开了。',playerChoices:[]}
      if(i) node.requiresParentId='floor_'+(i-1)
      if(i<5) {
        node.playerChoices=['mild','classic','aggressive'].map(tier=>({id:id+'_'+tier,tier,text:'让我看看写在哪一行。',requiresParentId:id,nextNpcId:to}))
        node.allowTopicRedFallback=true
        node.redFallbackNext={red_focus:to,red_aoe:null}
      }
      return node
    }),
    highEnergyMentions:Array.from({length:4},(_,i)=>({id:'mention_'+i,text:'你把杯套转过来看看。'}))
  }
}
it('checks parent links, both red exits and genuine reachability',()=>{
  expect(validateBatch('dialogue',script())).toBe(1)
  const broken=script()
  broken.scriptedFloors[0].redFallbackNext.red_focus='no_floor'
  expect(()=>validateBatch('dialogue',broken)).toThrow()
  const orphan=script()
  orphan.scriptedFloors[4].redFallbackNext.red_focus=null
  expect(()=>validateBatch('dialogue',orphan)).toThrow(/不可达/)
  const wrong=script()
  wrong.scriptedFloors[2].playerChoices[0].requiresParentId='floor_0'
  expect(()=>validateBatch('dialogue',wrong)).toThrow(/错接/)
})
it('checks imported aliases, food pairs, slots, verbs, release status and cross-topic references',()=>{
  expect(validateBatch('pack',bundle)).toBe(1)
  const cases=[
    p=>{p.entities[1].aliases=[p.entities[0].name]},
    p=>{p.entities.find(e=>e.topic==='food').pairId='plant_red'},
    p=>{p.tweets[0].sceneId='missing_scene'},
    p=>{p.tweets[0].template='[unknown]有变化'},
    p=>{p.tweets[0].verbType='玩过'},
    p=>{p.tweets.find(t=>t.topic==='game').requiredReleaseStatus='unreleased'},
    p=>{p.tweets[0].era='不存在的年代'},
    p=>{p.crossTopicBait=[{id:'bad_cross',topic:'game',tier:'classic',allowedCrossCategories:['game'],text:'[cross_entity]怎么也来了？'}]}
  ]
  for(const edit of cases) {
    const data=structuredClone(bundle); edit(data)
    expect(()=>validateBatch('pack',data)).toThrow()
  }
  const reaction={id:'food_react',topic:'food',purpose:'bystander',allowedSlots:['entityA'],text:'[entityA]又没货了'}
  expect(validateBatch('reaction',reaction)).toBe(1)
  expect(()=>validateBatch('reaction',{...reaction,allowedSlots:['entityB']})).toThrow()
})
it('rejects unfinished slots, punctuation variants, short lines and colliding IDs',()=>{
  const a={id:'f01_ticket',topic:'food',purpose:'bystander',allowedSlots:[],text:'我去看小票'}
  expect(validateBatch('reaction',a)).toBe(1)
  for(const bad of [[a,a],[a,{...a,id:'second_ticket',text:a.text+'！'}],{...a,text:'小票'},{...a,text:'我去看[entityA]'}]) {
    expect(()=>validateBatch('reaction',bad)).toThrow()
  }
})
