import type {Tier} from './calculator'

export const heatLabel=(heat:number)=>heat>=70?'热门':heat>=45?'升温':'小圈讨论'
export const angerLabel=(anger:number)=>anger>=65?'剑拔弩张':anger>=45?'有分歧':'平和'
export const signed=(value:number)=>value>0?'+'+value:String(value)
export const crowdInterval=(heat:number)=>Math.round((13500-heat*55)/100)*100
const shifts:Record<Tier,[number,number]>={
  mild:[1,-6], classic:[4,2], sarcastic:[2,-3], aggressive:[5,7], red_focus:[4,8],red_aoe:[9,6],
}
export function shift(value:number,amount:number) {
  const delta=amount>0?Math.max(1,Math.round(amount*(1-value/110))):amount
  return Math.max(10,Math.min(100,value+delta))-value
}
export function roomShift(heat:number,anger:number,tier:Tier,defuse:boolean) {
  const [visibility,tension]=shifts[tier]
  return {heatDelta:shift(heat,visibility),angerDelta:shift(anger,defuse?-12:tension)}
}
