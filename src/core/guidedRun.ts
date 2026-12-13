import { Game } from './gameStore'
import { Post } from './posts'
import { courses } from './training'
import { tutorialScene, onionLesson, frameLesson } from '../data/tutorialScene'
import { pingChance, type Difficulty } from './difficulty'
import type { Tier } from './calculator'

type Action='enter'|'reply'|'send'|'skills'|'learn'|'report'|'back'|'ack'|'close'|'mood'|'panel'
type Value<T>=T|((r:GuidedRun)=>T)
interface Step {
  id:string; ch:number; mode:'click'|'info'|'recap'; title:string; body:Value<string>; label?:string
  target?:Value<string>; action?:Action; detail?:Value<number|string>; skill?:number
  check?:{options:[string,string];correct:number;hint:string}
  draw?:number; done?:(r:GuidedRun)=>boolean; advanceMs?:number
}

class PracticeGame extends Game {
  protected override get naturalPatrol() {return false}
  protected override pingRoll() {return 0}
  protected override get moodFloor() {return 30}
}

const heart='[data-tour=heart]'
const fire='[data-tour=fire]'
const floor=(n:number)=>'[data-floor="'+n+'"]'
const choice=(tier:Tier)=>'.drawer [data-tier='+tier+']'
const close=(ch:number,id:string,body:string):Step=>({
  ch,id,mode:'click',title:'看完就关掉吧',body,target:'.drawer .icon',action:'close',done:r=>!r.ui.panel
})
function info(ch:number,id:string,title:string,body:Value<string>,target?:Value<string>):Step {
  return {ch,id,title,body,target,mode:'info'}
}
function reply(ch:number,id:string,title:string,body:string,n:Value<number>):Step {
  return {ch,id,title,body,mode:'click',action:'reply',detail:n,
    target:r=>n===0?'.compose':floor(typeof n==='function'?n(r):n)+' .reply-link',
    done:r=>r.ui.panel==='reply'}
}
function send(ch:number,id:string,title:string,body:string,tier:Tier,draw=.99):Step {
  return {ch,id,title,body,mode:'click',action:'send',detail:tier,draw,target:choice(tier),
    done:r=>r.game.sentCount>r.beforeSent}
}

// Reading never advances the clock. Only explicit waits and real sends cost game time.
export class GuidedRun {
  readonly game:PracticeGame
  readonly room:Post
  readonly steps:Step[]
  get course() {return courses[this.game.difficulty]}
  draw=.99
  index=0
  beforeSent=0
  notice=''
  ui={panel:'',target:0}
  constructor(difficulty:Difficulty='easy') {
    this.game=new PracticeGame(72,()=>this.draw,'current',[],[],false,[],difficulty)
    this.room=new Post(-1,{easy:tutorialScene,normal:onionLesson,hard:frameLesson}[difficulty])
    this.steps={easy:basic,normal:advanced,hard:master}[difficulty]()
    this.game.posts.push(this.room)
    this.game.feed[1]=this.room.id
  }
  get mention() {return this.room.comments.find(c=>c.mentioned)}
  get openingAnswer() {return this.room.comments.find(c=>c.directReply)}
  get showComposer() {return this.step.id==='compose' || this.ui.target===0 && this.ui.panel==='reply'}
  get step() {return this.steps[this.index]}
  get last() {return this.index===this.steps.length-1}
  get text() {const b=this.step.body;return typeof b==='function'?b(this):b}
  get target() {const t=this.step.target;return typeof t==='function'?t(this):t}
  get detail() {const d=this.step.detail;return typeof d==='function'?d(this):d}
  private advance() {
    if(this.last) return
    this.index++
    this.notice=''
    this.draw=this.step.draw??.99
    this.beforeSent=this.game.sentCount
  }
  observe() {
    if(this.step.mode==='click' && this.step.done?.(this)) this.advance()
  }
  answer(index:number) {
    const check=this.step.check
    if(!check) return
    if(index!==check.correct) {this.notice=check.hint;return}
    this.advance()
  }
  next() {
    if(this.step.mode!=='info' || this.step.check) return
    if(this.step.id==='history') {
      // Continue the player's opening attack with two more turns on the same clock.
      for(const target of this.room.comments.slice(1,3)) {
        const line=this.game.choices(target).find(o=>o.tier==='aggressive')!
        this.game.reply(target,line.tier,line.text)
      }
    }
    if(this.step.advanceMs) {
      if(this.game.paused) return
      if(this.step.id==='wait-ping') {
        // Ambient replies can postpone a mention. Stop at the actual floor, not a guessed timestamp.
        for(let ms=0;ms<this.step.advanceMs && !this.game.paused && !this.mention;ms+=100) this.game.clock.advance(100)
      } else this.game.clock.advance(this.step.advanceMs)
    }
    this.advance()
  }
  can(action:Action,detail?:number|string) {
    if(this.step.action===action && (this.detail===undefined || this.detail===detail)) return true
    this.notice=this.step.check?'选一个你觉得对的答案。':this.step.mode==='click'?'试试点亮起来的地方。':'读完这句，再点继续。'
    return false
  }
}

function enter(id:string,title:string,body:string,revisit=false):Step {
  return {ch:revisit?1:0,id,mode:'click',title,body,action:'enter',detail:r=>r.room.id,draw:.25,
    target:revisit?'[data-tour=recent-room]':'[data-tour=room-post] h2 button',done:r=>r.game.current===r.room}
}
function leave(ch:number,id:string,body:string):Step {
  return {ch,id,title:'回主页看看',body,mode:'click',action:'back',target:'[data-tour=back]',done:r=>!r.game.current}
}
function tree(ch:number,skill?:number):Step {
  return {ch,id:'skills',mode:'click',action:'skills',skill,title:'打开技能树',body:'来看看刚才赚的乐子币能买点什么好东西。',target:'[data-tour=nav-skills]',done:r=>r.ui.panel==='skills'}
}
function question(ch:number,body:string,options:[string,string],correct:number,hint:string):Step {
  return {...info(ch,'check','换你来判断',body),check:{options,correct,hint}}
}
function recap(ch:number,title:string,body:string):Step {
  return {ch,id:'recap',title,body,mode:'recap',label:'完成练习'}
}
const goal='[data-tour=goal]'
const watch='[data-tour=watch]'

function basic():Step[] {
  return [
    info(0,'welcome','Hi！欢迎来到「带节奏大师」','今天咱俩当一回职业串子，我带你去评论区摸摸门道。'),
    info(0,'heart','看见这颗红心了吗？','上网会慢慢消耗心情，掉到 0 就得退网了。',heart),
    info(0,'fire','旁边的火苗是狂欢值','发言越冲，狂欢值通常涨得越快，涨到 100 就会被封号。',fire),
    info(0,'shield','盾牌里是警告标记','被管理员记上 3 次警告标记，账号也会被封。','[data-tour=shield]'),
    enter('pick','这楼吵起来了','队友拿了主播想要的牌，咱们进去听听两边怎么说。'),
    reply(1,'compose','先问一句','点底下的评论框，问问有没有人看过完整录屏。',0),
    info(1,'points','这句话值多少分？','话术旁边的分数，就是发出去能赚的积分。',choice('mild')),
    send(1,'ask','温和试探','这句分不多，胜在不容易违规，咱们就用它开个头。','mild'),
    info(1,'score','积分决定称号和排名',r=>'闪电旁是预计总分（发言 '+r.game.score+' + 存活 '+r.game.survivalBonus+'）。普通发言后 15 秒内，每秒加 3 分。','[data-tour=score]'),
    info(1,'coins','乐子币是这局的零花钱',r=>'发言得几分就拿几枚乐子币，现在有 '+r.game.coins+' 枚。花币学技能不会扣积分。','[data-tour=coins]'),
    info(1,'watch','什么叫守楼？','在普通帖发完话别急着走，留下来跟大家聊一会儿，守楼成功离帖能回 5 点心情。',watch),
    info(1,'conditions','先看这行进度','从这帖第一句话算起待满 18 秒，回两个不同的人，再用过一次温和试探就行。',watch),
    info(1,'opening','为什么还是 0 人？','刚才是自己在楼底发评论，算用过温和试探，但还没回复任何人。',watch),
    {...info(2,'wait-answer','给他几秒打字','有人回你，就有机会把刚才消耗的心情补回来。'),advanceMs:5000,label:'看看谁回了'},
    reply(2,'answer','有人接话了','看，他在回你刚才那句，点他的「回复」。',r=>r.openingAnswer!.id),
    send(2,'respond','经典反串','看到绿色的「聊起来了」了吗？发这句就能恢复 4 点心情。','classic'),
    info(2,'healed','心情 +4','在普通帖用温和试探或经典反串接住路人的回复，每帖能拿一次。',heart),
    {ch:2,id:'detail',mode:'click',action:'mood',title:'记不住也没关系',body:'点一下红心，刚才怎么回血、冷却多久，里面都写着。',target:heart,done:r=>r.ui.panel==='mood'},
    info(2,'cooldown','这里能查到原因','比如「聊起来了」有 24 秒冷却，换个帖子也得等它转完。','.mood-event:has(.gain)'),
    close(2,'detail-close','对了，点开红心和选回复的时候，游戏都会自动暂停。'),
    info(3,'one','已经回过一个人了','再回同一个人，人数不会变。这次咱们换楼主聊。',watch),
    reply(3,'poster','第二个人，找楼主','点楼主的回复，试试能不能让他破防。',1),
    send(3,'press','暴躁引战','这句分高，也容易违规，绿色那行是让路人破防的概率。','aggressive',.01),
    info(3,'fracture','这回他真急了','路人破防能恢复 6 点心情，同一个人只算一次。',heart),
    info(3,'readout','为什么这句容易破防？','帖子攻击性越高，路人越容易破防。','.room-readout'),
    info(3,'two','两个人都回过了',r=>'你看，人数和温和试探都够了，还差 '+Math.ceil(r.game.exitPlan(r.room).remaining/1000)+' 秒。中途离开再回来，守楼要重新算。',watch),
    {...info(3,'wait-ping','还有人在盯着咱们','职业串子会挑你发过的话来 @ 你，只看不发就不会被点名。'),advanceMs:22000,label:'看看楼里'},
    info(3,'ping','被 @ 会扣心情',r=>'刚才咱们用了暴躁引战，职业串子有 '+Math.round(pingChance(r.game.difficulty,'aggressive',false,false)*100)+'% 的机会顺着 @ 你，被 @ 会掉心情。',r=>r.mention?floor(r.mention.id):heart),
    info(3,'stay','守楼条件齐了','两个人、一次温和试探、满 18 秒。留在这里不会一直加心情，得离帖才算。',watch),
    leave(3,'leave','点返回，看看守楼奖励什么时候到账。'),
    info(3,'restored','守楼恢复了 5 点心情','同一个普通帖只能拿一次。下次想守楼，就换一帖。',heart),
    info(3,'cool','想降狂欢值呢？','回主页歇一会儿，每 3 秒能降 3 点狂欢值。',fire),
    tree(4),
    info(4,'balance','看右上角的余额','技能用乐子币买。这局结束，币和学过的技能都会重置。','.tree-balance'),
    close(4,'tree-close','关掉技能树，看看你还记不记得怎么守楼。'),
    question(4,'已经待满 18 秒，也用过温和试探，但两句都回了楼主。还差什么？',['再等 18 秒','换个人回复'],1,'时间够了，但守楼看的是回过几个不同的人，不是发了几句。'),
    recap(4,'基础课完成','基础课通关！想回心情就多接话、多守楼，忘了条件随时点红心看。'),
  ]
}

function advanced():Step[] {
  return [
    info(0,'welcome','进阶课：一块钱的打包费','这回咱们试试发完话就溜，看看账号上会多出什么。'),
    enter('pick','这盒葱该不该收钱？','外卖备注不要葱，结果单装了一整盒还收一块钱。进去瞧瞧。'),
    reply(0,'first','先问问楼主','点楼主的回复，咱们先上去搭句话。',1),
    send(0,'touch','先用温和试探','先挑最稳的温和试探，发完咱们直接撤。','mild'),
    leave(0,'early','点返回直接撤帖，看看主页会不会多出「账号关注」。'),
    info(0,'attention','账号关注 +1','这不是警告标记。刚发完话才几秒就溜，管理员会多盯着你点。','[data-tour=attention]'),
    info(0,'exit','怎么走才不加关注？','发完话待满 18 秒再走就没事；想提前溜，得先完成讨论，或等评论过审。','[data-tour=attention]'),
    info(0,'attention-risk','别每次都这么走','老这么干会出事：关注到 2 就掉心情，到 3 还会直接把帖交管理员复核。','[data-tour=attention]'),
    enter('return','回刚才的帖子','从「继续对线」回到刚才那帖，这回咱们把事儿聊完再走。',true),
    info(1,'goal','讨论目标和守楼是两回事','守楼看时间，讨论目标则是按顺序接话。这帖的三步叫「给争论收尾」，每步得换人。',goal),
    reply(1,'witness','先接问价这位','先点这位问价的路人，他说那一块钱可能是面碗钱。',2),
    send(1,'answer','第一步：经典反串','热度够 45 且攻击性低于 65 时，首次用经典反串回人能多赚一半分。','classic'),
    info(1,'one','进度到了 1/3','进度 1/3 了！下一步需要「强攻」，暴躁引战就算。记得换个人回。',goal),
    reply(1,'pro','这位说不要盒就行','这哥们说不要盒就行，点他的「回复」接招。',3),
    send(1,'push','第二步：暴躁引战','第二步用暴躁引战。怼职业串子给分高，不过回头他也更容易 @ 你。','aggressive'),
    reply(1,'poster','换回楼主','最后一步得把节奏稳住，咱们换回楼主。',1),
    send(1,'finish','第三步：温和试探','用温和试探把话拉回订单明细，看看能结出啥。','mild'),
    info(1,'done','讨论完成，历练 +1','讨论搞定！历练 +1，心情也回了 4 点。账号关注清回 0 了，不用等 18 秒就能走。',goal),
    tree(2,1),
    info(2,'practice','历练是学进阶技能的资格','高阶技能得有「历练」才能学，比如「删评跑路」要 1 点。学完历练不会扣掉。','.tree-balance'),
    {...info(2,'hide','怕吃警告？看隐蔽','怕大号吃警告？看看「隐蔽」线。用小号违规照样扣分，但不会记到大号头上。','[data-skill="1"]'),skill:1},
    {...info(2,'duel','想跟职业串子过招？看对线','想硬刚职业串子？看看「对线」线。学了「阴阳怪气」，首次阴阳他能回 5 心情。','[data-skill="4"]'),skill:4},
    {...info(2,'branches','这次选控场','今天咱们挑「控场」线。刚才那位还在楼里，学个「反手举报」请管理员收拾他。','[data-skill="7"]'),skill:7},
    {ch:2,id:'learn',mode:'click',action:'learn',detail:7,skill:7,title:'买下「反手举报」',body:r=>'咱们现在有 '+r.game.coins+' 枚乐子币，花 250 枚买下它，注意看余额变化。',target:'.skill-command .learn',done:r=>r.game.learned.includes(7)},
    info(2,'wallet','只有乐子币少了',r=>'只花了 250 乐子币，发言赚的 '+r.game.score+' 分和历练都稳稳留着呢。','.tree-balance'),
    close(2,'tree-close','技能学好了，关掉面板回去找刚才那位职业串子。'),
    reply(3,'report-target','找到他了','点他的「回复」，这次先别急着挑话术。',3),
    {ch:3,id:'report',mode:'click',action:'report',title:'举报会叫来管理员',body:'点「反手举报」把管理员叫来。注意哦，你发过的词也可能会被顺便查。',target:'[data-tour=report]',done:r=>r.room.reportUsed},
    {...info(3,'wait','先别离帖','举报有 85% 概率直接封了他。蹲在帖里看着他被封，才能拿到心情奖励。','.scan-banner'),draw:.2,advanceMs:1500,label:'等管理员处理'},
    info(3,'result','这次举报成功了','他被封了，心情 +12！每帖只能举报一次，30 秒内再举报成功也不会重复回血。',heart),
    question(3,'学一个技能要 250，买下它会少什么？',['250 枚乐子币','250 点积分'],0,'买技能花的是乐子币，不会扣你的积分，历练也只是门槛。'),
    recap(3,'进阶课完成','进阶课通关！一般难度和大师课都解锁了，想继续练随时点「新手教程」进大师课。'),
  ]
}

function master():Step[] {
  return [
    info(0,'welcome','大师课：打团到底卡不卡？','今天接手一场吵到一半的局。咱们故意吃一次警告，再学怎么把场子圆回来。'),
    enter('pick','先看这份跑分','楼主吹新机平均 60 帧稳得很，评论区都在追问最后十秒。进去看看。'),
    reply(0,'opener','先回楼主','点楼主的回复，看看困难局的面板长啥样。',1),
    info(0,'hidden-break','这回只给你看话术','困难局发话前不给看收益、心情和违规率了，全凭你自己看楼里的火气拿捏。',choice('aggressive')),
    send(0,'try-break','这楼火气不小','这楼火药味已经很重了，直接上暴躁引战试试。发完留意下红心。','aggressive'),
    {...info(0,'history','楼主破防了，心情 +6','楼主直接破防，心情 +6！这算一次强攻。我再帮你补两句，凑够连发三次。'),label:'再回两句'},
    info(0,'patrol','热度和攻击性都很高',r=>'困难局前 '+r.game.firstPatrol/1000+' 秒管理员不会自然巡逻。之后按热度和火气，每秒约有 '+(r.game.patrolChance(r.room)*100).toFixed(1)+'% 概率巡进来。','.room-readout'),
    reply(1,'fourth','再回一次职业串子','点下面这位职业串子的「回复」，先别急着发出去。',3),
    info(1,'flood','18 秒里的第四次强攻','18 秒内连发第四次强攻，换人回也算刷屏！收益减半，还会提前招来管理员优先查你。',choice('aggressive')),
    info(1,'review','管理员来了，就会被警告吗？','管理员查到这句时，会先判违规没有；就算违规，也得看狂欢值高不高才决定给不给警告。',choice('aggressive')),
    send(1,'send-fourth','试一次就知道了','咱们故意发出去试试，看看管理员是不是第一个就查它。','aggressive'),
    {...info(2,'scan','看，管理员先查了这句','果然先查这句！违规会扣掉这句话一半积分（不扣乐子币），至于吃不吃警告，往下看。','.scan-banner'),advanceMs:500,draw:.01,label:'看看结果'},
    {ch:2,id:'warning',mode:'click',action:'ack',title:'第一枚警告标记',body:'狂欢值越高，违规后越容易吃警告，这次又涨了 5 点。点「知道了」，看第五句。',target:'.drawer.warning',done:r=>!r.game.warning},
    reply(2,'fifth','这次换回楼主','再点楼主的「回复」。想想刚才咱们已经连着强攻几次了？',1),
    info(2,'zero','第五次强攻已经是 0 分','第五次强攻直接 0 分，还会把存活加分打断！这时候换谁强攻都白搭。',choice('aggressive')),
    send(2,'mild','换个语气','该收一收火气了。这帖攻击性已经过 55，用温和试探回楼主，留意狂欢值变化。','mild'),
    info(3,'lower','狂欢值降了','狂欢值降下来了！这招叫「降调」，要攻击性 ≥ 55、狂欢值 ≥ 5 才能触发，冷却 18 秒。',fire),
    {...info(3,'wait-ping','先看看对方怎么回','困难局里，职业串子一有机会就会 @ 你。咱们等几秒看看楼里动静。'),advanceMs:22000,label:'看看现场'},
    info(3,'ping','他开始点名了','他果然 @ 你了，被点名会掉心情。记住，心情低于 30 就会红温，到时候基本只能硬刚。',r=>r.mention?floor(r.mention.id):heart),
    leave(3,'leave','点返回回主页喘口气。已经排上队待查的评论，退帖后管理员照样会查哦。'),
    {...info(3,'cool','回主页能降温',r=>'现在狂欢值 '+r.game.carnival+' 点。咱们在主页歇 3 秒降降温。',fire),advanceMs:3000,label:'等 3 秒'},
    info(3,'cooled','狂欢值少了 3 点','狂欢值降了 3 点！不过盾牌上的警告标记可消不掉，每局最多只能吃 2 次。','[data-tour=shield]'),
    question(3,'同一帖 18 秒内已经强攻三次，接下来怎么避开刷屏？',['换个人继续强攻','先用温和试探，等强攻冷却'],1,'刷屏次数按整个帖子算的，换个人强攻照样触发，得先收收火气等冷却。'),
    recap(3,'大师课完成','大师课通关！困难难度已解锁。以后发话前多瞄一眼火苗，别一上头就刷屏。'),
  ]
}
