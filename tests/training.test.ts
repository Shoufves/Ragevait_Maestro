import {beforeEach,afterEach,expect,it,vi} from 'vitest'
import {readTraining,saveTraining,passed,unlocked,finishCourse} from '../src/core/training'

beforeEach(()=>{
  const records=new Map<string,string>()
  vi.stubGlobal('localStorage',{getItem:(k:string)=>records.get(k)??null,setItem:(k:string,v:string)=>records.set(k,v)})
})
afterEach(()=>{vi.unstubAllGlobals()})

it('简单默认可开，退出不算通过，复习不撤销资格',()=>{
  const state=readTraining()
  expect(state.basic).toBe('new')
  expect(unlocked(state,'easy')).toBe(true)
  for(const mode of ['easy','normal','hard'] as const) {
    finishCourse(state,mode,false)
    expect(passed(state,mode)).toBe(false)
  }
  expect(state.basic).toBe('skipped')
  finishCourse(state,'hard',true)
  expect(unlocked(state,'hard')).toBe(false)
  finishCourse(state,'normal',true)
  expect(unlocked(state,'normal')).toBe(true)
  expect(unlocked(state,'hard')).toBe(false)
  finishCourse(state,'hard',true)
  expect(unlocked(state,'hard')).toBe(true)
  for(const mode of ['easy','normal','hard'] as const) {
    finishCourse(state,mode,true)
    finishCourse(state,mode,false)
    expect(passed(state,mode)).toBe(true)
  }
  saveTraining(state)
  expect(readTraining()).toEqual(state)
})

it('进阶通过就能学大师，旧一般战绩不替代任一课程',()=>{
  localStorage.setItem('ragebait.guide.v3','done')
  localStorage.setItem('ragebait.leaderboard.v1',JSON.stringify([{id:'old',name:'玩家',score:0,difficulty:'normal'}]))
  localStorage.setItem('ragebait.training.v1',JSON.stringify({normalRun:true}))
  expect(readTraining()).toEqual({basic:'done',advanced:false,master:false})
  localStorage.setItem('ragebait.training.v1',JSON.stringify({advanced:true,normalRun:false}))
  const player=readTraining()
  expect(unlocked(player,'hard')).toBe(false)
  finishCourse(player,'hard',true)
  saveTraining(player)
  expect(unlocked(readTraining(),'hard')).toBe(true)
})

it('旧版凭历史战绩通过大师课的玩家保留已解锁的困难难度',()=>{
  localStorage.setItem('ragebait.training.v1',JSON.stringify({advanced:false,normalRun:true,master:true}))
  saveTraining(readTraining())
  expect(unlocked(readTraining(),'hard')).toBe(true)
})

it('损坏的存档和单独的大师标记不能跳过进阶课',()=>{
  for(const raw of ['{',JSON.stringify({master:true,advanced:'yes'})]) {
    localStorage.setItem('ragebait.training.v1',raw)
    const player=readTraining()
    expect(unlocked(player,'hard')).toBe(false)
    expect(unlocked(player,'normal')).toBe(false)
  }
})
