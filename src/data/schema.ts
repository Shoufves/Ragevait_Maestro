// Shared draft 7 contract for trial batches. Export with npm run content:schema.
export const topics = ['daily','food','game','tech','streamer'] as const
export type Topic = typeof topics[number]
export const tierKeys = ['mild','classic','aggressive','sarcastic','red_focus','red_aoe'] as const
const line = {type:'string',minLength:2,maxLength:220,pattern:'\\S'} as const
const key = {type:'string',pattern:'^[a-z][a-z0-9_]{1,63}$'} as const
const topic = {enum:topics} as const
function record<const P extends Record<string,unknown>, const R extends readonly (keyof P & string)[]>(properties:P, required:R) {
  return {type:'object',properties,required,additionalProperties:false} as const
}
const allReplies = record({mild:line,classic:line,aggressive:line,sarcastic:line,red_focus:line,red_aoe:line},[...tierKeys])
const pair = record({classic:line,aggressive:line},['classic','aggressive'])
const bait = record({crossTopic:topic,tier:{enum:['classic','aggressive','red_focus','red_aoe']} as const,text:line},['crossTopic','tier','text'])
const exchange = record({parent:{enum:['witness','troll']} as const,answer:line,callback:line},['parent','answer','callback'])
export const sceneSchema = record({id:key,topic,tags:{type:'array',uniqueItems:true,items:line},name:line,title:line,intro:line,first:line,troll:line,aside:line,
  short:record({thread:{type:'array',minItems:12,uniqueItems:true,items:line}},['thread']),baitPoster:{type:'boolean'},
  replies:allReplies,toWitness:pair,toTroll:pair,bait,exchange,handle:key,
  image:{type:'string',pattern:'^media/(?!.*\\.\\.)(?:[^/:\\\\?#%]+/)*[^/:\\\\?#%]+\\.(?:png|jpe?g|webp|avif|gif)$'},imageAlt:line},
  ['id','topic','name','title','intro','first','troll','aside','replies','toWitness','toTroll'])
const shortList = {type:'array',minItems:2,uniqueItems:true,items:line} as const
export const voiceSchema = record({crowd:shortList,bursts:shortList,mild:shortList,classic:shortList,aggressive:shortList,
  sarcastic:shortList,red_focus:shortList,red_aoe:shortList},['crowd','bursts',...tierKeys])
export const reactionSchema = record({id:key,topic,purpose:{enum:['break_defense','bystander']},allowedSlots:{type:'array',uniqueItems:true,items:{enum:['entityA','entityB','animal']}},text:{...line,minLength:4,maxLength:22}},['id','topic','purpose','allowedSlots','text'])
const choice = record({id:key,tier:{enum:tierKeys} as const,text:line,requiresParentId:key,nextNpcId:key},
  ['id','tier','text','requiresParentId'])
const next = {anyOf:[key,{type:'null'}]} as const
const node = record({id:key,speaker:{enum:['poster','troll_a','troll_b','npc']} as const,text:line,requiresParentId:key,
  playerChoices:{type:'array',items:choice},allowTopicRedFallback:{type:'boolean'},redFallbackNext:record({red_focus:next,red_aoe:next},['red_focus','red_aoe'])},
  ['id','speaker','text','playerChoices'])
export const dialogueSchema = record({bossPost:record({id:key,challengeId:{enum:['boss_score','boss_cup','boss_replay']},topic,title:line,text:{...line,minLength:80,maxLength:150}},['id','topic','title','text']),
  scriptedFloors:{type:'array',minItems:6,maxItems:8,items:node},highEnergyMentions:{type:'array',minItems:4,maxItems:4,items:record({id:key,text:line},['id','text'])}},
  ['bossPost','scriptedFloors','highEnergyMentions'])
type Infer<S> = S extends {enum:readonly (infer V)[]} ? V : S extends {type:'string'} ? string :
  S extends {type:'array',items:infer Item} ? Infer<Item>[] : S extends {type:'boolean'} ? boolean :
  S extends {type:'null'} ? null : S extends {anyOf:readonly (infer Variant)[]} ? Infer<Variant> :
  S extends {type:'object',properties:infer P,required:readonly (infer K)[]} ?
    { [F in Extract<keyof P,K>]: Infer<P[F]> } & { [F in Exclude<keyof P,K>]?: Infer<P[F]> } : never
export type Scene = Infer<typeof sceneSchema>
export type Dialogue = Infer<typeof dialogueSchema>
const strings={type:'array',uniqueItems:true,items:line} as const
const era={type:'string',minLength:1} as const
const released={enum:['released','unreleased','any']} as const
const entity=record({id:key,name:line,topic,pairId:key,releaseStatus:released,era,aliases:strings},['id','name','topic','releaseStatus','era'])
const tweet=record({id:key,sceneId:key,topic,template:line,verbType:{enum:['玩过','吃过','用过','看过','观察']} as const,
  requiredReleaseStatus:released,era},['id','sceneId','topic','template','verbType','requiredReleaseStatus'])
const comment=record({id:key,topic,text:line},['id','topic','text'])
const reply=record({id:key,topic,tier:{enum:tierKeys},text:line},['id','topic','tier','text'])
const cross=record({id:key,topic,tier:{enum:['classic','aggressive','red_focus','red_aoe']} as const,
  allowedCrossCategories:{type:'array',minItems:1,uniqueItems:true,items:topic},text:line},['id','topic','tier','allowedCrossCategories','text'])
const list=<T>(items:T)=>({type:'array',items} as const)
export const packSchema=record({entities:list(entity),tweets:list(tweet),mainComments:list(comment),playerReplies:list(reply),
  trollMentions:list(comment),crossTopicBait:list(cross),reactions:list(reactionSchema)},
  ['entities','tweets','mainComments','playerReplies','trollMentions','crossTopicBait','reactions'])
export type ContentPack=Infer<typeof packSchema>
