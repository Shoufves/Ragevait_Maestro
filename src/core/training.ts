import type { Difficulty } from './difficulty'

export const courses={
  easy:{name:'基础',summary:'积分和乐子币、接话、破防、守楼',chapters:['认识账号','第一笔收入','接话','守楼','技能树']},
  normal:{name:'进阶',summary:'撤帖关注、讨论目标、历练、反手举报',chapters:['撤帖','换人接话','学技能','反手举报']},
  hard:{name:'大师',summary:'刷屏、优先审查、警告标记、降温',chapters:['接手现场','第四句','等候审查','降温离帖']},
} as const

export interface Training {
  basic:'new'|'skipped'|'done'
  advanced:boolean
  master:boolean
}
const key='ragebait.training.v1'

export function readTraining():Training {
  let basic:Training['basic']='new'
  let progress:Partial<Training> & {normalRun?:boolean}={}
  try {
    const legacy=localStorage.getItem('ragebait.guide.v3')
    if(legacy==='done'||legacy==='skipped') basic=legacy
    progress=JSON.parse(localStorage.getItem(key)??'{}')??{}
  } catch { /* Leave courses available when storage is unavailable. */ }
  if(progress.basic==='done'||progress.basic==='skipped') basic=progress.basic
  // In 0.15.0, returning players could pass master with a pre-existing normal result.
  const advanced=progress.advanced===true || (progress.normalRun===true && progress.master===true)
  return {basic,advanced,master:advanced && progress.master===true}
}
export function saveTraining(state:Training) {
  try {
    localStorage.setItem(key,JSON.stringify(state))
    if(state.basic!=='new') localStorage.setItem('ragebait.guide.v3',state.basic)
  } catch { /* Keep the in-memory state for the rest of this session. */ }
}

export function passed(state:Training,mode:Difficulty) {
  return mode==='easy'?state.basic==='done':mode==='normal'?state.advanced:state.advanced && state.master
}
export function unlocked(state:Training,mode:Difficulty) {
  return mode==='easy' || passed(state,mode)
}
export function finishCourse(state:Training,mode:Difficulty,completed:boolean) {
  if(mode==='easy' && state.basic!=='done') state.basic=completed?'done':'skipped'
  if(mode==='normal' && completed) state.advanced=true
  if(mode==='hard' && state.advanced && completed) state.master=true
}
