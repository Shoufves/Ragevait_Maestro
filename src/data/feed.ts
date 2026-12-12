import records from './scenes.json'
import { shortScenes } from './shortScenes'
import { illustratedScenes } from './media'
import voices from './voices.json'
import type { Scene, Topic } from './schema'
import type { Tier } from '../core/calculator'
export { voices }
export const mentions: Record<Topic,string[]> = {
  daily:[
    '好像串了？没有吧你太敏感了。',
    '典，发个日常也要立人设，真当大家是NPC啊？',
    '差不多得了，这点破事水三百楼，急着起号呢？',
    '不是哥们，你这滤镜开得连亲妈都不认识了还硬吹？',
    '笑死，全楼就你一个人活在真空里是吧。'
  ],
  food:[
    '不会真有人连这口都吃不下吧？不会吧不会吧？',
    '外地来的别教本地人吃东西，懂？🍡',
    '吃个外卖还要分三六九等，你这辈子也就这点出息了。',
    '行行行，就你嘴刁，米其林没请你当评委真是拉完了。',
    '这么说，是预制菜赢了！急了就多喝点丝瓜汤吧。'
  ],
  game:[
    '云玩家差不多得了，成就截图发出来看看？',
    '孝子差不多得了，官方给你发多少米啊这么护？',
    '免费的顶级大作不玩，非要玩这坨，够童的。',
    '回！答！我！你到底打过这一关没有就在这指点江山？',
    '典中典之“我玩了一百小时所以我客观”，笑嘻了。'
  ],
  tech:[
    '海军水军差不多得了，参数表背得比说明书还熟。',
    '不会真有人花七千块买个发热暖手宝还夸夯爆了吧？',
    '发不出购机发票就别在这装真实用户了，一眼串子。',
    '这也要洗？公关部今晚给你加鸡腿了没？',
    '拉完了，这代旗舰纯纯电子垃圾，孝子还在硬洗呢。'
  ],
  streamer:[
    '结晶粉差不多得了，哥哥说什么都是对的😊',
    '几分几秒切片都出来了还洗？阿一古，真是纯孝子。',
    '弹幕带节奏的先交一下粉丝牌等级好吗，f8fq？',
    '别叫了，你主子昨晚下播笑得比谁都开心，就你在这破防。',
    '没有吧，你太投资人了，这也能拐？'
  ],
}
const settings: Record<Topic,[string,number,number]> = {
  daily:['无争议日常',15,10], food:['美食党争',30,35], game:['游戏拉踩',40,45], tech:['数码评测',35,40], streamer:['主播饭圈',50,50],
}
export type Story = Omit<Scene,'topic'> & { category:Topic; topic:string; heat:number; anger:number; handle:string; tags?:string[]; slots?:Record<string,string|undefined>;
  secret?: {kind:'speakers'|'chain'|'branches'; count:number; objective:string; goal:number; award:string
    routes:Record<'mild'|'aggressive',string[]>; epilogue:string; crowd:string[]; mentions:string[]; bursts:string[]}
  exclusiveDeck?: boolean;
  openingReplies?:Partial<Record<Tier,string[]>>;
  roomLines?:{crowd:string[];mentions:string[];bursts:string[]};
  replyDeck?: Partial<Record<Tier, readonly string[]>> }
export const stories: Story[] = illustratedScenes([...records as Scene[],...shortScenes()]).map(s=>{
  const [topic,heat,anger] = settings[s.topic]
  return {...s,category:s.topic,topic,heat,anger,handle:s.handle??s.id,imageAlt:s.imageAlt??s.title,tags:s.tags}
})
export const names = ['纯路人甲','理中客本客','别急哥','电子榨菜','刚下飞机','赛博判官','在地铁上','看热闹不嫌事大','十年老粉','熬夜冠军','这波站对面','已经红温了']
interface Skill {id:number;name:string;price:number;branch:string;detail:string;parent?:number;practice?:number;alternative?:number}
export const skills:Skill[] = [
  { id:1,name:'切换小号',price:150,branch:'隐蔽',detail:'15 秒内用小号发言。违规仍扣该条积分，大号免受该条标记。' },
  { id:2,name:'删评跑路',price:450,parent:1,practice:1,branch:'隐蔽',detail:'被查前删除自己的评论，净留 70% 积分。冷却 12 秒。' },
  { id:3,name:'赛博厚脸皮',price:950,parent:2,practice:3,branch:'隐蔽',detail:'主动 @ 伤害减半向下取整，心情低于 15 才红温。' },
  { id:4,name:'阴阳怪气',price:200,branch:'对线',detail:'解锁低风险话术。首次阴阳一个职业串子可回 5 心情，与路人破防共享 20 秒恢复间隔。' },
  { id:5,name:'私信破防',price:650,parent:4,practice:1,branch:'对线',detail:'点名路人，下次回复他必破防。攻击性 +15，狂欢值 +8，冷却 20 秒。' },
  { id:6,name:'键盘连击',price:1250,parent:5,practice:3,branch:'对线',detail:'连回同层，得分倍率从 1.0 逐次升至 1.6，换层或离帖重置。' },
  { id:7,name:'反手举报',price:250,branch:'控场',detail:'每帖一次，优先审查职业串子。封禁时仍在帖内回 12 心情，恢复冷却 30 秒。自己的待查发言也会受审。' },
  { id:8,name:'买水军控评',price:550,parent:7,practice:1,branch:'控场',detail:'每轮花 80 币将自己的本轮温和评论置顶。热度 +15，扫描延后 3 秒。' },
  { id:9,name:'一键拉黑',price:1100,parent:8,practice:3,branch:'控场',detail:'拉黑本帖职业串子，停止互动和主动 @。热度 −10，冷却 25 秒。' },
  { id:10,name:'留好退路',price:1800,parent:3,practice:6,alternative:11,branch:'隐蔽',detail:'一次普通撤帖按稳退处理，免去这次新增关注、心情损耗与撤帖触发的复核。冷却 70 秒。' },
  { id:11,name:'公开澄清',price:1800,parent:3,practice:6,alternative:10,branch:'隐蔽',detail:'留场亲眼见到本次发言通过巡逻时，关注 −1、心情 +4。冷却 30 秒。' },
  { id:12,name:'逆风开麦',price:2000,parent:6,practice:6,alternative:13,branch:'对线',detail:'攻击性达到 55 时，向职业串子强攻额外 +90 分、狂欢值 +2（困难 +3）。每帖限一次，刷屏无效。' },
  { id:13,name:'借题发挥',price:2000,parent:6,practice:6,alternative:12,branch:'对线',detail:'完成普通帖讨论目标时，收尾句再加 85 分和 85 币。' },
  { id:14,name:'顺水推舟',price:1900,parent:9,practice:6,alternative:15,branch:'控场',detail:'温和降调额外降低 4 狂欢值，降调间隔从 18 秒缩短到 12 秒。' },
  { id:15,name:'稳定军心',price:1900,parent:9,practice:6,alternative:14,branch:'控场',detail:'心情不高于 50 时完成普通帖讨论目标，额外回 5 心情。独立冷却 40 秒。' },
]
export const prerequisite=(id:number)=>skills.find(s=>s.id===id)?.parent??0
export function practiceNeeded(s:Skill,learned:number[]) {
  if(!s.alternative) return s.practice??0
  const purchased=learned.indexOf(s.id)
  const earlier=purchased<0?learned:learned.slice(0,purchased)
  return (s.practice??0)+4*skills.filter(n=>n.alternative && earlier.includes(n.id)).length
}
export function skillState(s:Skill,learned:number[],coins:number,practice:number) {
  if(learned.includes(s.id)) return 'owned'
  if(s.alternative && learned.includes(s.alternative)) return 'excluded'
  if(s.parent && !learned.includes(s.parent)) return 'locked'
  if(practice<practiceNeeded(s,learned)) return 'practice'
  return coins<s.price?'saving':'ready'
}
