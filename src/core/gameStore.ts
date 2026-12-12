import { breakChance, convertRisk, entryChance, reviewRisk, reward, tiers, type Tier } from './calculator'
import { GameClock } from './clock'
import { Post, interactive, isStrong, type Actor, type Comment, type FloodLevel } from './posts'
import { seeded } from './rng'
import { mentions, names, skills, skillState, voices, type Story } from '../data/feed'
import { npcTierMeta, type NpcTier } from '../data/replyPools'
import { challenges,scriptOptions } from './bosses'
import { topics } from '../data/schema'
import { ContentDeck } from '../utils/contentGen'
import { defaultPace, pacing, type Pace } from './pacing'
import {modes,pingChance,type Difficulty} from './difficulty'
import {startsDiversion,hardReply} from '../data/threadLines'
import {secrets,secretChance,secretRoutes} from '../data/secrets'
import {crowdInterval,roomShift,shift,signed} from './roomTempo'

const clamp = (n: number, min = 0) => Math.min(100, Math.max(min, n))
export interface MoodEvent { id:number; reason:string; amount:number; passive:boolean }
export class Game {
  mood = 80
  readonly moodEvents:MoodEvent[]=[]
  private moodSeq=0
  discussionAt=0
  conversationAt=0
  reportRewardAt=0
  carnival = 0
  marks = 0
  score = 0
  coins = 0
  settledScore = 0
  survivalMs = 0
  private survivalUntil = 0
  get survivalBonus() { return Math.floor(this.survivalMs / 1000) * 3 }
  get finalScore() { return this.score + this.survivalBonus }
  remainder = 0
  ending: 'banned' | 'burnout' | 'retired' | null = null
  posts: Post[] = []
  feed: number[] = []
  recent: Post[] = []
  current: Post | null = null
  learned: number[] = []
  attention=0
  practice=0
  recoverAt=0
  private homeRest=0
  private escapeAt=0
  private clarifyAt=0
  rallyAt=0
  notes: string[] = []
  audit: string[] = []
  warning = ''
  refreshAt = 0
  altUntil = 0
  altCd = 0
  altPost = 0
  breaks = 0
  readonly brokenActors=new Set<Actor>()
  readonly provokedActors=new Set<Actor>()
  private lastRival:Actor|null=null
  private rivalStreak=0
  private bestSettled:{text:string;net:number}|null=null
  get bestReply() {
    let best=this.bestSettled
    for(const p of this.posts) for(const c of p.comments) {
      if(!c.settled && c.author!=='npc' && (!best || c.points>best.net)) best={text:c.text,net:c.points}
    }
    return best
  }
  firstBuyMs: number | null = null
  firstBossMs: number | null = null
  exemptNet = 0
  deleteAt = 0
  messageAt = 0
  blockAt = 0
  readonly bossPosts=new Map<string,Post>()
  private readonly pingDraw:()=>number
  private readonly patrolDraw:()=>number
  private secretDraw:()=>number
  featured:Post|null=null
  readonly clearedSecrets=new Set<string>()
  nextTrendScore: number
  private trendDraw: () => number
  trendWave = 0
  private moodAcc = 0
  private coolAcc = 0
  private orderedId = 0
  private dealt = 0
  private remainingEvents: (() => void)[] = []
  readonly roll: () => number
  private visual: () => number
  readonly content: ContentDeck
  sentCount = 0
  everRed = false
  altUsed = false
  firstMarkAt: number | null = null
  private lastMarkAt = -Infinity
  readonly clock: GameClock
  constructor(readonly seed: number, roll = seeded(seed), readonly pace: Pace = defaultPace, history: readonly string[] = [], interests: readonly string[] = [], readonly scriptedBosses = false, private readonly knownSecrets:readonly string[]=[], readonly difficulty:Difficulty='hard') {
    this.roll = roll
    this.pingDraw=seeded(seed ^ 0x254d81)
    this.patrolDraw=seeded(seed ^ 0x71af3)
    this.visual = seeded(seed ^ 0x2618c)
    this.trendDraw=seeded(seed ^ 0x54d2)
    this.secretDraw=seeded(seed ^ 0x6e6747)
    this.nextTrendScore=this.trendGap()
    this.content = new ContentDeck(seeded(seed ^ 0x41a7c),history,interests,pace!=='current')
    this.clock = new GameClock(() => this.step(), () => !!this.ending, () => this.finishStep())
    this.deal()
  }
  get now() { return this.clock.effectiveGameMs }
  private trendGap() {return 1600+100*Math.floor(this.trendDraw()*9)}
  get exposure() {return this.pace==='current'?Math.min(3,this.trendWave):0}
  private get floodRules() { return this.pace==='current' || this.pace==='v051' }
  get mode() {return modes[this.difficulty]}
  get firstPatrol() {return this.pace==='current'?this.mode.firstPatrol:pacing[this.pace].firstPatrol}
  get readingGrace() {return this.sentCount ? 0 : Math.max(0,this.mode.grace-this.now)}
  get moodInterval() { return (this.current?this.mode.room:this.mode.home)-this.exposure*this.mode.exposure }
  // A single send can heal, take damage and tick the clock. Preserve each cause.
  protected get moodFloor() { return 0 }
  private changeMood(amount:number,reason:string,passive=false) {
    const before=this.mood
    this.mood=clamp(before+amount,this.moodFloor)
    const actual=this.mood-before
    if(actual) {
      this.moodEvents.push({id:++this.moodSeq,amount:actual,reason,passive})
      if(this.moodEvents.length>48) this.moodEvents.shift()
    }
    return actual
  }
  get red() { return this.mood < (this.learned.includes(3)?15:30) }
  get alt() { return this.altUntil > 0 && this.current?.id === this.altPost }
  get available(): Tier[] {
    if (this.red) return this.difficulty==='easy'?['mild','red_focus','red_aoe']:['red_focus','red_aoe']
    return this.learned.includes(4) ? ['mild','classic','aggressive','sarcastic'] : ['mild','classic','aggressive']
  }
  get paused() { return this.clock.pauses.size > 0 || this.clock.isSending || !!this.ending }
  private note(s: string) { this.notes.unshift(s); if (this.notes.length > 60) this.notes.pop() }
  get background() { return this.posts.filter(p => p !== this.current && p.pending() > 0) }
  get backgroundCount() { return this.background.reduce((n, p) => n + p.pending(), 0) }
  get pinned() { return [...this.bossPosts.values()].reverse().find(p=>!p.archived) }
  get visibleFeed() {
    const feed=this.pinned ? [this.pinned.id,...this.feed.slice(1)] : [...this.feed]
    if(this.featured) feed.splice(1,0,this.featured.id)
    return feed
  }
  private progression(p:Post) {
    if(this.ending) return
    if(this.scriptedBosses) {
      for(const {id,threshold,story,scripts} of challenges) {
        if(this.settledScore<threshold || this.bossPosts.has(id)) continue
        const selected=this.content.pick(id+'/script',scripts.map(s=>s.bossPost.id))
        const script=scripts.find(s=>s.bossPost.id===selected)!
        const boss=new Post(++this.orderedId,{...story,title:script.bossPost.title,intro:script.bossPost.text},true,this.avatar(true),script)
        this.bossPosts.set(id,boss); this.posts.push(boss)
        this.firstBossMs??=this.clock.realPlayMs
        this.note('热搜解锁：'+boss.story.title)
      }
    } else {
      while(this.settledScore>=this.nextTrendScore) {
        this.trendWave++
        const wave=this.trendWave
        const unlockScore=this.nextTrendScore
        this.nextTrendScore+=this.trendGap()
        const preferredTopics=topics.filter(t=>this.content.hasInterest(t))
        const poolTopics=preferredTopics.length?preferredTopics:topics
        const topic=poolTopics[Math.floor(this.visual()*poolTopics.length)]
        const baseStory=this.content.story(topic)
        const heat=Math.min(96,75+(wave-1)*5)
        const anger=Math.min(96,75+(wave-1)*5)
        const bossStory:Story={...baseStory,topic:'热搜 · '+baseStory.topic,heat,anger}
        const bossId=`trend_${wave}_${baseStory.id}`
        const boss=new Post(++this.orderedId,bossStory,true,this.avatar(true))
        boss.bossWave=wave
        boss.unlockScore=unlockScore
        boss.bossGoal=800+(wave-1)*300
        this.bossPosts.set(bossId,boss); this.posts.push(boss)
        this.firstBossMs??=this.clock.realPlayMs
        this.note(`热搜第 ${wave} 弹解锁：${boss.story.title}（目标净分 ${boss.bossGoal}）`)
      }
    }
    if(!p.boss || p.archived || !p.visited) return
    if(p.story.secret) {
      if(!p.secretProgress?.done) return
      p.archived=true
      p.visitCleared=true
      this.clearedSecrets.add(p.story.id)
      if(this.featured===p) this.featured=null
      this.practice+=3
      const gain=this.changeMood(20,'彩蛋通关')
      this.note('彩蛋通关：'+p.story.topic+'，历练 +3，心情 +'+gain+'。')
      for(const c of p.comments) if(c.status==='unregistered') this.settle(p,c,false,true)
      return
    }
    const rivals=p.actors.filter(a=>a.pro)
    const goal=p.bossGoal || 800
    if(p.net<goal && !(rivals.length && rivals.every(a=>!interactive(a)))) return
    p.archived=true
    if(this.pace==='current') {this.practice+=2; p.visitCleared=true}
    const recovery=p.net>=goal?p.scoreClearMood:p.rivalClearMood
    const gain=this.changeMood(recovery,'热搜通关')
    this.note('热搜通关：'+p.story.title+'，心情 +'+gain)
    for(const c of p.comments) if(c.status==='unregistered') this.settle(p,c,false,true)
  }
  retire() {
    if (this.ending || this.warning || this.clock.isSending) return
    this.ending = 'retired'
  }
  private checkEnd() {
    if (this.ending) return
    if (this.marks >= 3 || this.carnival >= 100) this.ending = 'banned'
    else if (this.mood <= 0) this.ending = 'burnout'
    if (this.ending) this.warning = ''
  }
  private deal() {
    if(!this.featured?.visited) this.featured=null
    const preserved = this.posts.filter(p => p.scanAt || (p.boss && !p.story.secret) || p===this.featured || this.recent.includes(p))
    this.posts = preserved
    const preferredTopics = topics.filter(t => this.content.hasInterest(t))
    this.feed = Array.from({length: 5}, (_, i) => {
      const topic = preferredTopics.length && i < 4
        ? preferredTopics[(i + this.dealt) % preferredTopics.length]
        : topics[(i + this.dealt) % topics.length]
      const story = this.content.story(topic)
      const p = this.newPost(story)
      this.posts.push(p)
      return p.id
    })
    // Separate draw and ids keep normal stories, discussion objectives and trend RNG stable.
    if(this.pace==='current' && !this.scriptedBosses && !this.featured && this.secretDraw()<secretChance) {
      const remaining=secrets.filter(s=>!this.clearedSecrets.has(s.id))
      const uncollected=remaining.filter(s=>!this.knownSecrets.includes(s.id))
      const available=uncollected.length?uncollected:remaining
      const story=available[Math.floor(this.secretDraw()*available.length)]
      if(story) {
        const post=new Post(-100-this.dealt,story,true,8+secrets.indexOf(story))
        post.bossGoal=Math.max(story.secret.goal,800+300*this.trendWave)
        this.featured=post
        this.posts.push(post)
      }
    }
    this.dealt++
  }
  private newPost(story: Story) {
    return new Post(++this.orderedId, story, false, this.avatar(false))
  }
  private avatar(pro:boolean) {
    const abstract=(this.visual()<.8)===pro
    const index=Math.floor(this.visual()*16)
    return (abstract?8:0)+(index<8?index:index+8)
  }
  refresh() {
    if (this.paused || this.current || this.now < this.refreshAt) return
    this.deal()
    this.refreshAt = this.now + 5000
  }
  private actor(p: Post, pro: boolean, name?: string) {
    const actor: Actor = { pro, name: name ?? (pro ? ['只谈逻辑','请先定义一下'][p.actors.filter(a=>a.pro).length % 2] : names[p.actors.length % names.length]),
      avatar: this.avatar(pro), attackAt: p.time + pacing[this.pace].attackEvery, banned: false, marked: false, healed: false }
    p.actors.push(actor)
    return actor
  }
  enter(p: Post) {
    if (this.paused || this.current || p.archived || !this.posts.includes(p)) return
    this.current = p
    p.visitStart=p.comments.length
    if(this.pace==='current' && (!p.boss || this.difficulty!=='hard')) p.firstMentionAfter=null
    p.visitCleared=false
    p.spokeAt=null
    p.visitSpeakers.clear()
    p.visitListened=false
    this.homeRest=0
    if (!p.visited) {
      p.visited = true
      const poster = this.actor(p, !!p.script || !!p.story.baitPoster, p.story.name)
      poster.avatar = p.avatar
      p.add(poster, p.story.intro)
      if(p.script) {
        const other=this.actor(p,true,'只看原档')
        const witness=this.actor(p,false,'刚从前排回来')
        p.cast=new Map([['poster',poster],['troll_a',poster],['troll_b',other],['npc',witness]])
        const first=p.script.scriptedFloors[0]
        const opener=p.cast.get(first.speaker)!
        if(opener!==other) p.add(other,p.script.highEnergyMentions[0].text)
        p.add(opener,first.text).floorId=first.id
      } else {
        p.add(this.actor(p, false), p.story.first, 0, 'npc', 0, 'mild')
      }
      if (!p.script && (p.boss || p.story.short || (p.story.topic !== '无争议日常' && this.roll() < .5))) {
        const firstTroll = p.add(this.actor(p, true), p.story.troll, 0, 'npc', 0, 'aggressive')
        if (p.boss && !poster.pro) {
          p.add(this.actor(p, true), p.story.toTroll.aggressive, firstTroll.id, 'npc', 0, 'aggressive')
        }
      }
    }
    this.decay()
    this.checkEnd()
  }
  exitPlan(p:Post) {
    const remaining=p.spokeAt===null?0:Math.max(0,p.spokeAt+18000-p.time)
    const hasty=this.pace==='current' && remaining>0 && !p.visitCleared && !p.archived
    const cover=hasty && this.learned.includes(10) && this.now>=this.escapeAt
    const raises=hasty && !cover
    const next=raises?Math.min(4,this.attention+1):this.attention
    const observed=this.pace==='current' && !p.boss && !p.observed && p.spokeAt!==null && !remaining && p.visitListened && p.visitSpeakers.size>=2
    return {raises,next,loss:raises?[0,0,1,3,5][next]:0,review:raises && next>=3,cover,remaining,observed}
  }
  leave() {
    const p = this.current
    if (!p || this.paused) return
    const exit=this.exitPlan(p)
    if(exit.observed) {
      p.observed=true
      const gain=this.changeMood(5,'守楼完成')
      if(!p.reviewPracticed) {this.practice++; p.reviewPracticed=true}
      this.note('守楼完成，心情 +'+gain+'。')
    }
    this.attention=exit.next
    if(exit.cover) this.escapeAt=this.now+70000
    if(exit.review) p.begin(this.now)
    const loss=-this.changeMood(-exit.loss,'过早撤帖')
    if(exit.raises || exit.cover) this.note(exit.cover?'留好退路已生效，进入冷却。':
      '撤帖关注 '+exit.next+'/4'+(loss?'，心情 −'+loss:'')+(exit.review?'，本帖交后台复核。':'。'))
    for (const c of p.comments) {
      if (c.status === 'unregistered') this.settle(p, c, false, true)
    }
    p.chaos = 0
    p.comboCount=0; p.comboTarget=0
    this.lastRival=null; this.rivalStreak=0
    this.current = null
    this.checkEnd()
    if (!p.boss) {
      this.recent=[p,...this.recent.filter(item=>item!==p)].slice(0,3)
      const slot = this.feed.indexOf(p.id)
      if (slot >= 0) {
        const fresh = this.newPost(this.content.story(p.story.category))
        this.posts.push(fresh)
        this.feed[slot] = fresh.id
      }
      this.posts = this.posts.filter(post => this.feed.includes(post.id) || this.recent.includes(post) || post.scanAt || post.boss)
    }
  }
  buy(id: number) {
    const skill = skills.find(s => s.id === id)
    if (!skill || skillState(skill,this.learned,this.coins,this.practice)!=='ready' || this.ending || this.clock.isSending ||
      [...this.clock.pauses].some(reason => reason !== 'skills')) return false
    this.coins -= skill.price
    this.learned = [...this.learned, id]
    this.firstBuyMs ??= this.clock.realPlayMs
    return true
  }
  switchAlt() {
    const p = this.current
    if (!p || p.archived || this.paused || !this.learned.includes(1) || p.altBanned || this.altUntil || this.now < this.altCd) return
    this.altPost = p.id
    this.altUntil = this.now + 15000
  }
  report(c: Comment) {
    const p = this.current
    if (!p || p.archived || this.paused || !this.learned.includes(7) || p.reportUsed || !p.comments.includes(c) || !interactive(c.actor) || !c.actor.pro) return
    // A report opens a new review of this NPC floor, even after a prior visit.
    if(c.settled) {c.settled=false;c.status='unregistered';if(p.scanAt) p.backlog.push(c)}
    if (!p.scanAt) p.begin(this.now)
    c.reported = p.reportUsed = true
    p.prioritize(c)
    this.note('已举报，管理员将优先查看该评论。')
  }
  private skillPost(id:number,c:Comment) {
    const p=this.current
    return p && !p.archived && !this.paused && this.learned.includes(id) && p.comments.includes(c)?p:null
  }
  remove(c:Comment) {
    const p=this.skillPost(2,c)
    if(!p || c.author==='npc' || c.settled || this.now<this.deleteAt) return false
    this.deleteAt=this.now+12000
    p.removeQueued(c,this.now)
    this.settle(p,c,false,false,true)
    return true
  }
  message(c:Comment) {
    const p=this.skillPost(5,c)
    if(!p || !interactive(c.actor) || c.actor.pro || c.actor.primed || this.now<this.messageAt) return false
    c.actor.primed=true; this.messageAt=this.now+20000
    p.anger=clamp(p.anger+15); this.carnival=clamp(this.carnival+8)
    this.note('私信已送达 '+c.actor.name+'，狂欢值 +8')
    this.checkEnd()
    return true
  }
  promote(c:Comment) {
    const p=this.skillPost(8,c)
    if(!p || !p.scanAt || p.promoted || this.coins<80 || c.author==='npc' || c.tier!=='mild' || !p.locked.includes(c)) return false
    this.coins-=80; p.promoted=true; p.heat=clamp(p.heat+15)
    c.promoted=true; p.prioritize(c); p.scanAt+=3000
    this.note('控评已置顶 #'+c.id+'，本轮扫描延后 3 秒')
    return true
  }
  block(c:Comment) {
    const p=this.skillPost(9,c)
    if(!p || !interactive(c.actor) || !c.actor.pro || this.now<this.blockAt) return false
    c.actor.blocked=true; this.blockAt=this.now+25000
    p.heat=clamp(p.heat-10,10)
    this.note('已在本帖拉黑 '+c.actor.name)
    this.progression(p)
    return true
  }
  choices(c:Comment) {
    const p=this.current
    if(!p || p.archived) return []
    if(c===p.composer) {
      if(p.script) return []
      const menu=this.content.choices(p.story,c,this.available,true,p.hasDiversion)
      if(p.story.exclusiveDeck) return menu
      const extra=this.content.diversion(p.story,c,this.available)
      if(extra && !menu.some(o=>o.text===extra.text)) menu.push(extra)
      return menu
    }
    if(!p.comments.includes(c) || !interactive(c.actor)) return []
    return scriptOptions(p,c,this.available,t=>this.content.pick(p.story.id+'/fallback/'+t,voices[p.story.category][t])) ??
      this.content.choices(p.story,c,this.available,!p.script)
  }
  exchangeAction(p:Post,c:Comment,tier:Tier,text:string) {
    const exchange=p.story.exchange
    if(!exchange || !interactive(c.actor)) return
    if(c===p.followupFloor && !p.followedUp && tier==='mild') return 'defuse'
    if(tier!=='classic') return
    if(c===p.followupFloor && !p.followedUp && text===exchange.callback) return 'callback'
    const witness=exchange.parent==='witness'
    if(!p.exchangePlayed && c.text===(witness?p.story.first:p.story.troll) &&
      text===(witness?p.story.toWitness:p.story.toTroll).classic) return 'hook'
  }
  review(tier:Tier,text:string,flood:FloodLevel=0) {
    const base=this.floodRules || this.pace==='v050'?reviewRisk(tier,text):tiers[tier].violation
    return Math.max(base,flood===2?.95:flood===1?.75:0)
  }
  patrolChance(p:Post) {
    const calm=(this.floodRules || this.pace==='v050') && p.recentReviewRisk.length>0 && Math.max(...p.recentReviewRisk)<=.12
    return entryChance(p.heat,p.anger,p.boss)*pacing[this.pace].entryScale*this.mode.patrol*(calm ? .6 : 1)
  }
  forecast(p:Post, target:Comment, tier:Tier, text='') {
    const comboCount=target.id!==0 && p.comboTarget===target.id?Math.min(4,p.comboCount+1):1
    const combo=this.learned.includes(6)?1+(comboCount-1)*.2:1
    const targetMult=target.actor?.pro || target.id===1 ? 1 : (npcTierMeta[target.tier as NpcTier]?.mult ?? 1)
    const tuned=this.pace==='current'
    const momentum=tuned?Math.min(p.chaos,140):p.chaos
    const earned=reward(tier,!!target.actor?.pro,p.heat,tuned?p.heat:p.anger,momentum,combo,targetMult)
    const fresh=!!target.actor && !p.engaged.has(target.actor)
    const catchOn=tuned && tier==='classic' && p.heat>=45 && p.anger<65 && fresh
    const control=this.learned.includes(14)
    const deescalate=tuned && tier==='mild' && p.anger>=55 && this.now-p.cooledAt>=(control?12000:18000) && this.carnival>=5
    const charge=tuned && isStrong(tier)?Math.round(earned.chaos*(.8+p.anger/100)):earned.chaos
    // The original game settles in chunks of five. Smaller steps make each reply's cost legible.
    const risk=tuned
      ? convertRisk(this.remainder,charge,this.mode.riskStep/5,1)
      : convertRisk(this.remainder,charge,pacing[this.pace].riskStep)
    const pressure=p.story.secret?2:p.bossWave
    const spotlight=tuned && pressure && (isStrong(tier) || tier==='classic')?Math.round(Math.min(6,pressure*2)*this.mode.pressure):0
    risk.risk+=spotlight
    if(deescalate) risk.risk=Math.max(-this.carnival,risk.risk-(control?9:5))
    const flood=this.floodRules && isStrong(tier)?p.floodLevel(this.now):0
    const advances=tuned && !p.boss && !flood && p.discussion.matches(target,tier)
    const completes=advances && p.discussion.progress===2
    const counter=tuned && this.learned.includes(12) && !p.counterUsed && !flood && target.actor?.pro && isStrong(tier) && p.anger>=55
    if(counter) risk.risk+=Math.round(3*this.mode.pressure)
    const points=flood===2?0:flood===1?Math.round(earned.chaos*.5):Math.round(earned.points*(catchOn?1.5:1))+
      (completes?(this.learned.includes(13)?145:60):0)+(counter?90:0)
    const action=this.exchangeAction(p,target,tier,text)
    const defuse=action==='defuse'
    const actor=target.actor,parent=p.comments[target.parent-1]
    const onTopic=tuned && !p.boss && !flood && !target.diverted && !startsDiversion(p.story,text)
    const conversation=!!(onTopic && target.directReply && actor && !actor.pro && parent && parent.author!=='npc' &&
      !parent.flood && parent.status!=='violated' && parent.status!=='deleted_by_player' &&
      (tier==='classic' || tier==='mild') && !p.conversationRewarded && this.now>=this.conversationAt)
    const recoveryReady=!tuned || this.now>=this.recoverAt
    const fracture=actor && !actor.pro ? (actor.primed?1:breakChance(tier,p.anger)) : 0
    const canRecover=!!actor && recoveryReady && (!tuned || !this.brokenActors.has(actor))
    const effects:{reason:string;amount:number}[]=[]
    const effect=(reason:string,amount:number)=>effects.push({reason,amount})
    if(completes && this.learned.includes(15) && this.mood<=50 && this.now>=this.rallyAt) effect('稳定军心',5)
    if(onTopic && completes && this.now>=this.discussionAt) effect('完成讨论',4)
    if(conversation) effect('聊起来了',4)
    if(action==='callback') effect('接住追评',4)
    if(actor?.pro && tier==='mild' && !defuse) effect('温和回应职业串子',tuned && !p.boss && !p.story.exclusiveDeck?-5:-10)
    if(actor?.pro && tier==='sarcastic' && !actor.healed && recoveryReady) effect('阴阳职业串子',5)
    const moodAfter=effects.reduce((m,e)=>clamp(m+e.amount,this.moodFloor),this.mood)
    const moodDelta=moodAfter-this.mood
    const breakGain=fracture && canRecover ? Math.min(6,100-moodAfter) : 0
    const ping=pingChance(this.difficulty,tier,!!actor?.pro,p.boss)
    const changes=tuned?roomShift(p.heat,p.anger,tier,defuse):{heatDelta:tiers[tier].heat,angerDelta:tiers[tier].anger-(defuse?12:0)}
    changes.heatDelta=clamp(p.heat+changes.heatDelta,10)-p.heat
    changes.angerDelta=clamp(p.anger+changes.angerDelta,10)-p.anger
    return {points,effects,moodDelta,fracture,breakGain,ping,chaos:flood?0:earned.chaos,...risk,...changes,spotlight,advances,completes,counter,catchOn,deescalate,comboCount,combo,flood,review:this.review(tier,text,flood)}
  }
  comment(tier:Tier,text:string) {
    return this.current ? this.reply(this.current.composer,tier,text) : false
  }
  reply(target: Comment, tier: Tier, text: string, menu:readonly {tier:Tier;text:string}[] = []) {
    const p = this.current
    if (!p || this.paused || p.archived || !this.available.includes(tier)) return false
    const top=target===p.composer
    if(top ? p.script : !p.comments.includes(target) || !interactive(target.actor)) return false
    const script=scriptOptions(p,target,this.available,t=>voices[p.story.category][t].includes(text)?text:'')
    const choice=script?.find(x=>x.tier===tier && x.text===text)
    if(!text.trim() || (script && !choice)) return false
    const { heat, anger, chaos } = p
    const actor = target.actor
    const firstMoodEvent=this.moodSeq
    p.firstMentionAfter??=p.readingMs+(this.pace==='current' && (!p.boss || this.difficulty!=='hard')?this.mode.firstPing:3000)
    const earned=this.forecast(p,target,tier,text)
    p.spokeAt??=p.time
    if(actor) {
      p.visitSpeakers.add(actor)
      actor.lastExchangeAt=this.now
    }
    if(tier==='mild') p.visitListened=true
    if(earned.counter) p.counterUsed=true
    if(earned.advances) p.discussion.advance(target)
    if(earned.completes) {
      this.practice++
      this.attention=Math.max(0,this.attention-2)
      p.visitCleared=true
      this.note(p.discussion.play.name+'完成，历练 +1，账号关注 '+this.attention+'/4。')
    }
    if(earned.catchOn && actor) p.engaged.add(actor)
    if(earned.deescalate) p.cooledAt=this.now
    p.lastReplyAt=p.time
    if(this.floodRules) this.survivalUntil=this.now+(earned.flood?0:15000)
    p.comboCount=earned.comboCount
    p.comboTarget=target.id
    const combo=earned.combo
    this.sentCount++
    if (this.alt) this.altUsed = true
    if (this.red) this.everRed = true
    this.content.recordChoice(p.story,target,tier,text)
    p.recentReviewRisk=[...p.recentReviewRisk.slice(-2),earned.review]
    if(this.floodRules && isStrong(tier)) p.recordStrong(this.now)
    if(actor?.pro && ['aggressive','sarcastic','red_focus'].includes(tier)) {
      this.rivalStreak=this.lastRival===actor?this.rivalStreak+1:1
      this.lastRival=actor
      if(this.rivalStreak>=3) this.provokedActors.add(actor)
    } else { this.rivalStreak=0; this.lastRival=null }
    this.remainder = earned.remainder
    this.carnival = clamp(this.carnival + earned.risk)
    this.score += earned.points
    this.coins += earned.points
    p.chaos += earned.chaos
    const own = p.add(null, text, target.id, this.alt ? 'alt' : 'main', earned.points, tier)
    for(const {reason,amount} of earned.effects) {
      this.changeMood(amount,reason)
      if(reason==='稳定军心') this.rallyAt=this.now+40000
      if(reason==='完成讨论') this.discussionAt=this.now+20000
      if(reason==='聊起来了') {
        p.conversationRewarded=true
        this.conversationAt=this.now+24000
      }
      if(reason==='阴阳职业串子' && actor) {
        actor.healed=true
        this.recoverAt=this.now+20000
      }
    }
    const refocus=top && !own.diverted && p.hasDiversion
    if(refocus) p.topicUntil=p.readingMs+30000
    if(earned.flood) {
      own.flood=earned.flood
      p.begin(this.now)
      p.prioritize(own)
      this.note('同帖连续强攻，管理员优先查看 #'+own.id+'，本句'+(earned.flood===2?'不再得分。':'只计基础收益的一半。'))
    }
    if(choice) {
      target.answered=true
      const next=p.script!.scriptedFloors.find(f=>f.id===choice.next)
      if(next) {
        const speaker=p.cast.get(next.speaker)!
        // A removed rival cannot return. A witness reads that turn from the thread.
        p.queueReply('script',speaker,own.id,next.text,0,next.id)
      }
    }
    const exchange=p.story.exchange
    const action=this.exchangeAction(p,target,tier,text)
    if(exchange && actor && action==='hook') {
      p.queueReply('followup',actor,own.id,exchange.answer)
      p.exchangePlayed=true
    } else if(action==='callback' || action==='defuse') {
      p.followedUp=true
      if(action==='callback') {
        const gain=this.moodEvents.find(e=>e.id>firstMoodEvent && e.reason==='接住追评')?.amount??0
        this.note('接住了 '+actor?.name+' 的追评，心情 +'+gain)
      } else this.note('顺势收场，本帖攻击性 −12')
    }
    p.heat = clamp(heat + earned.heatDelta, 10)
    p.anger = clamp(anger + earned.angerDelta, 10)
    if(!own.diverted) p.npcAt = Math.min(p.npcAt, p.time + (tier === 'mild' ? 3500 : 2000))
    // Direct replies take the place of ambient chatter. Scripted beats own their turn.
    const repeated=!top && target.id===p.lastThreadTarget && p.readingMs-p.lastThreadAt<6200
    const routes=secretRoutes(p.story)
    const finale=routes.some(r=>r.lines.at(-1)===text && r.lines.at(-2)===target.text)
    const priority=text===p.story.replies.classic || routes.some(r=>r.opener===text) || (repeated && !!hardReply(p.story,text,'classic',own.ancestry))
    if(top && p.story.openingReplies) {
      const lines=p.story.openingReplies[tier]
      if(lines?.length) {
        const speaker=p.actors.find(a=>!a.pro && interactive(a) && a!==p.comments[0].actor) ?? this.actor(p,false)
        p.queueReply('thread',speaker,own.id,this.content.pick(p.story.id+'/opening/'+tier,lines))
      }
    }
    if(!finale && !p.script && !p.story.exclusiveDeck && action!=='hook' && this.pace==='current' && (!repeated || priority)) {
      const bystander=()=>p.actors.filter(a=>!a.pro).length<8 ? this.actor(p,false) :
        p.actors.find(a=>!a.pro && a!==actor && interactive(a)) ?? this.actor(p,false)
      // An exhausted bystander can yield the next top-level retort to another reader.
      const speaker=(!actor || (!actor.pro && !target.parent && this.brokenActors.has(actor) && !priority))
        ? bystander() : actor
      const next=this.content.continueThread(p.story,own,p.heat,p.chaos,
        refocus || own.diverted?p.comments:undefined,p.pendingReplies.map(r=>r.text))
      p.queueReply('thread',speaker,own.id,next.text,0,undefined,next.tier)
      if(p.story.id==='secret_pause' && !p.echoedOption && !own.diverted && (top || target.id===1)) {
        // Quote only a real, unselected opener. It stays available for another thread.
        const other=menu.find(o=>o.text!==text && o.text===p.story.replies[o.tier])
        const poster=p.comments[0].actor
        if(other && interactive(poster)) {
          p.queueReply('echo',poster,own.id,'「'+other.text+'」\n这句你没选。我这边为什么也收到了？',3500)
          p.echoedOption=true
        }
      }
      p.lastThreadTarget=target.id
      p.lastThreadAt=p.readingMs
    }
    const draw = !actor || actor.pro ? null : this.roll()
    if (actor && draw !== null && (actor.primed || draw < earned.fracture)) {
      actor.primed=false
      if(!finale) this.content.bursts(p.story,2 + Math.floor(this.roll() * 3), tier,own,p.pendingReplies.find(r=>r.parent===own.id)?.text)
        .forEach((line,i)=>p.queueReply('burst',actor,own.id,line,i*2000))
      this.breaks++
      const restores=this.pace!=='current' || (!this.brokenActors.has(actor) && this.now>=this.recoverAt)
      this.brokenActors.add(actor)
      const gain=restores?this.changeMood(6,'路人破防'):0
      this.note(actor.name+' 破防了'+(gain?'，心情 +'+gain:''))
      if(restores) this.recoverAt=this.now+20000
      p.heat = clamp(p.heat + (this.pace==='current'?shift(p.heat,3):6))
      p.anger = clamp(p.anger + (this.pace==='current'?shift(p.anger,2):6))
    }
    own.receipt=[earned.completes?'完成讨论 · 历练 +1':earned.advances?'讨论 '+p.discussion.progress+'/3':'',earned.counter?'逆风开麦':'',earned.catchOn?'接热度 ×1.5':earned.deescalate?'降调解围':earned.flood?'刷屏受查':'',
      ...this.moodEvents.filter(e=>e.id>firstMoodEvent).map(e=>e.reason+' · 心情 '+signed(e.amount)),
      '热度 '+signed(p.heat-heat),'攻击性 '+signed(p.anger-anger),'狂欢值 '+signed(earned.risk)].filter(Boolean).join(' · ')
    const destination=actor?'#'+target.id+' '+actor.name:'主评论'
    this.audit.unshift('帖 '+p.id+' / #'+own.id+' '+own.author+' → '+destination+' · H '+heat+' / A '+anger+' / S '+chaos+' · '+tiers[tier].label+' ×'+(actor?.pro ? tiers[tier].pro : tiers[tier].civilian)+' → 串度 +'+earned.chaos+'，积分与币 +'+earned.points+'，余数 '+earned.remainder+'，'+own.receipt+'，破防抽值 '+(draw?.toFixed(3) ?? '—'))
    if(earned.flood) this.audit.unshift('帖 '+p.id+' / #'+own.id+' 刷屏优先受查，'+(earned.flood===2?'本句零收益':'仅取基础收益的一半')+'，违规阈值 '+earned.review)
    else if(combo>1) this.audit.unshift('连回 #'+target.id+'，积分倍率 ×'+combo.toFixed(1))
    this.checkEnd()
    this.clock.sent()
    return true
  }
  settle(p: Post, c: Comment, violation: boolean, exempt = false, removed = false) {
    if (this.ending || !p.comments.includes(c) || c.settled) return
    c.settled = true
    c.status = removed?'deleted_by_player':violation ? 'violated' : 'cleared'
    if (c.author === 'npc') return
    if(this.pace==='current' && !exempt && !removed && !violation && this.current===p && c.id>p.visitStart) {
      p.visitCleared=true
      if(!p.boss && !p.reviewPracticed) {
        p.reviewPracticed=true; this.practice++
        this.note('本帖首次在场通过复核，历练 +1。')
      }
      if(this.learned.includes(11) && this.now>=this.clarifyAt) {
        this.clarifyAt=this.now+30000
        this.attention=Math.max(0,this.attention-1); const gain=this.changeMood(4,'公开澄清')
        this.note('公开澄清生效，关注 −1，心情 +'+gain+'。')
      }
    }
    const loss = Math.round(c.points * (removed ? 0.3 : violation ? 0.5 : 0))
    this.score = Math.max(0, this.score - loss)
    this.settledScore += c.points - loss
    if(!this.bestSettled || c.points-loss>this.bestSettled.net) this.bestSettled={text:c.text,net:c.points-loss}
    p.net += c.points - loss
    if(exempt) this.exemptNet+=c.points
    this.audit.unshift('帖 '+p.id+' / #'+c.id+' '+(removed?'主动删评':violation ? '违规' : exempt ? '退帖免查' : '扫描放行')+'，总分 −'+loss+'，乐子币不变，已结案 +'+(c.points-loss))
    if (violation) {
      this.note('「'+p.story.title+'」删评，积分 −'+loss)
      if (c.author === 'alt') {
        p.altBanned = true
        if (this.altPost === p.id && this.altUntil) { this.altUntil = 0; this.altCd = this.now + 30000 }
      } else {
        const markRoll = this.roll()
        const policy=pacing[this.pace]
        const gap=c.flood?10000:policy.markGap
        const markFloor=c.flood===2?.75:c.flood===1?.4:0
        const chance=this.now-this.lastMarkAt<gap ? 0 : Math.max(markFloor,this.carnival / 100 * policy.markScale)
        this.audit.unshift('帖 '+p.id+' / #'+c.id+' 标记抽值 '+markRoll.toFixed(3)+'，判定阈值 '+chance.toFixed(2))
        if (markRoll < chance) {
          this.firstMarkAt ??= this.now
          this.lastMarkAt = this.now
          const gain=this.marks===0?policy.firstMarkGain:policy.markGain
          this.marks++
          this.carnival = clamp(this.carnival + gain)
          this.warning = '「'+p.story.title+'」第 #'+c.id+' 楼'+(c.flood?'因连续强攻被优先审查并标记':'被标记')+'：「'+c.text+'」。该楼扣 '+loss+' 分，乐子币保留，狂欢值 +'+gain+'。'
          this.clock.pauses.add('warning')
        }
      }
    }
    this.checkEnd()
    this.progression(p)
  }
  acknowledge() { this.warning = ''; this.clock.resume('warning') }
  protected pingRoll() {return this.pingDraw()}
  protected get naturalPatrol() {return this.pace==='current'}
  private inspectNpc(p:Post,c:Comment) {
    const actor=c.actor
    if(!this.naturalPatrol || !interactive(actor) || p.archived || p.script || p.story.secret || p.story.exclusiveDeck) return
    const risk=reviewRisk(c.tier,c.text)
    const recent=this.now-(actor.lastExchangeAt??-Infinity)<=24000
    const targeted=c.mentioned || (c.parent>0 && p.comments[c.parent-1]?.author!=='npc')
    // Quiet spectators and untouched opening floors are not random casualties.
    if(!targeted && !recent && risk<.48) return
    if(!actor.pro && risk<.28) return
    const marked=actor.marked
    const chance=actor.pro
      ? Math.min(.62,.06+risk*.24+(recent ? .11 : 0)+(targeted ? .10 : 0)+(c.mentioned ? .06 : 0)+(marked ? .2 : 0))
      : risk*.09+(marked ? .08 : 0)
    // The last rival in a trend must be cleared by the player.
    const protectedRival=p.boss && actor.pro && !p.actors.some(a=>a!==actor && a.pro && interactive(a))
    const ban=protectedRival?0:p.boss?chance*.5:chance
    const draw=this.patrolDraw()
    if(draw<ban) {
      p.ban(actor,c.id,this.now)
      this.note('管理员巡逻封禁了 '+actor.name+' · #'+c.id+'「'+p.story.title+'」')
    } else if(!marked && draw<ban+(actor.pro ? .24 : .09)) {
      actor.marked=true
      this.note('管理员巡逻标记了 '+actor.name+' · #'+c.id+'「'+p.story.title+'」')
    }
    this.audit.unshift('帖 '+p.id+' / #'+c.id+' 自然巡逻 '+actor.name+' 抽值 '+draw.toFixed(3)+'，封禁阈值 '+ban.toFixed(3)+
      (actor.banned?' · 封禁':!marked && actor.marked?' · 标记':' · 放行'))
  }
  private scan(p: Post) {
    const c = p.locked.shift()
    if (!c) return
    p.lastScan = c.id
    if (c.reported && c.actor) {
      const reportRoll = this.roll()
      let result=' 已被标记'
      if (reportRoll < .85) {
        p.ban(c.actor,c.id,this.now)
        this.provokedActors.add(c.actor)
        result=' 已封禁'
        if(p!==this.current) result+=' · 已离帖，未恢复心情'
        else if(this.now<this.reportRewardAt) result+=' · 举报恢复冷却中'
        else {
          const gain=this.changeMood(12,'在场举报成功')
          if(this.pace==='current') this.reportRewardAt=this.now+30000
          result+=gain?' · 心情 +'+gain:' · 心情已满'
        }
      } else c.actor.marked = true
      this.note('「'+p.story.title+'」的 '+c.actor.name+result)
      this.audit.unshift('帖 '+p.id+' / #'+c.id+' 举报抽值 '+reportRoll.toFixed(3)+'，封禁阈值 0.85')
      this.progression(p)
    } else if(c.actor) this.inspectNpc(p,c)
    const draw = c.author === 'npc' ? null : this.roll()
    const chance=this.review(c.tier,c.text,c.flood)
    if (draw !== null) this.audit.unshift('帖 '+p.id+' / #'+c.id+' 巡逻抽值 '+draw.toFixed(3)+'，违规阈值 '+chance)
    this.settle(p, c, draw !== null && draw < chance)
    if (!p.locked.length) p.nextRound()
    p.scanAt = p.locked.length ? this.now + (p.boss ? 1200 : 1500) : 0
  }
  private decay() {
    const threshold = this.moodInterval
    while (this.moodAcc >= threshold) { this.changeMood(-1,this.current?'帖内消耗':'主页消耗',true); this.moodAcc -= threshold }
  }
  private step() {
    if (this.red) this.everRed = true
    if(this.now<=this.survivalUntil) this.survivalMs+=100
    if (this.altUntil && this.now >= this.altUntil) { this.altUntil = 0; this.altCd = this.now + 30000 }
    const current = this.current
    for (const p of this.posts) {
      if (p.scanAt && this.now >= p.scanAt) this.remainingEvents.push(() => this.scan(p))
    }
    this.remainingEvents.push(() => this.foreground(current), () => {
      if(this.now>this.mode.grace || this.sentCount) this.moodAcc += 100
      this.decay()
      this.checkEnd()
      if (!current && !this.ending) {
        if(this.attention && (this.homeRest+=100)>=30000) {this.attention--; this.homeRest=0}
        this.coolAcc += 100
        if (this.coolAcc >= 3000) { this.coolAcc -= 3000; this.carnival = clamp(this.carnival - 3) }
      }
    })
    this.finishStep()
  }
  private finishStep() {
    while (this.remainingEvents.length && !this.ending && !this.clock.pauses.size) this.remainingEvents.shift()!()
  }
  private foreground(p: Post | null) {
    if (p && !p.archived) {
      p.time += 100
      if(!this.clock.advancingSend) {
        p.readingMs+=100
        if(p.deliverReply()) p.lastAutoFloorAt=p.time
      }
      const tuned=this.pace==='current'
      if(tuned && p.time%5000===0) {
        const resting=p.time-p.lastReplyAt>=8000
        if(!p.boss && p.heat>p.story.heat) p.heat=Math.max(p.story.heat,p.heat-(resting?2:1))
        if(p.anger>10 && resting) p.anger=Math.max(10,p.anger-3)
      }
      if(p.boss && p.time>60000 && p.time%1000===0 && p.heat>15) p.heat=Math.max(15,p.heat-5)
      const policy=pacing[this.pace]
      if (!p.scanAt && this.now >= this.firstPatrol && p.time % 1000 === 0 && this.roll() < this.patrolChance(p)) p.begin(this.now)
      const inConversation=tuned && !p.script && !p.story.exclusiveDeck && p.time-p.lastReplyAt<6500 && p.spokeAt!==null
      const space=()=>!tuned || p.time-p.lastAutoFloorAt>=2500
      const maxPro = p.boss && p.bossWave >= 2 ? 3 : 2
      if (!inConversation && space() && p.time % (tuned?16000:8000) === 0 && p.actors.filter(a => a.pro && interactive(a)).length < maxPro && this.roll() < (p.heat + p.anger) / 400) {
        const speaker=this.actor(p,true)
        const first=p.comments.find(c=>!c.diverted && c.text===p.story.troll && interactive(c.actor))
        p.add(speaker,first?p.story.toTroll.classic:p.story.troll,first?.id??0,'npc',0,first?'classic':'aggressive')
        p.lastAutoFloorAt=p.time
      }
      const playerSpoke = p.comments.some(c => c.author === 'main' || c.author === 'alt')
      for (const a of p.actors) {
        if (!playerSpoke || (p.firstMentionAfter??0)>p.readingMs || !space() || !a.pro || !interactive(a) || a.attackAt > p.time || p.time < p.nextMentionAt) continue
        const contextual=tuned && !p.script && !p.story.exclusiveDeck
        const ordinary=contextual && !p.boss
        const limited=this.difficulty!=='hard'
        const parent=contextual || limited?p.mentionTarget(ordinary || limited):undefined
        if(limited) {
          if(!parent) continue
          // Consume even a failed opportunity. No retries by other actors or subsequent ticks.
          p.markMention(parent)
          const challenged=!!p.comments[parent.parent-1]?.actor?.pro
          if(this.pingRoll()>=pingChance(this.difficulty,parent.tier,challenged,p.boss)) continue
        }
        // Only challenges can apply pressure without a fresh player comment.
        const fallback=!limited && contextual && p.boss && (!parent || parent.id===p.lastMentioned) && p.hasDiversion
        if(contextual && !parent && !fallback) continue
        const attackInterval = p.boss && p.bossWave >= 2
          ? Math.max(12000, (tuned?22000:policy.attackEvery) - (p.bossWave - 1) * 2000)
          : (tuned?22000:policy.attackEvery)
        a.attackAt = p.time + (ordinary?28000:attackInterval)
        p.nextMentionAt = p.time + (limited?this.mode.pingGap:ordinary?22000:tuned?14000:policy.attackGap)
        const rolled=policy.attackMin+Math.floor(this.roll()*policy.attackSpread)
        const damage=Math.round((ordinary && this.mood<=30 ? Math.min(4,rolled) : rolled)*this.mode.damage)
        const calm=contextual && !p.boss && !p.detourActive && parent?.tier==='mild' && !parent.diverted && p.visitSpeakers.size>=2
        const damageTaken=Math.max(1,(this.learned.includes(3)?Math.floor(damage/2):damage)-(calm?1:0))
        const loss=-this.changeMood(-damageTaken,'被点名')
        const queued=p.pendingReplies.map(r=>r.text)
        const topic=fallback?(this.content.topicFloor(p.story,p.comments,a,queued) ??
          this.content.topicChatter(p.story,p.comments,a,queued)):undefined
        const text=fallback?(topic?.text??p.story.aside) :
          parent && !p.story.exclusiveDeck?this.content.interjection(p.story,parent,p.comments,queued):
          p.script ? this.content.pick(p.story.id+'/mention',p.script.highEnergyMentions.map(m=>m.text)) :
            this.content.mention(p.story,mentions[p.story.category])
        if(parent && !fallback && !limited) p.markMention(parent)
        const ping=p.add(a, '@你 '+text,fallback?topic?.parent??0:parent?.id??0,'npc',0,'aggressive')
        ping.mentioned=true
        ping.receipt='点名 · 心情 −'+loss
        p.lastAutoFloorAt=p.time
        this.note(a.name+' @ 了你，心情 −'+loss)
        this.checkEnd()
        if (this.ending) return
      }
      const detourWindow=inConversation && p.detourActive && p.time>=p.npcAt &&
        !p.pendingReplies.some(r=>r.kind==='thread' && (!p.comments[r.parent-1]?.diverted || r.due<=p.readingMs+1500))
      if (p.time >= p.npcAt && space() && (detourWindow || (!inConversation && !p.pendingReplies.some(r=>r.kind==='thread')))) {
        const buzz = p.heat + p.chaos * 0.8
        p.npcAt = p.time + (tuned?crowdInterval(p.heat):Math.max(1200, 7600 - buzz * 38))
        p.lastAutoFloorAt=p.time
        const wave = !tuned && buzz >= 110 ? 2 : 1
        for (let w = 0; w < wave; w++) {
          const audience = p.actors.filter(a => !a.pro && interactive(a))
          const a = audience.length < 8 ? this.actor(p, false) : audience[(p.comments.length + w) % audience.length]
          const grounded=tuned && !p.script && !p.story.exclusiveDeck
          const refocused=p.readingMs<p.topicUntil
          const stayOnTopic=grounded && (refocused || p.hasDiversion || p.story.secret)
          if(stayOnTopic || (grounded && this.visual()<.75)) {
            const queued=p.pendingReplies.map(r=>r.text)
            const line=this.content.topicFloor(p.story,p.comments,a,queued) ??
              (stayOnTopic?this.content.topicChatter(p.story,p.comments,a,queued):undefined)
            if(line) {
              p.add(a,line.text,line.parent,'npc',0,line.tier).ambient=true
              continue
            }
            if(stayOnTopic) continue
          }
          const npcTargets = p.comments.filter(c => c.actor !== a && interactive(c.actor) && c.status !== 'violated' && c.status !== 'deleted_by_player' &&
            (!grounded || (!c.diverted && (c.depth??0)<3)))
          const replyTarget = npcTargets.length > 1 && this.visual() < (0.42 + Math.min(0.3, p.chaos / 200))
            ? npcTargets[Math.floor(this.visual() * npcTargets.length)]
            : null
          const pickedTier = this.content.pickNpcTier(p.heat, p.chaos)
          if (replyTarget) {
            const reply = this.content.npcReply(p.story, replyTarget.text, pickedTier, replyTarget.tier as NpcTier, p.heat, p.chaos, replyTarget.ancestry)
            p.add(a, reply.text, replyTarget.id, 'npc', 0, reply.tier).ambient=true
            if (!tuned && !p.boss) {
              p.heat = clamp(p.heat + npcTierMeta[reply.tier].heat, 10)
              p.anger = clamp(p.anger + npcTierMeta[reply.tier].anger, 10)
            }
          } else {
            const text = this.content.bystander(p.story, pickedTier, p.heat, p.chaos)
            p.add(a, text, 0, 'npc', 0, pickedTier).ambient=true
            if (!tuned && !p.boss) {
              p.heat = clamp(p.heat + npcTierMeta[pickedTier].heat, 10)
              p.anger = clamp(p.anger + npcTierMeta[pickedTier].anger, 10)
            }
          }
        }
      }
    }
  }
}
