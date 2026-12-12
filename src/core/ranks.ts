const ranks=[
  {min:0,name:'围观路人'}, {min:1000,name:'前排熟脸'}, {min:2200,name:'楼中常客'}, {min:3500,name:'热帖熟手'},
  {min:5000,name:'评论区名人'}, {min:7000,name:'风向推手'}, {min:9000,name:'热搜操盘手'},
  {min:11500,name:'全网控评员'}, {min:14500,name:'话题制造机'}, {min:17500,name:'带节奏大师'}
] as const

export function scoreRank(score:number) {
  const next=ranks.findIndex(rank=>score<rank.min)
  return {rank:ranks[next<0?ranks.length-1:Math.max(0,next-1)],next:ranks[next]}
}
