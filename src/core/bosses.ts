import records from '../data/bosses.json'
import {stories,type Story} from '../data/feed'
import type {Dialogue} from '../data/schema'
import type {Comment,Post} from './posts'
import type {Tier} from './calculator'

const rules=[
  {id:'boss_score',threshold:1000,base:'game_hours',by:'候场计分员'},
  {id:'boss_cup',threshold:2500,base:'food_ice',by:'量杯押金'},
  {id:'boss_replay',threshold:5000,base:'stream_delay',by:'回放观察席'},
]
export const challenges=rules.map(r=>{
  const scripts=(records as Dialogue[]).filter(s=>(s.bossPost.challengeId??s.bossPost.id)===r.id)
  const script=scripts.find(s=>s.bossPost.id===r.id)!
  const base=stories.find(s=>s.id===r.base)!
  const story:Story={...base,id:r.id,handle:r.id,name:r.by,title:script.bossPost.title,intro:script.bossPost.text,
    heat:75,anger:75,exchange:undefined,bait:undefined}
  return {...r,story,scripts}
})
export function scriptOptions(p:Post,c:Comment,available:Tier[],fallback:(tier:Tier)=>string) {
  const node=p.script?.scriptedFloors.find(f=>f.id===c.floorId)
  if(!node) return null
  if(c.answered || p.archived) return []
  return available.flatMap(tier=>{
    const choice=node.playerChoices.find(x=>x.tier===tier)
    if(choice) return [{tier,text:choice.text,next:choice.nextNpcId??null}]
    if(node.allowTopicRedFallback && node.redFallbackNext && (tier==='red_focus'||tier==='red_aoe')) {
      return [{tier,text:fallback(tier),next:node.redFallbackNext[tier]}]
    }
    return []
  })
}
