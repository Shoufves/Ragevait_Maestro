import bundle from './content-pack.json' with {type:'json'}
import type {ContentPack,Topic} from './schema'
export const pack=bundle as ContentPack
export const verbs:Record<Topic,string>={daily:'观察',food:'吃过',game:'玩过',tech:'用过',streamer:'看过'}
type Template=ContentPack['tweets'][number]
export function variants(t:Template,entities:ContentPack['entities']) {
  const pool=entities.filter(e=>e.topic===t.topic && (!t.era || e.era===t.era) &&
    (t.requiredReleaseStatus==='any' || e.releaseStatus===t.requiredReleaseStatus))
  return pool.flatMap(a=>{
    const partners=t.template.includes('[entityB]')?pool.filter(b=>a.id!==b.id &&
      (t.topic!=='food' || a.pairId===b.id && b.pairId===a.id)):[null]
    return partners.map(b=>({key:[t.id,a.id,b?.id].filter(Boolean).join(':'),
      slots:{entityA:a.name,animal:t.template.includes('[animal]')?a.name:undefined,entityB:b?.name},
      title:t.template.replaceAll('[entityA]',a.name).replaceAll('[animal]',a.name).replaceAll('[entityB]',b?.name??'')}))
  })
}
