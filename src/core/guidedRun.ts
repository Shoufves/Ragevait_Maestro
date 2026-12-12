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
  return {ch,id:'skills',mode:'click',action:'skills',skill,title:'打开技能树',body:'来看看刚才赚的乐子币能买什么。',target:'[data-tour=nav-skills]',done:r=>r.ui.panel==='skills'}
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
    info(0,'welcome','Hi！欢迎来到「带节奏大师」','咱俩今天当一回职业串子，我带你去评论区赚点分。'),
    info(0,'heart','看见这颗红心了吗？','上网会慢慢消耗心情，掉到 0 就得退网了。',heart),
    info(0,'fire','旁边的火苗是狂欢值','发言越冲，狂欢值通常涨得越快，涨到 100 就会被封号。',fire),
    info(0,'shield','盾牌里是警告标记','被管理员记上 3 次警告标记，账号也会被封。','[data-tour=shield]'),
    enter('pick','这楼吵起来了','队友拿了主播想要的牌，咱们进去听听两边怎么说。'),
    reply(1,'compose','先问一句','点底下的评论框，问问有没有人看过完整录屏。',0),
    info(1,'points','这句话值多少分？','话术旁边的分数，就是发出去能赚的积分。',choice('mild')),
    send(1,'ask','温和试探','这句分不多，胜在不容易违规，咱们就用它开个头。','mild'),
    info(1,'score','积分决定称号和排名',r=>'闪电旁的 '+r.game.finalScore+' 分，是发言的 '+r.game.score+' 分加上存活的 '+r.game.survivalBonus+' 分。普通发言后，接下来 15 秒每秒加 3 分。','[data-tour=score]'),
    info(1,'coins','乐子币是这局的零花钱',r=>'发言得几分就拿几枚币，存活加分不给币。所以现在有 '+r.game.coins+' 枚。花币学技能，不扣积分。','[data-tour=coins]'),
    info(1,'watch','什么叫守楼？','在普通帖发完话，先别走，留下来跟大家聊一会儿。守楼成功，离开时能恢复 5 点心情。',watch),
    info(1,'conditions','先看这行进度','从这次进帖的第一句算起，待满 18 秒。期间要回复两个不同的人，还得用过一次温和试探。',watch),
    info(1,'opening','为什么还是 0 人？','刚才是自己发评论，算用过温和试探，但没回任何人。',watch),
    {...info(2,'wait-answer','给他几秒打字','有人回你，就有机会把刚才消耗的心情补回来。'),advanceMs:5000,label:'看看谁回了'},
    reply(2,'answer','有人接话了','看，他在回你刚才那句，点他的「回复」。',r=>r.openingAnswer!.id),
    send(2,'respond','经典反串','看到绿色的「聊起来了」了吗？发这句就能恢复 4 点心情。','classic'),
    info(2,'healed','心情 +4','在普通帖用温和试探或经典反串接住路人的回复，每帖能拿一次。',heart),
    {ch:2,id:'detail',mode:'click',action:'mood',title:'记不住也没事',body:'点一下红心，刚才怎么恢复的，里面都有。',target:heart,done:r=>r.ui.panel==='mood'},
    info(2,'cooldown','这里能查到原因','再拿一次「聊起来了」要等 24 秒，换帖也得等。','.mood-event:has(.gain)'),
    close(2,'detail-close','查心情和选回复时，游戏都会暂停。'),
    info(3,'one','已经回过一个人了','再回同一个人，人数不会变。这次咱们换楼主聊。',watch),
    reply(3,'poster','第二个人，找楼主','点楼主的回复，试试能不能让他破防。',1),
    send(3,'press','暴躁引战','这句分高，也容易违规，绿色那行是让路人破防的概率。','aggressive',.01),
    info(3,'fracture','这回他真急了','路人破防能恢复 6 点心情，同一个人只算一次。',heart),
    info(3,'readout','为什么这句容易破防？','帖子攻击性越高，路人越容易破防。','.room-readout'),
    info(3,'two','两个人都回过了',r=>'你看，人数和温和试探都够了，还差 '+Math.ceil(r.game.exitPlan(r.room).remaining/1000)+' 秒。中途离开再回来，守楼要重新算。',watch),
    {...info(3,'wait-ping','还有人在盯着咱们','职业串子会挑你发过的话来 @ 你，只看不发就不会被点名。'),advanceMs:22000,label:'看看楼里'},
    info(3,'ping','被 @ 会扣心情',r=>'刚才咱们选了暴躁引战，职业串子逮到机会时，有 '+Math.round(pingChance(r.game.difficulty,'aggressive',false,false)*100)+'% 的概率点名。',r=>r.mention?floor(r.mention.id):heart),
    info(3,'stay','守楼条件齐了','两个人、一次温和试探、满 18 秒。留在这里不会一直加心情，得离帖才算。',watch),
    leave(3,'leave','点返回，看看守楼奖励什么时候到账。'),
    info(3,'restored','守楼恢复了 5 点心情','同一个普通帖只能拿一次。下次想守楼，就换一帖。',heart),
    info(3,'cool','想降狂欢值呢？','回主页歇一会儿，每 3 秒能降 3 点狂欢值。',fire),
    tree(4),
    info(4,'balance','看右上角的余额','技能用乐子币买。这局结束，币和学过的技能都会重置。','.tree-balance'),
    close(4,'tree-close','关掉技能树，看看你还记不记得怎么守楼。'),
    question(4,'已经待满 18 秒，也用过温和试探，但两句都回了楼主。还差什么？',['再等 18 秒','换个人回复'],1,'等的时间够了。守楼看的是不同的人数，不是说了几句。'),
    recap(4,'基础课完成','想恢复心情，先试试接话和守楼。忘了条件，随时点红心。'),
  ]
}

function advanced():Step[] {
  return [
    info(0,'welcome','进阶课：一块钱的打包费','这回咱们试试发完就走，再回来看看，账号上多了什么。'),
    enter('pick','这盒葱该不该收钱？','进帖看看，楼主跟回帖的人都在争什么。'),
    reply(0,'first','先问问楼主','点楼主的回复，咱们先问他一句。',1),
    send(0,'touch','先用温和试探','这句话风险很低，发完咱们马上走。','mild'),
    leave(0,'early','这次故意提前走，观察主页的「账号关注」。'),
    info(0,'attention','账号关注 +1','这不是警告标记。第一句话发出去才几秒就走，管理员会多留意你。','[data-tour=attention]'),
    info(0,'exit','怎么走才不加关注？','发言后待满 18 秒就行。想早点走，可以先完成讨论，或者等自己的发言在帖内过审。','[data-tour=attention]'),
    info(0,'attention-risk','别每次都这么走','关注升到 2 就会扣心情，升到 3 还会把帖子交给管理员复核。','[data-tour=attention]'),
    enter('return','回刚才的帖子','从「继续对线」进去，这回咱们试试把讨论聊完。',true),
    info(1,'goal','讨论目标和守楼是两回事','普通帖各有一个三步目标。这个叫「给争论收尾」，每一步都得换个人回。',goal),
    reply(1,'witness','先接问价这位','他觉得那一块是面碗的钱。咱们顺着这个说法回一句。',2),
    send(1,'answer','第一步：经典反串','热度至少 45、攻击性低于 65 时，第一次回某个人就选经典反串，能多赚一半积分。','classic'),
    info(1,'one','进度到了 1/3','暴躁引战也算「强攻」。下一步就用它。别连回这位，看看下面那位职业串子。',goal),
    reply(1,'pro','这位说不要盒就行','点这位职业串子的回复。',3),
    send(1,'push','第二步：暴躁引战','回职业串子容易赚分，但他也更容易盯上你。','aggressive'),
    reply(1,'poster','换回楼主','第三步要把话说缓一点，咱们回楼主。',1),
    send(1,'finish','第三步：温和试探','把话题拉回订单明细，看看这次结算。','mild'),
    info(1,'done','讨论完成，历练 +1','这次还恢复了 4 点心情。你看，账号关注降回 0 了，这次不用等满 18 秒。',goal),
    tree(2,1),
    info(2,'practice','历练是学进阶技能的资格','比如「删评跑路」要 1 点历练。学技能时只花乐子币，历练不会扣掉。','.tree-balance'),
    {...info(2,'hide','怕吃警告？看隐蔽','比如「切换小号」。用小号发言，违规还会扣分，但大号不会多一枚警告标记。','[data-skill="1"]'),skill:1},
    {...info(2,'duel','想跟职业串子过招？看对线','第一次阴阳一个职业串子能回 5 点心情。刚靠破防回过心情的话，记得等冷却。','[data-skill="4"]'),skill:4},
    {...info(2,'branches','这次选控场','刚才那位说不要盒的还在楼里。学个「反手举报」，请管理员来看看他。','[data-skill="7"]'),skill:7},
    {ch:2,id:'learn',mode:'click',action:'learn',detail:7,skill:7,title:'买下「反手举报」',body:r=>'现在有 '+r.game.coins+' 枚乐子币。花 250 枚，留意余额。',target:'.skill-command .learn',done:r=>r.game.learned.includes(7)},
    info(2,'wallet','只有乐子币少了',r=>'余额还有 '+r.game.coins+' 枚，发言赚的 '+r.game.score+' 分没动，历练也还在。','.tree-balance'),
    close(2,'tree-close','回帖子里找刚才那位职业串子。'),
    reply(3,'report-target','找到他了','再点一次他的回复，这次先别选话术。',3),
    {ch:3,id:'report',mode:'click',action:'report',title:'举报会叫来管理员',body:'点反手举报。他会被优先查，你自己发过的话也可能被查。',target:'[data-tour=report]',done:r=>r.room.reportUsed},
    {...info(3,'wait','先别离帖','举报有 85% 的机会封禁对方。封禁时你还在帖内，才能拿到心情奖励。','.scan-banner'),draw:.2,advanceMs:1500,label:'等管理员处理'},
    info(3,'result','这次举报成功了','心情恢复了 12 点。每帖只能举报一次，30 秒内再举报成功也不会再加心情。',heart),
    question(3,'学一个技能要 250，买下它会少什么？',['250 枚乐子币','250 点积分'],0,'积分评成绩，历练看资格，付钱用乐子币。'),
    recap(3,'进阶课完成','一般难度和大师课都开了。想直接接着练，去「新手教程」选大师课就行。'),
  ]
}

function master():Step[] {
  return [
    info(0,'welcome','大师课：打团到底卡不卡？','今天接手一场吵到一半的对线。咱们故意吃一次警告，再试试怎么收场。'),
    enter('pick','先看这份跑分','楼主说平均 60 帧，评论区却在问最后十秒。进去看看。'),
    reply(0,'opener','先回楼主','他说平均六十帧就算稳。点开回复，看看咱们能怎么接。',1),
    info(0,'hidden-break','这回只给你看话术','困难局发言前看不到得分、心情和狂欢值的变化，也不提示违规概率。先看看楼里的火气，再选怎么回。',choice('aggressive')),
    send(0,'try-break','这楼火气不小','试试暴躁引战。发完看一眼红心。','aggressive'),
    {...info(0,'history','楼主破防了，心情 +6','这句算一次强攻。我再帮你回两个人，凑够同一帖三次强攻。'),label:'再回两句'},
    info(0,'patrol','热度和攻击性都很高',r=>'困难局前 '+r.game.firstPatrol/1000+' 秒不会自然巡逻。过了这段时间，按现在的热度和攻击性，每秒约有 '+(r.game.patrolChance(r.room)*100).toFixed(1)+'% 的机会引来管理员。','.room-readout'),
    reply(1,'fourth','再回一次职业串子','点他的回复，先别急着发。',3),
    info(1,'flood','18 秒里的第四次强攻','换个人也算刷屏。这句只剩一半基础收益，管理员还会提前进来，优先查它。',choice('aggressive')),
    info(1,'review','管理员来了，就会被警告吗？','查到这句，得先判它有没有违规。就算违规了，也有可能只扣分。',choice('aggressive')),
    send(1,'send-fourth','试一次就知道了','这回特意发出去，看看管理员先查哪一楼。','aggressive'),
    {...info(2,'scan','看，管理员先查了这句','违规会扣掉这句话一半的积分，乐子币不扣。至于给不给警告，还得再判一次。','.scan-banner'),advanceMs:500,draw:.01,label:'看看结果'},
    {ch:2,id:'warning',mode:'click',action:'ack',title:'第一枚警告标记',body:'狂欢值越高，违规后越容易吃警告。这次又涨了 5 点。点「知道了」，咱们看看第五句。',target:'.drawer.warning',done:r=>!r.game.warning},
    reply(2,'fifth','这次换回楼主','点他的回复。还记得刚刚连着强攻了几次吗？',1),
    info(2,'zero','第五次强攻已经是 0 分','刷屏还会中断存活加分。现在换个人强攻也没用。',choice('aggressive')),
    send(2,'mild','换个语气','这帖攻击性已经超过 55。用温和试探回楼主，看看狂欢值的变化。','mild'),
    info(3,'lower','狂欢值降了','这招叫降调，默认要隔 18 秒才能再用。普通降调需要攻击性至少 55、狂欢值至少 5。',fire),
    {...info(3,'wait-ping','先看看对方怎么回','困难模式里，职业串子逮到机会就会点名。咱们看看他怎么说。'),advanceMs:22000,label:'看看现场'},
    info(3,'ping','他开始点名了','被点名会掉心情。困难模式下，心情低于 30 就会红温，通常只剩强攻。',r=>r.mention?floor(r.mention.id):heart),
    leave(3,'leave','回主页降狂欢值。已经排队待查的发言，离帖后照样会被查。'),
    {...info(3,'cool','回主页能降温',r=>'现在是 '+r.game.carnival+' 点狂欢值。咱们在主页待 3 秒。',fire),advanceMs:3000,label:'等 3 秒'},
    info(3,'cooled','狂欢值少了 3 点','火苗降下来了，盾牌上的警告标记可不会跟着消失。','[data-tour=shield]'),
    question(3,'同一帖 18 秒内已经强攻三次，接下来怎么避开刷屏？',['换个人继续强攻','先用温和试探，等强攻冷却'],1,'次数按帖子算，换人不会重置。'),
    recap(3,'大师课完成','困难难度已开放。发言前看看火苗，别忘了自己刚才连着强攻了几次。'),
  ]
}
