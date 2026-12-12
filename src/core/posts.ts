import type { Tier } from './calculator'
import type { Story } from '../data/feed'
import type { Dialogue } from '../data/schema'
import {Discussion} from './discussion'
import {startsDiversion} from '../data/threadLines'

export type CommentStatus = 'unregistered' | 'pending_mod' | 'pending_next_round' | 'cleared' | 'violated' | 'deleted_by_player'
export type FloodLevel = 0 | 1 | 2
const strongWindowMs = 18000
export const isStrong = (tier:Tier) => tier==='aggressive' || tier==='red_focus' || tier==='red_aoe'
export interface Actor { name: string; avatar: number; pro: boolean; banned: boolean; marked: boolean; healed: boolean; attackAt: number; lastExchangeAt?:number; blocked?:boolean; primed?:boolean }
export const interactive = (a:Actor|null):a is Actor => !!a && !a.banned && !a.blocked
export interface Comment {
  mentioned?:boolean
  diverted?:boolean
  directReply?:boolean
  root?:number; depth?:number; ancestry?:readonly string[]; postedAt?:number
  id: number; actor: Actor | null; text: string; parent: number; author: 'npc' | 'main' | 'alt'
  status: CommentStatus; settled: boolean; points: number; tier: Tier; bursts: string[]; reported: boolean
  floorId?:string; answered?:boolean; flood: FloodLevel; promoted?:boolean; ambient?:boolean; receipt?:string
}
function makeComment(id:number, text:string, actor:Actor|null, parent?:Comment, author:Comment['author']='npc', points=0, tier:Tier='mild'):Comment {
  return {id, text, actor, parent:parent?.id??0, author, points, tier,
    root:parent?.root??id,depth:parent?(parent.depth??0)+1:0,
    ancestry:parent?[...(parent.ancestry??[]).slice(-11),parent.text]:[],
    status:'unregistered',settled:false,bursts:[],reported:false,flood:0}
}

export class Post {
  // Composer context has no actor and is never added to the moderation queue.
  readonly composer:Comment
  heat: number
  anger: number
  chaos = 0
  net = 0
  time = 0
  visited = false
  archived = false
  altBanned = false
  reportUsed = false
  promoted = false
  comboTarget = 0
  comboCount = 0
  cast = new Map<string,Actor>()
  actors: Actor[] = []
  comments: Comment[] = []
  locked: Comment[] = []
  backlog: Comment[] = []
  scanAt = 0
  lastScan = 0
  lastBan?:{id:number;name:string;at:number}
  ban(actor:Actor,floor:number,now:number) {
    actor.banned=true
    actor.marked=false
    this.lastBan={id:floor,name:actor.name,at:now}
    // Scripted dialogue can still be read by a witness.
    this.pendingReplies=this.pendingReplies.filter(r=>r.actor!==actor || r.kind==='script')
  }
  npcAt = 3500
  lastReplyAt = 0
  lastAutoFloorAt = -Infinity
  cooledAt = -Infinity
  readonly engaged = new Set<Actor>()
  readonly discussion:Discussion
  visitStart=0
  visitCleared=false
  spokeAt:number|null=null
  reviewPracticed=false
  observed=false
  conversationRewarded=false
  visitSpeakers=new Set<Actor>()
  visitListened=false
  counterUsed=false
  nextMentionAt = 0
  topicUntil = 0
  detourActive=false
  private lastDivertedMention = 0
  private lastMention = 0
  exchangePlayed = false
  followupFloor: Comment|null = null
  followedUp = false
  recentReviewRisk:number[]=[]
  private strongTimes:number[]=[]
  // Only the four most recent sends can affect the next threshold.
  strongCooldown(now:number) {
    return Math.max(0,(this.strongTimes.at(-3) ?? -Infinity)+strongWindowMs-now)
  }
  floodLevel(now:number):FloodLevel {
    if(!this.strongCooldown(now)) return 0
    return (this.strongTimes.at(-4) ?? -Infinity)+strongWindowMs>now ? 2 : 1
  }
  recordStrong(now:number) {
    this.strongTimes=[...this.strongTimes.slice(-3),now]
  }
  readingMs = 0
  firstMentionAfter: number|null = null
  delivered = 0
  echoedOption = false
  nextDelivery = 0
  pendingReplies: {actor:Actor;parent:number;text:string;due:number;kind:'burst'|'followup'|'script'|'thread'|'echo';floorId?:string;tier:Tier}[] = []
  lastThreadTarget=0
  lastThreadAt=-Infinity
  queueReply(kind:Post['pendingReplies'][number]['kind'],actor:Actor,parent:number,text:string,extra=0,floorId?:string,tier:Tier='classic') {
    if(kind==='thread' && this.comments[parent-1]?.diverted) {
      const pending=this.pendingReplies.filter(r=>r.kind==='thread' && this.comments[r.parent-1]?.diverted)
      if(pending.length>=2 || pending.some(r=>r.text===text)) return
    }
    const due=this.readingMs+3000+Math.min(1800,text.length*45)+extra
    this.pendingReplies.push({kind,actor,parent,text,due,floorId,tier})
  }
  deliverReply() {
    if(this.readingMs<this.nextDelivery) return false
    const priority=this.pendingReplies.findIndex(r=>r.due<=this.readingMs && (r.kind==='script' || r.kind==='followup'))
    // A new on-topic root gets a turn before a backlog of meme replies.
    const topical=this.readingMs<this.topicUntil ? this.pendingReplies.findIndex(r=>
      r.kind==='thread' && !this.comments[r.parent-1]?.diverted) : -1
    const firstThread=topical>=0?topical:this.pendingReplies.findIndex(r=>r.kind==='thread')
    const threadReady=firstThread>=0 && this.pendingReplies[firstThread].due<=this.readingMs
    const ready=priority>=0?priority:threadReady?firstThread:-1
    const index=ready>=0?ready:this.pendingReplies.findIndex(r=>(r.kind==='burst' || r.kind==='echo') && r.due<=this.readingMs)
    if(index<0) return false
    if(this.pendingReplies[index].kind==='burst' && this.pendingReplies.some(r=>r.kind!=='burst' && r.due<this.readingMs+1400)) return false
    const [r]=this.pendingReplies.splice(index,1)
    const parent=this.comments[r.parent-1]
    if(!parent || parent.status==='deleted_by_player' || (parent.status==='violated' && parent.diverted)) return false
    const actor=interactive(r.actor)?r.actor:r.kind==='script'?this.cast.get('npc'):null
    if(!actor || !interactive(actor)) return false
    if(r.kind==='burst') parent.bursts.push(r.text)
    else if(r.kind==='echo') this.add(actor,r.text,r.parent,'npc',0,'classic').ambient=true
    else if(r.kind==='followup') this.followupFloor=this.add(actor,r.text,r.parent,'npc',0,'classic')
    else if(r.kind==='thread') this.add(actor,r.text,r.parent,'npc',0,r.tier).directReply=true
    else this.add(actor,r.text,r.parent).floorId=r.floorId
    this.nextDelivery=this.readingMs+(r.kind==='thread'?2500:1400)
    this.delivered++
    return true
  }
  bossGoal = 800
  get secretProgress() {
    const challenge=this.story.secret
    if(!challenge) return
    const speakers=new Set<Actor>(), branches=new Set<number>()
    const depths=new Map<number,number>()
    let score=0,depth=0
    for(const c of this.comments) {
      if(c.author==='npc' || c.status!=='cleared' || c.diverted || c.flood) continue
      score+=c.points
      const parent=this.comments[c.parent-1]
      if(!parent) { depths.set(c.id,0); continue }
      if(!parent.actor) continue
      speakers.add(parent.actor)
      // Only alternating, cleared player -> NPC -> player turns count.
      const prev=depths.get(parent.parent)
      if(prev===undefined) continue
      depths.set(c.id,prev+2)
      depth=Math.max(depth,prev+2)
      branches.add(c.root!)
    }
    const progress={speakers:speakers.size,branches:branches.size,chain:depth}[challenge.kind]
    return {score,progress,done:score>=this.bossGoal && progress>=challenge.count}
  }
  unlockScore = 0
  bossWave = 0
  get scoreClearMood() {return this.bossWave<=1?25:16}
  get rivalClearMood() {return this.bossWave<=1?25:8}
  constructor(readonly id: number, readonly story: Story, readonly boss = false, readonly avatar = 7, readonly script?:Dialogue) {
    this.composer=makeComment(0,story.title,null)
    this.heat = story.heat
    this.anger = story.anger
    this.discussion=new Discussion(id)
  }
  add(actor: Actor | null, text: string, parent = 0, author: Comment['author'] = 'npc', points = 0, tier: Tier = 'mild') {
    const c=makeComment(this.comments.length+1,text,actor,this.comments[parent-1],author,points,tier)
    c.postedAt=this.readingMs
    c.diverted=!!this.comments[parent-1]?.diverted || startsDiversion(this.story,text)
    if(author!=='npc') this.detourActive=c.diverted
    if(this.scanAt) c.status='pending_next_round'
    this.comments.push(c)
    if (this.scanAt) this.backlog.push(c)
    return c
  }
  mentionTarget(freshOnly=false) {
    let detour:Comment|undefined
    for(let i=this.comments.length-1;i>=0;i--) {
      const c=this.comments[i]
      // A new ping must not work backwards through a backlog of old player comments.
      if(freshOnly && (c.id<=this.lastMention || c.id<=this.visitStart ||
        this.readingMs-(c.postedAt??0)>24000)) break
      if(c.author==='npc' || this.readingMs-(c.postedAt??0)<3000 ||
        c.status==='deleted_by_player' || c.status==='violated') continue
      if(!c.diverted) return c
      if(!detour && (c.root??c.id)>this.lastDivertedMention && this.readingMs>=this.topicUntil) detour=c
    }
    return detour
  }
  markMention(c:Comment) {
    this.lastMention=c.id
    if(c.diverted) this.lastDivertedMention=c.root??c.id
  }
  get lastMentioned() {return this.lastMention}
  get hasDiversion() {
    return this.comments.some(c=>c.diverted && c.status!=='deleted_by_player' && c.status!=='violated')
  }
  begin(now: number) {
    if (this.scanAt) return
    this.backlog = this.comments.filter(c => c.status === 'unregistered')
    for (const c of this.backlog) c.status = 'pending_next_round'
    this.nextRound()
    if (this.locked.length) this.scanAt = now + (this.boss ? 1200 : 1500)
  }
  nextRound() {
    this.promoted=false
    this.locked = this.backlog.splice(0, 10)
    for (const c of this.locked) c.status = 'pending_mod'
  }
  prioritize(c:Comment) {
    const priority=(c:Comment)=>c.reported?3:c.promoted?2:c.flood?1:0
    const capacity=Math.min(10,this.locked.length+(this.locked.includes(c)?0:1))
    // Stable ties retain arrival order, including entries displaced to the next round.
    this.backlog=[...this.locked,...this.backlog].sort((a,b)=>priority(b)-priority(a))
    this.locked=this.backlog.splice(0,capacity)
    for(const c of this.locked) c.status='pending_mod'
    for(const c of this.backlog) c.status='pending_next_round'
  }
  pending() { return [...this.locked, ...this.backlog].filter(c => c.author !== 'npc').length }
  removeQueued(c:Comment,now:number) {
    this.locked=this.locked.filter(item=>item!==c)
    this.backlog=this.backlog.filter(item=>item!==c)
    if(this.scanAt && !this.locked.length) {
      this.nextRound()
      if(!this.locked.length) this.scanAt=0
      else this.scanAt=Math.max(this.scanAt,now)
    }
  }
}
