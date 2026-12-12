import type {Tier} from './calculator'
import type {Actor,Comment} from './posts'

type Move='listen'|'answer'|'press'
const moves:Record<Move,Tier[]>={listen:['mild'],answer:['classic','sarcastic'],press:['aggressive','red_focus','red_aoe']}
const plays=[
  {name:'轮流接话',context:'楼里各说各的，还没聊到一块。',steps:['listen','answer','answer']},
  {name:'给争论收尾',context:'争的是同一件事，谁都不肯先下台阶。',steps:['answer','press','listen']},
  {name:'引出分歧',context:'大家都说同意，理由听着却不太一样。',steps:['listen','answer','press']},
] as const

export class Discussion {
  progress=0
  private last:Actor|null=null
  readonly play:typeof plays[number]
  constructor(postId:number) {this.play=plays[Math.abs(postId)%plays.length]}
  get done() {return this.progress===this.play.steps.length}
  get route() {
    const labels={listen:'温和试探',answer:'经典反串或阴阳怪气',press:'强攻'}
    return this.play.steps.map(step=>labels[step]).join(' → ')
  }
  matches(target:Comment,tier:Tier) {
    return !this.done && !!target.actor && target.actor!==this.last && moves[this.play.steps[this.progress]].includes(tier)
  }
  advance(target:Comment) {this.last=target.actor; this.progress++}
}
