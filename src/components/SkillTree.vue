<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AudioLines, Check, ChevronRight, Coins, Flag, Keyboard, LockKeyhole, Megaphone, MessageCircle, MessagesSquare, Shield, Trash2, UserRoundMinus, VenetianMask } from 'lucide-vue-next'
import StatChange from './StatChange.vue'
import { prerequisite, skills, skillState, practiceNeeded } from '../data/feed'

const props=defineProps<{ coins:number; learned:number[]; practice:number; focus?:number }>()
const emit=defineEmits<{ buy:[id:number] }>()
const branches=[...new Set(skills.map(skill=>skill.branch))].map(name=>({
  name, nodes:skills.filter(skill=>skill.branch===name),
}))
const icons=[VenetianMask,Trash2,Shield,MessagesSquare,MessageCircle,Keyboard,Flag,Megaphone,UserRoundMinus,VenetianMask,Shield,Megaphone,MessagesSquare,AudioLines,Flag]
const byId=new Map(skills.map(skill=>[skill.id,skill]))
function state(id:number) {
  return skillState(byId.get(id)!,props.learned,props.coins,props.practice)
}
const selected=ref(props.focus && byId.has(props.focus) ? props.focus : (skills.find(s=>state(s.id)==='ready')??skills.find(s=>state(s.id)==='saving')??skills[0]).id)
watch(()=>props.focus,f=>{ if(f && byId.has(f)) selected.value=f })
const skill=computed(()=>byId.get(selected.value)!)
const parent=computed(()=>byId.get(prerequisite(selected.value)))
const children=computed(()=>skills.filter(s=>prerequisite(s.id)===selected.value))
const labels={ owned:'已掌握', locked:'缺前置', ready:'可学习', saving:'攒币中', practice:'缺历练', excluded:'已选另一路' }
const graph=ref<HTMLElement>()
function jump(id:number) {
  if(props.focus) return
  selected.value=id
  graph.value?.querySelector<HTMLButtonElement>('[data-skill="'+id+'"]')?.focus({preventScroll:true})
}
function navigate(event:KeyboardEvent, branch:number, depth:number) {
  if(depth>=3) {
    const node=branches[branch].nodes[depth]
    const adjacent=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0
    if(event.key==='ArrowUp') {event.preventDefault();jump(prerequisite(node.id));return}
    if(adjacent) {
      event.preventDefault()
      const index=branch*2+depth-3+adjacent
      const next=branches[Math.floor(index/2)]?.nodes[3+index%2]
      if(next) jump(next.id)
      return
    }
    return
  }
  const offset:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
  const step=offset[event.key]
  if(!step) return
  event.preventDefault()
  const next=branches[branch+step[0]]?.nodes[depth+step[1]]
  if(next) jump(next.id)
}
</script>
<template>
  <div class="tree-balance"><span>已学 <b>{{learned.length}}</b> 项</span><span>历练 <b>{{practice}}</b></span><span><Coins :size="16"/> 乐子币 <b>{{coins.toLocaleString('zh-CN')}}<StatChange stat="coins"/></b></span></div>
  <div class="skill-layout">
    <div ref="graph" class="tree-graph" role="group" aria-label="技能前置关系">
      <div class="tree-origin"><AudioLines :size="18"/><strong>语言的艺术</strong><Check :size="14" aria-label="已掌握"/></div>
      <div class="tree-fork" aria-hidden="true"><i></i></div>
      <div class="tree-branches">
        <div v-for="(branch,col) in branches" :key="branch.name" class="tree-branch" :data-branch="branch.name">
          <h3 class="branch-name">{{branch.name}}</h3>
          <div v-for="(s,row) in branch.nodes" :key="s.id" class="tree-step" :class="{fork:s.alternative,connected:!prerequisite(s.id)||learned.includes(prerequisite(s.id))}">
            <button class="tree-node" :data-skill="s.id" :data-state="state(s.id)" :aria-pressed="selected===s.id"
              :aria-label="s.name+'，'+labels[state(s.id)]" @click="!focus && (selected=s.id)" @keydown="navigate($event,col,row)">
              <span class="node-symbol"><component :is="icons[s.id-1]" :size="19"/><i v-if="state(s.id)==='owned' || state(s.id)==='locked'"><component :is="state(s.id)==='owned'?Check:LockKeyhole" :size="10"/></i></span>
              <strong>{{s.name}}</strong><small>{{state(s.id)==='ready'?s.price+' 币':labels[state(s.id)]}}</small>
            </button>
          </div>
        </div>
      </div>
    </div>
    <section class="skill-detail" :data-branch="skill.branch" aria-label="技能详情">
      <div class="detail-heading"><span class="detail-symbol"><component :is="icons[skill.id-1]" :size="26"/></span>
        <div><small>{{skill.branch}} · {{labels[state(selected)]}}</small><h3>{{skill.name}}</h3></div></div>
      <p>{{skill.detail}}</p>
      <p v-if="skill.alternative" class="specialty">本局与「{{byId.get(skill.alternative)?.name}}」二选一。</p>
      <dl><div><dt>前置技能</dt><dd>{{parent?.name??'语言的艺术'}}</dd></div><div><dt>学习费用</dt><dd>{{skill.price}} 币</dd></div></dl>
      <small v-if="skill.practice">历练 {{practice}} / {{practiceNeeded(skill,learned)}} · 讨论 +1，普通帖守楼或在场过审共 +1，热搜 +2。</small>
      <div class="skill-command" aria-live="polite">
        <template v-if="state(selected)==='owned'"><span class="mastered"><Check :size="15"/> 已掌握</span>
          <button v-for="child in children" :key="child.id" class="next-skill" @click="jump(child.id)">查看{{child.name}}<ChevronRight :size="15"/></button></template>
        <button v-else-if="state(selected)==='locked' && parent" class="outline" @click="jump(parent.id)">查看前置 · {{parent.name}}<ChevronRight :size="15"/></button>
        <button v-else class="primary learn" :disabled="state(selected)!=='ready'" @click="emit('buy',selected)">
          <Coins :size="16"/>{{state(selected)==='saving'?'还差 '+(skill.price-coins)+' 币':state(selected)==='practice'?'还差 '+(practiceNeeded(skill,learned)-practice)+' 历练':state(selected)==='excluded'?'已选另一专精':'学习 · '+skill.price+' 币'}}
        </button>
      </div>
    </section>
  </div>
</template>
<style scoped>
.tree-balance,.tree-balance span,.tree-origin,.tree-node,.detail-heading,.mastered,.next-skill {display:flex;align-items:center}
.tree-balance {justify-content:space-between;gap:12px;color:var(--muted);font-size:13px;margin:0 0 16px}
.tree-balance span,.tree-origin,.detail-heading,.mastered,.next-skill {gap:7px}
.tree-balance b {color:var(--ink);font-variant-numeric:tabular-nums}
.skill-layout {display:grid;grid-template-columns:minmax(0,1.65fr) minmax(190px,1fr);align-items:stretch;border-block:1px solid var(--line)}
.tree-graph {padding:20px 10px;background:#fff}
.tree-origin {width:fit-content;margin:auto;padding:7px 12px;border-radius:5px;background:#25342f;color:white;font-size:14px}
.tree-fork {height:26px;position:relative}
.tree-fork::before,.tree-fork i {content:'';position:absolute;left:50%;height:100%;border-left:2px solid #8c9c96}
.tree-fork i {left:calc(100% / 6);right:calc(100% / 6);top:50%;height:50%;border:2px solid #8c9c96;border-bottom:0;border-radius:5px 5px 0 0}
.tree-branches {display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.tree-branch {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start}
.tree-branch>* {grid-column:1/-1}
.tree-step.fork {grid-column:span 1;position:relative}
.tree-step.fork::after {content:'';position:absolute;top:0;left:50%;width:50%;border-top:2px solid #a5b3aa}
.tree-step.fork:last-child::after {left:0}
.tree-step.fork .tree-node {width:100%;min-width:0}
.specialty {color:var(--route)}
[data-branch="隐蔽"] {--route:#22674e;--wash:#e4f2e9}
[data-branch="对线"] {--route:#8f4426;--wash:#f9ebdf}
[data-branch="控场"] {--route:#365e8d;--wash:#e5eef9}
.branch-name {display:table;margin:0 auto;background:var(--wash);color:var(--route);font-size:12px;padding:2px 12px;border-radius:3px}
.tree-step {display:grid;justify-items:center}
.tree-step::before {content:'';height:16px;border-left:2px dashed #b7bfb9}
.tree-step.connected::before {border-left:2px solid var(--route)}
.tree-node {width:calc(100% - 10px);max-width:126px;min-height:77px;flex-direction:column;justify-content:center;gap:1px;padding:5px 2px;border:1px solid transparent;border-radius:6px;line-height:1.35;transition:background-color .12s,border-color .12s}
.tree-node:hover {background:#f3f5f3}
.tree-node[aria-pressed=true] {background:var(--wash);border-color:var(--route)}
.node-symbol,.detail-symbol {position:relative;display:grid;place-items:center;border-radius:50%;background:var(--wash);color:var(--route)}
.node-symbol {width:30px;height:30px;border:1px solid var(--route);margin-bottom:2px}
.node-symbol i {display:grid;place-items:center;position:absolute;right:-5px;bottom:-1px;width:15px;height:15px;border-radius:50%;background:white;border:1px solid currentColor}
.tree-node[data-state=locked] .node-symbol {background:#f2f4f1;border:1px dashed #939e99;color:#616e67}
.tree-node[data-state=owned] .node-symbol {color:white;background:var(--route)}
.tree-node[data-state=owned] .node-symbol i {color:var(--route)}
.tree-node[data-state=ready] small {color:var(--route);font-weight:700}
.tree-node strong {font-size:13px}
.tree-node small {font-size:11px}
.skill-detail {display:flex;flex-direction:column;gap:16px;align-self:stretch;padding:24px 16px 18px;border-left:1px solid var(--line)}
.detail-symbol {width:44px;height:44px;flex:none}
.detail-heading {gap:10px}
.detail-heading h3 {font-size:21px;line-height:1.35}
.detail-heading small {color:var(--route)}
.skill-detail p {font-size:14px;line-height:1.65}
.skill-detail dl {font-size:12px;margin:0}
.skill-detail dl div {display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--line)}
.skill-detail dt {color:var(--muted)}
.skill-detail dd {margin:0;font-weight:650}
.skill-command {margin-top:auto;min-height:44px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.skill-command button {min-height:42px}
.learn,.skill-command>.outline {width:100%}
.learn {background:var(--route)}
.learn:disabled {background:#e8ece7;color:#56605a;opacity:1}
.mastered,.next-skill {font-size:12px;color:var(--route)}
@media(max-width:620px){
  .tree-balance {margin-bottom:8px}
  .skill-layout {display:block}
  .tree-graph {padding:10px 0}
  .tree-fork {height:18px}
  .tree-step::before {height:10px}
  .tree-node {min-height:62px}
  .node-symbol {width:24px;height:24px}
  .node-symbol>svg {width:15px;height:15px}
  .skill-detail {padding:12px 2px 0;border:0;border-top:1px solid var(--line);gap:6px}
  .detail-symbol {width:32px;height:32px}
  .detail-symbol svg {width:20px}
  .detail-heading h3 {font-size:17px}
  .skill-detail dl {display:flex;flex-wrap:wrap;gap:2px 16px}
  .skill-detail dl div {border:0;padding:0}
  .skill-command {margin:3px 0}
}
@media(prefers-reduced-motion:reduce){.tree-node {transition:none}}
</style>
