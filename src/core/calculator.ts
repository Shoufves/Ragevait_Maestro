export const tiers = {
  mild:       { label: '温和试探', base: 5,  pro: 1,   civilian: 1,  violation: .05, heat: 2, anger: 0, fracture: .10 },
  classic:    { label: '经典反串', base: 15, pro: 1.5, civilian: 1,  violation: .40, heat: 4, anger: 5, fracture: .45 },
  aggressive: { label: '暴躁引战', base: 30, pro: 1.5, civilian: 1,  violation: .80, heat: 6, anger: 10, fracture: .75 },
  sarcastic:  { label: '阴阳怪气', base: 15, pro: 1.2, civilian: .5, violation: .10, heat: 3, anger: 4, fracture: .15 },
  red_focus:  { label: '精准开火', base: 35, pro: 1.5, civilian: 1,  violation: .85, heat: 6, anger: 10, fracture: .75 },
  red_aoe:    { label: '煽动地图炮', base: 25, pro: 1.5, civilian: 1, violation: .75, heat: 16, anger: 10, fracture: .75 },
} as const
export type Tier = keyof typeof tiers
// The text, not the room's heat, sets the probability once a floor is scanned.
export function reviewRisk(tier:Tier,text:string) {
  if(!text) return tiers[tier].violation
  if(/粗口[）)]|你妈[的…]|问候全家|滚出|闭嘴|满嘴喷粪|脑残|傻逼/.test(text)) return .80
  if(/孝子|洗地(?!机|板)|智商税.*别洗|你[^，。？！]{0,8}(?:有病|瞎|嘴硬)|谁惯你的|跪着洗|丢人现眼/.test(text)) return .48
  return {mild:.02,classic:.12,sarcastic:.08,aggressive:.28,red_focus:.38,red_aoe:.45}[tier]
}
export function reward(tier: Tier, pro: boolean, h: number, a: number, s: number, combo = 1, targetMult = 1) {
  const style = tiers[tier]
  const chaos = Math.round(style.base * (1 + (h + a) / 100) * (pro ? style.pro : style.civilian * targetMult))
  return { chaos, points: Math.round(chaos * (1 + s * .02) * combo) }
}
export const entryChance = (h: number, a: number, boss = false) =>
  .01 + ((h * .4 + a * .6) / 100) * .08 + (boss ? .03 : 0)
export const breakChance = (tier: Tier, aggression: number) => Math.min(1, tiers[tier].fracture + aggression / 200)
export function convertRisk(remainder: number, chaos: number, threshold = 40, increment = 5) {
  const total = remainder + chaos
  return { remainder: total % threshold, risk: increment * Math.floor(total / threshold) }
}
