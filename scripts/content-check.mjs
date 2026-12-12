import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Ajv from 'ajv'
import { sceneSchema, voiceSchema, reactionSchema, dialogueSchema, packSchema, topics, tierKeys } from '../src/data/schema.ts'
import {verbs,variants} from '../src/data/catalog.ts'
import {shortScenes} from '../src/data/shortScenes.ts'
import {secrets,secretRoutes} from '../src/data/secrets.ts'
import {photos,illustratedScenes} from '../src/data/media.ts'
import {interestTags} from '../src/data/interests.ts'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const schemas={scene:sceneSchema,voice:voiceSchema,reaction:reactionSchema,dialogue:dialogueSchema,pack:packSchema}
const ajv=new Ajv({allErrors:true})
const checks=Object.fromEntries(Object.entries(schemas).map(([name,schema])=>[name,ajv.compile(schema)]))
function requireThat(ok,message) { if(!ok) throw Error(message) }
function unique(seen,key,context) {
  requireThat(!seen.has(key),context+' 重复 '+key)
  seen.add(key)
}
function clean(text) { return text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase() }
function checkWords(value) {
  if(typeof value==='string') requireThat(!/[{}\[\]]|待填|待替换|TODO|TBD|占位符|傻逼|操你妈|他妈的|妈的智障/i.test(value),'存在未处理文字 '+value)
  else if(value && typeof value==='object') Object.values(value).forEach(checkWords)
}
function slots(text,allowed) {
  const used=new Set()
  checkWords(text.replace(/\[(\w+)\]/g,(_,slot)=>{
    requireThat(allowed.includes(slot),'非法槽位 '+slot)
    used.add(slot)
    return '词条'
  }))
  return used
}
function verifyPack(row,ids,scenes) {
  const labels=new Set(),texts=new Set()
  for(const [group,items] of Object.entries(row)) for(const item of items) {
    unique(ids,item.id,group)
    if(group==='entities') {
      checkWords(item)
      for(const label of [item.name,...(item.aliases??[])]) unique(labels,clean(label),'词条或别称')
      if(item.topic==='food' || item.pairId) requireThat(row.entities.some(e=>e.id===item.pairId && e.id!==item.id &&
        e.pairId===item.id && e.topic===item.topic),'无效配对 '+item.id)
    } else if(group==='tweets') {
      const used=slots(item.template,['entityA','entityB','animal'])
      requireThat(used.has('entityA') || used.has('animal') && item.topic==='daily','缺少主词条 '+item.id)
      requireThat(!used.has('animal') || item.topic==='daily','观察槽位话题错误 '+item.id)
      requireThat(verbs[item.topic]===item.verbType && scenes.some(s=>s.id===item.sceneId && s.topic===item.topic),'模板场景或动词错误 '+item.id)
      if(['game','tech'].includes(item.topic) && /玩过|玩了|用了|用过|小时|补帧/.test(item.template))
        requireThat(item.requiredReleaseStatus==='released','体验模板须限已发行词条 '+item.id)
      requireThat(variants(item,row.entities).length>0,'缺少符合年代、状态或配对的词条 '+item.id)
    } else if(group==='crossTopicBait') {
      requireThat(slots(item.text,['cross_entity']).has('cross_entity'),'缺少跨圈槽位 '+item.id)
      requireThat(item.allowedCrossCategories.every(t=>t!==item.topic && row.entities.some(e=>e.topic===t)),'无效跨圈目标 '+item.id)
    } else if(group==='reactions') {
      const used=slots(item.text,item.allowedSlots)
      requireThat(used.size===item.allowedSlots.length,'短评槽位声明不符 '+item.id)
    } else checkWords(item)
    if(item.template || item.text) unique(texts,clean(item.template??item.text),'批量文案')
  }
}
function graph(script,ids) {
  const floors=script.scriptedFloors
  const byId=new Map(floors.map(f=>[f.id,f]))
  const normal=['mild','classic','aggressive'], red=['red_focus','red_aoe']
  const edges=(f,hot)=>{
    const options=f.playerChoices.filter(c=>(hot?red:normal).includes(c.tier)).map(c=>c.nextNpcId)
    if(hot && f.allowTopicRedFallback) for(const tier of red) {
      if(!f.playerChoices.some(c=>c.tier===tier)) options.push(f.redFallbackNext[tier])
    }
    return options.filter(Boolean)
  }
  for(const [index,f] of floors.entries()) {
    unique(ids,f.id,'楼层')
    requireThat(index===0 ? !f.requiresParentId : byId.has(f.requiresParentId),'父楼 '+f.id)
    requireThat(Boolean(f.redFallbackNext)===Boolean(f.allowTopicRedFallback),'红温回退去向 '+f.id)
    const offered=new Set()
    for(const c of f.playerChoices) {
      unique(ids,c.id,'选项')
      unique(offered,c.tier,'同楼档位')
      requireThat(c.requiresParentId===f.id,'选项错接 '+c.id)
    }
    const nextIds=[...f.playerChoices.map(c=>c.nextNpcId),...Object.values(f.redFallbackNext||{})].filter(Boolean)
    for(const id of nextIds) requireThat(byId.get(id)?.requiresParentId===f.id,'无效去向 '+f.id+' → '+id)
    if(f.playerChoices.length || f.allowTopicRedFallback) {
      requireThat(normal.every(t=>offered.has(t)),'正常选项不全 '+f.id)
      requireThat(red.every(t=>offered.has(t)) || f.allowTopicRedFallback,'缺红温选项 '+f.id)
    }
  }
  for(const hot of [false,true]) {
    const seen=new Set(), active=new Set()
    function walk(id) {
      requireThat(!active.has(id),'剧本成环 '+id)
      if(seen.has(id)) return
      active.add(id)
      for(const next of edges(byId.get(id),hot)) walk(next)
      active.delete(id); seen.add(id)
    }
    walk(floors[0].id)
    requireThat(seen.size===floors.length,(hot?'红温':'正常')+'存在不可达楼层')
  }
  for(const m of script.highEnergyMentions) unique(ids,m.id,'主动 @')
}
export function validateBatch(kind,data,ids=new Set(),scenes=read(resolve(root,'src/data/scenes.json'))) {
  requireThat(Object.hasOwn(checks,kind),'未知类型 '+kind)
  const rows=Array.isArray(data)?data:[data]
  requireThat(rows.length>0,'空稿件')
  const texts=new Set()
  for(const [index,row] of rows.entries()) {
    const check=checks[kind]
    requireThat(check(row),kind+'['+index+'] '+ajv.errorsText(check.errors))
    if(kind==='pack') {verifyPack(row,ids,scenes);continue}
    if(kind==='reaction') requireThat(slots(row.text,row.allowedSlots).size===row.allowedSlots.length,'短评槽位声明不符')
    else checkWords(row)
    if(kind==='voice') {
      for(const lines of Object.values(row)) for(const s of lines) unique(texts,clean(s),'话题文案')
    } else {
      unique(ids,kind==='dialogue'?row.bossPost.id:row.id,'ID')
      if(kind==='scene') {
        if(row.short) {
          requireThat(row.intro===row.title && row.title.length<=32 && row.short.thread.length%2===0,'短帖格式错误 '+row.id)
          requireThat(row.tags?.some(tag=>interestTags.some(t=>t.id===tag && t.topic===row.topic)),'兴趣不匹配 '+row.id)
          for(const s of row.short.thread) unique(texts,clean(s),'深层对白')
        } else unique(texts,clean(row.intro),'正文')
        for(const s of [row.title,row.first,row.troll,row.aside,...Object.values(row.replies),...Object.values(row.toWitness),...Object.values(row.toTroll)]) unique(texts,clean(s),'场景文案')
        if(row.image) requireThat(existsSync(resolve(root,'public',row.image)),'缺少配图 '+row.image)
        if(row.exchange) for(const s of [row.exchange.answer,row.exchange.callback]) unique(texts,clean(s),'接话')
        if(row.bait) {
          requireThat(row.bait.crossTopic!==row.topic,'硬拐未跨话题 '+row.id)
          unique(texts,clean(row.bait.text),'硬拐文案')
        }
      } else if(kind==='reaction') unique(texts,clean(row.text),'短评')
      else graph(row,ids)
    }
  }
  return rows.length
}
function main(args) {
  if(args[0]==='--schema') {
    requireThat(Object.hasOwn(schemas,args[1]),'请选择 scene、reaction、dialogue、voice 或 pack')
    console.log(JSON.stringify(schemas[args[1]],null,2)); return
  }
  if(args.length) {
    requireThat(args.length===2,'用法：content:check -- 类型 文件.json')
    console.log('候选通过结构校验：'+validateBatch(args[0],read(args[1]))+' 份'); return
  }
  const scenes=read(resolve(root,'src/data/scenes.json')),voices=read(resolve(root,'src/data/voices.json'))
  const shorts=shortScenes()
  for(const group of read(resolve(root,'src/data/shorts.json'))) {
    requireThat(/^https:\/\/[^/]+\/.+/.test(group.source) && group.basis?.trim() && group.rows.length,'缺少采风记录 '+group.id)
    requireThat(group.bait.every(n=>Number.isInteger(n) && n>=1 && n<=group.rows.length),'无效串子楼主 '+group.id)
  }
  scenes.push(...shorts)
  const ids=new Set()
  const added=new Set()
  for(const id of [...Object.keys(photos),...read(resolve(root,'src/data/captures.json')).map(row=>row[0])]) {
    unique(added,id,'配图')
    requireThat(scenes.some(s=>s.id===id && !s.image),'无对应原帖或已有配图 '+id)
  }
  validateBatch('scene',illustratedScenes(scenes),ids)
  for(const story of secrets) {
    const dialogue=new Set()
    for(const {lines} of secretRoutes(story)) {
      requireThat(lines.length>=12 && lines.length%2===0,'彩蛋分支不完整 '+story.id)
      for(const line of lines) unique(dialogue,clean(line),story.id+' 分支台词')
    }
  }
  validateBatch('scene',secrets.map(({secret,short,category,topic,heat,anger,...scene})=>{
    requireThat(secret.goal>800 && secret.count>0 && short.thread.length>=12 && short.thread.length%2===0,'彩蛋挑战配置错误 '+scene.id)
    checkWords([secret,topic,short])
    requireThat(new Set(short.thread.map(clean)).size===short.thread.length,'彩蛋对白复读 '+scene.id)
    return {...scene,topic:category}
  }),ids)
  validateBatch('voice',Object.values(voices))
  const bosses=read(resolve(root,'src/data/bosses.json'))
  validateBatch('dialogue',bosses,ids)
  const bossTopics={boss_score:'game',boss_cup:'food',boss_replay:'streamer'}
  for(const id of Object.keys(bossTopics)) requireThat(bosses.some(({bossPost:p})=>p.id===id && (!p.challengeId || p.challengeId===id)),'缺少配置热搜 '+id)
  for(const {bossPost:p} of bosses) requireThat(bossTopics[p.challengeId??p.id]===p.topic,'热搜分组或话题错误 '+p.id)
  validateBatch('pack',read(resolve(root,'src/data/content-pack.json')),ids,scenes)
  for(const topic of topics) {
    requireThat(voices[topic],'缺少话题 '+topic)
    const pool=scenes.filter(s=>s.topic===topic)
    for(const tier of tierKeys) requireThat(new Set(pool.map(s=>s.replies[tier])).size>=2,'话题档位不足 '+topic+' '+tier)
  }
  const folder=resolve(root,'public/avatars')
  for(let i=0;i<32;i++) requireThat(existsSync(resolve(folder,i+'.webp')),'缺少头像 '+i)
  requireThat(readdirSync(folder).filter(x=>x.endsWith('.webp')).reduce((n,f)=>n+statSync(resolve(folder,f)).size,0)<=300*1024,'头像超出预算')
  console.log(scenes.length+' 篇普通帖（含 '+shorts.length+' 篇短帖、'+illustratedScenes(scenes).filter(s=>s.image).length+' 篇配图）、'+secrets.length+' 篇彩蛋、3 篇剧情热搜、词条模板、五类六档及 32 张头像预算通过。')
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try { main(process.argv.slice(2)) } catch(e) { console.error(e.message); process.exitCode=1 }
}
