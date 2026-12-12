import groups from './shorts.json' with {type:'json'}
import type {Scene,Topic} from './schema'

// Each row has two independent exchanges: troll -> player, and player -> bystander.
export function shortScenes(): Scene[] {
  return groups.flatMap(group=>group.rows.map((row,index)=>{
    const [title,first,troll,classic,aggressive,witness,jab,answer,callback,
      mild,sarcastic,red_focus,red_aoe,retort,returnLine,push,challenge,aside,...tail]=row
    const id='short_'+group.id+'_'+(index+1)
    return {
      id,topic:group.topic as Topic,tags:[group.tag],name:group.name,handle:id,
      title,intro:title,first,troll,aside,
      replies:{mild,classic,aggressive,sarcastic,red_focus,red_aoe},
      toWitness:{classic:witness,aggressive:push},toTroll:{classic:jab,aggressive:challenge},
      exchange:{parent:'troll' as const,answer,callback},
      short:{thread:[retort,returnLine,...tail]},baitPoster:group.bait.includes(index+1),
    }
  }))
}
