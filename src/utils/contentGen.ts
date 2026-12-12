import { stories, voices, type Story } from '../data/feed'
import { secretRoutes } from '../data/secrets'
import { hardReply, counterLines, subjectLines, isChant, detourNext, detourStart, startsDiversion } from '../data/threadLines'
import type { Topic } from '../data/schema'
import type { Tier } from '../core/calculator'
import type { Comment } from '../core/posts'
import { pack, variants } from '../data/catalog'
import { gradedBystanders, gradedNpcReplies, stanceReplies, tagReplies, type NpcTier } from '../data/replyPools'
import { pickContextualShortBystander, pickContextualShortReply } from '../data/shortMemes'

const covenants = ['精准','灵巧','迅捷','奥术','坚守','助力','聚合','远见','奇迹','投资人','独行']

// Only an exact pair of adjacent lines can advance the authored branch.
function nextBeat(story:Story,floor:Comment) {
  if(!story.short) return
  const player=floor.author!=='npc'
  const previous=floor.ancestry?.at(-1)
  const routes=story.secret?secretRoutes(story):[{tier:'classic',opener:story.replies.classic,lines:story.short.thread}]
  for(const {tier,opener,lines} of routes) {
    if(player && floor.tier===tier && floor.text===opener &&
      (!floor.parent || previous===story.intro)) return lines[0]
    const i=lines.indexOf(floor.text)
    if(i<0 || (i%2===1)!==player || previous!==(i?lines[i-1]:opener)) continue
    return lines[i+1]
  }
}

// Shared phrases must come from this floor. A feed preference alone is too broad.
function echoes(parent:string,line:string) {
  const words=line.match(/[a-z0-9]{3,}|[\u3400-\u9fff]{3,}/gi)??[]
  return words.some(word=>{
    if(/^[a-z0-9]/i.test(word)) return parent.toLowerCase().includes(word.toLowerCase())
    for(let i=0;i<=word.length-3;i++) {
      const part=word.slice(i,i+3)
      if(parent.includes(part) && !['没有吧','这么说','有一说','不是我','评论区','我觉得','差不多','不是说','是不是','的时候','有没有','不会吧'].includes(part)) return true
    }
    return false
  })
}
const floorReplies: Record<Tier,string[]> = {
  mild:['这句我先蹲个后续，看看楼里当事方怎么回应。','有一说一，这话放这儿确实挺容易把两边都点着的。','先别急着定性，把前因后果捋清了再喷也不迟。'],
  classic:['等一下，顺着你这句话往下捋，这楼的画风好像已经彻底歪了。','我先在这层插个眼，坐等五分钟后评论区自己打起来。','典，每次吵到这步就会有人开始装外宾转移话题。'],
  aggressive:['就这逻辑还好意思发出来？中间的关键依据被你吃了？','少在这兜圈子，有本事把你刚才那句话的证据甩出来！','真是也够啊，自己站不住脚就开始拿套话糊弄人？'],
  sarcastic:['太对了哥，顺从你🙏 建议把这层直接裱起来当社区圣经。','好高昂啊，不知道的还以为你刚拿到官方颁发的免责金牌。','我将退学来研究你这句话，这含金量已经溢出屏幕了。'],
  red_focus:['别往后缩！把你刚才那句双标的话原原本本再说一遍！'],
  red_aoe:['全楼都消停两秒！还有几个人记得这帖最开始在吵什么玩意儿？'],
}
const questionReplies: Record<Tier,string[]> = {
  mild:['这也是我想问的，蹲一个在场或者知情的老哥给个准话。','先留个名，看看下面有没有懂哥能把这事说透。','其实我也挺好奇，两边说法对不上到底谁在编？'],
  classic:['终于有人问到点子上了，我蹲了半天愣是没见护卫队敢正面回这句。','这题先挂在这儿，看看楼里哪位懂哥第一个跳出来支支吾吾。','我说怎么半天没人接这茬呢，原来一问到关键处全哑火了。'],
  aggressive:['你是真想听人答，还是早就在心里给人判完刑了？','问得倒挺溜，怎么轮到你自己拿证据就支支吾吾了？','少在这明知故问装无辜，你自己心里没点逼数吗？'],
  sarcastic:['好问题，刚才那几位嗓门最大的懂哥怎么突然集体离线了？','语气对了！一问到核心问题，评论区立刻安静得像图书馆。','没有吧，你太精准了，这问题再问下去楼里有人要急眼了。'],
  red_focus:['别问来问去了！你先把你自己那套站不住脚的答案交出来！'],
  red_aoe:['满朝文武为何支支吾吾？这么多人刷屏，怎么一问关键问题全哑巴了？！'],
}

export class ContentDeck {
  private readonly catalog:Story[]
  readonly history: string[]
  readonly interests: readonly string[]
  private combinations:string[]
  private recent = new Map<string,string[]>()
  private recentDialogue:string[]=[]
  private rememberLine(text:string) {
    this.recentDialogue=[...this.recentDialogue.filter(line=>line!==text),text].slice(-36)
  }
  private sentDiversions:string[]=[]
  private shown=new WeakMap<Comment,Map<Tier,string[]>>()
  private storyShown=new Map<string,Map<Tier,string[]>>()
  constructor(private draw: () => number, history: readonly string[] = [], interests: readonly string[] = [],legacy=false) {
    this.catalog=legacy?stories.filter(s=>!s.short):stories
    const known=new Set(this.catalog.map(s=>s.id))
    this.history = [...new Set(history.filter(id=>known.has(id)))].slice(-known.size)
    this.combinations=history.filter(id=>id.includes(':')).slice(-64)
    this.interests = [...new Set(interests)]
  }
  get savedHistory() {return [...this.history,...this.combinations]}
  hasInterest(topic:Topic) {
    return this.interests.length > 0 && this.catalog.some(s => s.category === topic && s.tags?.some(t => this.interests.includes(t)))
  }
  story(topic:Topic): Story {
    const pool=this.catalog.filter(s=>s.category===topic)
    const age=new Map(this.history.map((id,i)=>[id,i]))
    const fresh=pool.filter(s=>!age.has(s.id))
    const oldest=(items:Story[])=>[...items].sort((a,b)=>age.get(a.id)!-age.get(b.id)!)
    const baseEligible=fresh.length ? fresh : oldest(pool).slice(0,Math.max(1,Math.floor(pool.length/2)))
    const preferredPool=this.interests.length
      ? pool.filter(s=>s.tags?.some(t=>this.interests.includes(t)))
      : []
    const freshPreferred=preferredPool.filter(s=>!age.has(s.id))
    const recent=new Set(this.history.slice(-5))
    const preferredEligible=freshPreferred.length
      ? freshPreferred
      : oldest(preferredPool.filter(s=>!recent.has(s.id))).slice(0,Math.max(1,Math.ceil(preferredPool.length/2)))
    const preferenceWeight=freshPreferred.length || !fresh.length ? .9 : preferredPool.length<8 ? .25 : .65
    const eligible = preferredEligible.length && this.draw() < preferenceWeight ? preferredEligible : baseEligible
    const recentGroups=new Set(this.history.slice(-4).filter(id=>id.startsWith('short_')).map(id=>id.slice(0,id.lastIndexOf('_'))))
    const varied=eligible.filter(s=>!s.short || !recentGroups.has(s.id.slice(0,s.id.lastIndexOf('_'))))
    const drawPool=varied.length?varied:eligible
    const choice=drawPool[Math.floor(this.draw()*drawPool.length)]
    const idx=this.history.indexOf(choice.id)
    if(idx>=0) this.history.splice(idx,1)
    this.history.push(choice.id)
    const templates=pack.tweets.filter(t=>t.sceneId===choice.id)
    const options=templates.flatMap(t=>variants(t,pack.entities))
    if(!options.length) return choice
    const unseen=options.filter(o=>!this.combinations.includes(o.key))
    const optionsByAge=unseen.length?unseen:[...options].sort((a,b)=>this.combinations.indexOf(a.key)-this.combinations.indexOf(b.key)).slice(0,1)
    const variant=optionsByAge[Math.floor(this.draw()*optionsByAge.length)]
    this.combinations=[...this.combinations.filter(k=>k!==variant.key),variant.key].slice(-64)
    return {...choice,title:variant.title,slots:variant.slots}
  }
  pick(group:string, pool:readonly string[]) {
    const seen=this.recent.get(group) ?? []
    const available=pool.filter(text=>!seen.includes(text))
    const list=available.length ? available : pool
    const text=list[Math.floor(this.draw()*list.length)]
    this.recent.set(group,[...seen.filter(x=>x!==text),text].slice(-Math.max(1,pool.length-1)))
    return text
  }
  diversion(story:Story,target:Comment,tiers:Tier[]) {
    const pool:{tier:Tier;text:string}[]=[]
    if(story.bait && tiers.includes(story.bait.tier)) pool.push(story.bait)
    if(tiers.includes('classic')) {
      if(!/67/.test(story.title)) pool.push({tier:'classic',text:'67676767'})
      if(!/康神|开播/.test(story.title)) pool.push({tier:'classic',text:'康神开播了？真的假的？'})
      if(story.category!=='game') pool.push({tier:'classic',text:'What about 原神？'})
      if(story.category!=='food') pool.push({tier:'classic',text:'感觉不如冰中式，起码能续杯'})
      if(story.category!=='tech') pool.push({tier:'classic',text:'感觉不如两根内存条保值'})
      if(story.category!=='streamer') pool.push({tier:'classic',text:'勇哥，楼租好了，下一步呢？'})
    }
    const history=this.shown.get(target)
    const fresh=pool.filter(o=>!history?.get(o.tier)?.includes(o.text))
    const varied=fresh.filter(o=>!this.sentDiversions.includes(o.text))
    const available=varied.length?varied:fresh.length?fresh:pool
    const option=available[Math.floor(this.draw()*available.length)]
    return option && {tier:option.tier,text:option.text}
  }
  choices(story:Story,target:Comment,tiers:Tier[],ordinary=true,refocus=false) {
    const top=target.id===0
    const authored=ordinary && !target.diverted && !target.parent && (target.text===story.first ? story.toWitness : target.text===story.troll ? story.toTroll : null)
    const opener=ordinary && (top || (!target.parent && target.text===story.intro))
    const exchange=ordinary && story.exchange && target.text===story.exchange.answer &&
      target.ancestry?.at(-1)===(story.exchange.parent==='witness'?story.toWitness:story.toTroll).classic && story.exchange
    const history=this.shown.get(target)
    const threadHistory=this.storyShown.get(story.id)
    const trail=target.ancestry??[]
    const parent=target.text
    return tiers.map(tier=>{
      const seen=history?.get(tier)??[]
      const threadSeen=threadHistory?.get(tier)??[]
      const direct=authored && (tier==='classic'||tier==='aggressive') ? authored[tier] : opener ? story.replies[tier] : undefined
      const next=tier==='classic' ? (exchange ? exchange.callback : nextBeat(story,target)??detourNext(parent,trail)) : undefined
      const exact=next ?? (exchange && tier==='mild'?'行，这句我听进去了。':direct)
      const strict=story.exclusiveDeck || top ? null : hardReply(story,parent,tier,trail)
      const choose=(lines:string[])=> {
        const eligible=lines.filter(s=>s!==parent && !trail.includes(s))
        const pool=eligible.length ? eligible : lines.filter(s=>s!==parent)
        const fresh=pool.filter(s=>!threadSeen.includes(s) && !seen.includes(s))
        const local=pool.filter(s=>!seen.includes(s))
        const oldest=pool.slice().sort((a,b)=>seen.indexOf(a)-seen.indexOf(b))
        const varied=fresh.filter(s=>!this.recentDialogue.includes(s))
        const list=varied.length?varied:fresh.length?fresh:local.length?local:oldest.length?oldest.slice(0,1):lines
        return {tier,text:list[Math.floor(this.draw()*list.length)]}
      }
      if(strict && !direct && !next) return choose(strict)
      if(exact && !seen.includes(exact) && (!threadSeen.includes(exact) || !!next || (story.secret && opener))) return {tier,text:exact}
      if(top && refocus) {
        const context=[story.title,story.intro,story.first,story.aside].join(' ')
        const lines=(story.tags??[]).flatMap(tag=>tagReplies[tag]?.[tier]??[])
          .filter(s=>echoes(context,s) && !startsDiversion(story,s))
        const options=[story.replies[tier],...lines,...(story.replyDeck?.[tier]??[])]
        if(options.length>1 || !seen.includes(story.replies[tier])) return choose(options)
      }
      if(strict) return choose(strict)
      const deck=ordinary?[...(story.replyDeck?.[tier]??[])]:[]
      if(story.exclusiveDeck) return choose(deck.length?deck:this.responsesTo(parent,'mild',tier,true))
      if(!top && opener && story.bait?.tier===tier && !seen.includes(story.bait.text)) return {tier,text:story.bait.text}
      if(!opener && !authored && !exchange && !story.secret && target.parent) {
        const specific=subjectLines(parent,tier,trail)
        if(specific.length && specific.some(line=>!threadSeen.includes(line))) return choose(specific)
        const lines=[...deck,...(story.tags??[]).flatMap(tag=>tagReplies[tag]?.[tier]??[])]
          .filter(s=>!trail.includes(s) && !threadSeen.includes(s) && s!==parent && echoes(parent,s) && !startsDiversion(story,s))
        if(lines.length) return choose(lines)
      }
      if(!opener && !authored && !exchange && !target.parent) {
        const tags=(story.tags??[]).flatMap(tag=>tagReplies[tag]?.[tier]??[])
        const sameTopic=pack.playerReplies.filter(r=>r.topic===story.category && r.tier===tier).map(r=>r.text)
        const directEcho=[...deck,...tags,...sameTopic,...voices[story.category][tier]].filter(line=>line!==parent && echoes(parent,line))
        if(directEcho.some(line=>!seen.includes(line))) return choose(directEcho)
      }
      return choose([...(exact?[exact]:[]),...counterLines(parent,tier,trail)])
    })
  }
  recordChoice(story:Story,target:Comment,tier:Tier,text:string) {
    if(!text.trim()) return
    this.rememberLine(text)
    if(!target.id && text!==story.replies[tier] && hardReply(story,text,tier)) {
      this.sentDiversions=[...this.sentDiversions.filter(s=>s!==text),text].slice(-3)
    }
    const history=this.shown.get(target)??new Map<Tier,string[]>()
    this.shown.set(target,history)
    const seen=history.get(tier)??[]
    history.set(tier,[...seen.filter(line=>line!==text),text].slice(-30))
    const threadHistory=this.storyShown.get(story.id)??new Map<Tier,string[]>()
    this.storyShown.set(story.id,threadHistory)
    const threadSeen=threadHistory.get(tier)??[]
    threadHistory.set(tier,[...threadSeen.filter(line=>line!==text),text].slice(-40))
  }
  private responsesTo(parent:string,grade:NpcTier,tier:Tier,authored:boolean):string[] {
    if(/[？?]/.test(parent) && (authored || grade==='mild')) return [...questionReplies[tier]]
    if(authored || /路过|围观一下|蹲个/.test(parent)) return [...floorReplies[tier]]
    return [...(stanceReplies[grade][tier]??floorReplies[tier])]
  }
  private reactions(story:Story,purpose:'bystander'|'break_defense') {
    return pack.reactions.filter(r=>r.topic===story.category && r.purpose===purpose &&
      r.allowedSlots.every(slot=>story.slots?.[slot])).map(r=>r.text.replace(/\[(\w+)\]/g,(_,slot)=>story.slots![slot]!))
  }
  pickNpcTier(heat: number, chaos: number): NpcTier {
    const spicy = Math.min(1, (heat + chaos * 0.8) / 140)
    const r = this.draw()
    const aggressiveCut = 0.06 + spicy * 0.22
    const sarcasticCut = aggressiveCut + 0.14 + spicy * 0.18
    const classicCut = sarcasticCut + 0.34
    if (r < aggressiveCut) return 'aggressive'
    if (r < sarcasticCut) return 'sarcastic'
    if (r < classicCut) return 'classic'
    return 'mild'
  }
  bystander(story:Story, tier: NpcTier = 'mild', heat = story.heat, chaos = 0) {
    if(story.roomLines) return this.pick(story.id+'/crowd',story.roomLines.crowd)
    if(story.short) return this.pick(story.id+'/crowd',[story.aside,...(hardReply(story,story.title,tier)??counterLines(story.title,tier))])
    const shortMeme = pickContextualShortBystander(story, tier, heat, chaos, this.draw)
    if (shortMeme) return shortMeme
    const pool = [
      ...gradedBystanders[story.category][tier],
      ...(tier === 'mild' ? [story.aside, ...pack.mainComments.filter(r=>r.topic===story.category).map(r=>r.text)] : []),
      ...(tier === 'classic' ? [...voices[story.category].crowd, ...this.reactions(story,'bystander')] : []),
    ]
    return this.pick(story.id+'/crowd/'+tier, pool)
  }
  // These lines were written for this post or one of its actual opening
  // speakers. Never attach a rebuttal to a different speaker for variety.
  topicFloor(story:Story,comments:Comment[],speaker:Comment['actor'],queued:string[]=[]) {
    const seen=new Set([...comments.map(c=>c.text.replace(/^@你\s*/,'')),...queued])
    const choices:{text:string;parent:number;tier:NpcTier}[]=[]
    const add=(text:string,tier:NpcTier,parent=0)=>{
      if(!seen.has(text) && !startsDiversion(story,text)) choices.push({text,tier,parent})
    }
    add(story.aside,'mild')
    if(story.secret) for(const line of story.secret.crowd) add(line,'mild')
    for(const c of comments) {
      if(c.parent || c.actor===speaker || !c.actor || c.diverted || c.actor?.blocked || c.actor?.banned || c.status==='violated') continue
      const pair=c.text===story.first?story.toWitness:c.text===story.troll?story.toTroll:null
      if(pair) {add(pair.classic,'classic',c.id);add(pair.aggressive,'aggressive',c.id)}
    }
    if(!choices.length && !story.secret) {
      const poster=comments[0]
      if(poster?.actor && poster.actor!==speaker && !poster.actor.banned && !poster.actor.blocked) {
        for(const tier of ['mild','classic','sarcastic','aggressive'] as const) {
          add(story.replies[tier],tier,poster.id)
        }
      }
    }
    if(!choices.length) return
    return choices[Math.floor(this.draw()*choices.length)]
  }
  topicChatter(story:Story,comments:Comment[],speaker:Comment['actor'],queued:string[]=[]) {
    if(story.secret) return
    const seen=new Set([...comments.slice(-16).map(c=>c.text.replace(/^@你\s*/,'')),...queued])
    const fresh=(s:string)=>!seen.has(s) && !startsDiversion(story,s)
    const context=[story.title,story.intro,story.first,story.troll,story.aside].join(' ')
    const candidates:{text:string;parent:number;tier:NpcTier}[]=[]
    for(const tier of ['mild','classic'] as const) {
      const tagged=story.tags?.flatMap(tag=>tagReplies[tag]?.[tier]??[])??[]
      for(const text of [...tagged,...gradedBystanders[story.category][tier]]) {
        if(fresh(text) && echoes(context,text)) candidates.push({text,parent:0,tier})
      }
    }
    if(candidates.length) return candidates[Math.floor(this.draw()*candidates.length)]
    // After the authored lines run out, answer a visible on-topic speaker.
    const parents=comments.filter(c=>c.actor && c.actor!==speaker && !c.actor.banned && !c.actor.blocked &&
      !c.diverted && c.status!=='violated' && (c.depth??0)<2)
    const offset=Math.floor(this.draw()*parents.length)
    for(let i=0;i<parents.length;i++) {
      const c=parents[(i+offset)%parents.length]
      for(const tier of ['mild','classic','sarcastic'] as const) {
        const choices=counterLines(c.text,tier,c.ancestry).filter(fresh)
        if(choices.length) return {text:this.pick(story.id+'/topic',choices),parent:c.id,tier}
      }
    }
  }
  continueThread(story:Story,own:Comment,heat:number,chaos:number,room?:readonly Comment[],queued:string[]=[]) {
    const beat=nextBeat(story,own)
    if(beat) return {tier:'classic' as const,text:beat}
    if(room && own.diverted && !detourNext(own.text,own.ancestry??[])) {
      const used=new Set([...queued,...room.slice(-12).map(c=>c.text.replace(/^@你\s*/,''))])
      const start=detourStart(own.text,this.draw)
      if(start && !used.has(start.text)) return start
      if(start) {
        const other=detourStart(own.text,()=>start.tier==='classic'?.99:0)
        if(other && !used.has(other.text)) return other
      }
      const pool=(['mild','aggressive','sarcastic'] as const).flatMap(tier=>
        (hardReply(story,own.text,tier,own.ancestry)??[]).filter(text=>!used.has(text) && !isChant(text))
          .map(text=>({tier,text})))
      if(pool.length) {
        return pool[Math.floor(this.draw()*pool.length)]
      }
    }
    if(room && !own.parent && !own.diverted) {
      const fresh=[story.aside,story.first,story.troll,story.replies.mild,story.replies.classic].filter(line=>line!==own.text &&
        !queued.includes(line) && !room.slice(-12).some(c=>c.text.replace(/^@你\s*/,'')===line) && !startsDiversion(story,line))
      if(fresh.length) return {tier:'mild' as const,text:this.pick(story.id+'/refocus',fresh)}
    }
    const grade:NpcTier=own.tier==='red_focus'||own.tier==='red_aoe'?'aggressive':own.tier
    const tier=this.pickNpcTier(heat,chaos)
    return this.npcReply(story,own.text,tier,grade,heat,chaos,own.ancestry,true)
  }
  npcReply(story:Story, parentText:string, tier: NpcTier = 'classic', parentTier:NpcTier='mild', heat = story.heat, chaos = 0,trail:readonly string[]=[],direct=false) {
    const pick=(lines:string[])=>{
      const fresh=lines.filter(s=>!trail.includes(s) && s!==parentText)
      const varied=fresh.filter(s=>!this.recentDialogue.includes(s))
      const line=this.pick(story.id+'/npc_reply/'+tier,varied.length?varied:fresh.length?fresh:lines)
      this.rememberLine(line)
      return line
    }
    const continuation=detourNext(parentText,trail)
    if(continuation) return {tier:'classic' as const,text:continuation}
    if(!trail.some(isChant) || !isChant(parentText)) {
      const start=detourStart(parentText,this.draw)
      if(start && !trail.includes(start.text)) return start
    }
    const strict=hardReply(story,parentText,tier,trail)
    if(strict) return {tier,text:pick(strict)}
    if(!direct && !trail.length && (tier==='classic'||tier==='aggressive')) {
      const authored=parentText===story.first?story.toWitness:parentText===story.troll?story.toTroll:null
      if(authored && !trail.includes(authored[tier])) return {tier,text:authored[tier]}
    }
    if (parentText.includes('好像串了')) {
      return {
        tier: 'sarcastic' as NpcTier,
        text: this.pick(story.id+'/meme_chuan', [
          '没有吧，你太敏感了。',
          '没有吧，你太性感了。',
          ...covenants.map(c => `没有吧，你太${c}了。`),
          '没有吧，拟态物质了。'
        ])
      }
    }
    if (parentText.includes('没有吧，你太')) {
      return {
        tier: 'sarcastic' as NpcTier,
        text: this.pick(story.id+'/meme_chuan_next', [
          ...covenants.map(c => `没有吧，你太${c}了。`),
          '没有吧，拟态物质了。'
        ])
      }
    }
    if (parentText.includes('一点都不想看')) {
      return {
        tier: 'classic' as NpcTier,
        text: this.pick(story.id+'/meme_wish', ['那就是想看🍡', '嘴上说不想看，身体最诚实。'])
      }
    }
    if(direct && !/这期神了|这期拉完了|语气不对|支支吾吾/.test(parentText)) return {tier,text:pick(counterLines(parentText,tier,trail))}
    const shortChain = pickContextualShortReply(story, parentText, parentTier, heat, chaos, this.draw)
    if (shortChain && !trail.includes(shortChain.text)) return shortChain
    if(!story.exclusiveDeck) return {tier,text:pick(counterLines(parentText,tier,trail))}
    const authored=[story.intro,story.first,story.troll,story.exchange?.answer].includes(parentText)
    const pool = [...this.responsesTo(parentText,parentTier,tier,authored),
      ...gradedNpcReplies[tier].filter(line=>echoes(parentText,line))]
    return { tier, text: this.pick(story.id+'/npc_reply/'+tier, pool) }
  }
  interjection(story:Story,parent:Comment,comments:Comment[],queued:string[]) {
    if(story.secret && !parent.diverted) return this.pick(story.id+'/mention',story.secret.mentions)
    const recent=new Set([...queued,...comments.slice(-12).map(c=>c.text.replace(/^@你\s*/,'')),
      ...comments.filter(c=>c.parent===parent.id).map(c=>c.text.replace(/^@你\s*/,''))])
    const options=(tier:NpcTier)=>hardReply(story,parent.text,tier,parent.ancestry)??counterLines(parent.text,tier,parent.ancestry)
    const pool=[...options('aggressive'),...options('sarcastic')].filter(s=>s!==parent.text && !parent.ancestry?.includes(s))
    const fresh=pool.filter(s=>!recent.has(s))
    return this.pick(story.id+'/interjection',fresh.length?fresh:pool.length?pool:options('aggressive'))
  }
  mention(story:Story,defaults:string[]) {
    if(story.roomLines) return this.pick(story.id+'/mention',story.roomLines.mentions)
    if(this.draw()<.15) {
      const candidates=pack.crossTopicBait.filter(b=>b.topic===story.category).flatMap(b=>
        pack.entities.filter(e=>b.allowedCrossCategories.includes(e.topic) && e.topic!==story.category)
          .map(e=>b.text.replaceAll('[cross_entity]',e.name)))
      if(candidates.length || story.bait) return this.pick(story.id+'/mention/bait',[...candidates,...(story.bait?[story.bait.text]:[])])
    }
    return this.pick(story.id+'/mention',[...defaults,...pack.trollMentions.filter(m=>m.topic===story.category).map(m=>m.text)])
  }
  bursts(story:Story,count:number,tier:Tier='aggressive',parent?:Comment,queued?:string) {
    if(story.secret && !parent?.diverted) return Array.from({length:count},()=>this.pick(story.id+'/burst',story.secret!.bursts))
    if(story.roomLines) return Array.from({length:count},()=>this.pick(story.id+'/burst',story.roomLines!.bursts))
    if(parent) {
      const lines=['aggressive','sarcastic','classic'].flatMap(t=>{
        const grade=t as NpcTier
        return hardReply(story,parent.text,grade,parent.ancestry)??counterLines(parent.text,grade,parent.ancestry)
      })
      const pool=[...new Set(lines)].filter(s=>s!==queued && s!==parent.text && !parent.ancestry?.includes(s))
      if(pool.length) return Array.from({length:Math.min(count,pool.length)},()=>{
        const text=this.pick(story.id+'/burst/parent',pool)
        pool.splice(pool.indexOf(text),1)
        return text
      })
    }
    const raw=[...voices[story.category].bursts,...this.reactions(story,'break_defense')]
    const gentle=tier==='mild'||tier==='classic'||tier==='sarcastic'
    const filtered=gentle?raw.filter(line=>!/祖安粗口|经典国骂|互联网粗口|气急败坏地骂|滚去|有病吧|有大病|你瞎|你全家|小学毕业|看吐了/.test(line)):raw
    const lines=filtered.length>=3?filtered:raw
    return Array.from({length:count},()=>this.pick(story.category+'/bursts/'+(gentle?'mid':'hard'),lines))
  }
}
