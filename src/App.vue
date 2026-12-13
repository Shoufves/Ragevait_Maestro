<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, triggerRef, watch } from 'vue'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { Activity, ArrowLeft, ArrowRight, Award, Bell, ChevronRight, Coins, Eye, Flame, Flag, GitFork, Heart, House, LockKeyhole, LogOut, MessageCircle, Radio, RefreshCw, Settings, ShieldAlert, ShieldCheck, TrendingUp, Trophy, UserRound, VolumeX, Zap } from 'lucide-vue-next'
import {modes, preference, type Difficulty} from './core/difficulty'
import {courses, finishCourse, passed, readTraining, saveTraining, unlocked} from './core/training'
import AccountPage from './views/AccountPage.vue'
import Drawer from './components/Drawer.vue'
import AchievementBoard from './components/AchievementBoard.vue'
import LeaderboardBoard from './components/LeaderboardBoard.vue'
import TutorialCoach from './components/TutorialCoach.vue'
import SkillTree from './components/SkillTree.vue'
import AuditLog from './components/AuditLog.vue'
import { Game } from './core/gameStore'
import { checkGameAchievements, loadAchievements, saveAchievements, type AchievementDef } from './core/achievements'
import { recordLeaderboardRun } from './core/leaderboard'
import { GuidedRun } from './core/guidedRun'
import { scoreRank } from './core/ranks'
import { defaultPace } from './core/pacing'
import type { Comment, Post } from './core/posts'
import { tiers, type Tier } from './core/calculator'
import {heatLabel,angerLabel,signed} from './core/roomTempo'
import {ListFilter, PenLine, Sparkles, Thermometer} from 'lucide-vue-next'
import { interactive } from './core/posts'
import BossBoard from './components/BossBoard.vue'
import {challenges} from './core/bosses'
import { avatarUrl, loadProfile, saveProfile, type Profile } from './utils/profile'
import { npcTierMeta, type NpcTier } from './data/replyPools'
import { returnWhisper, unsentWhisper } from './data/secrets'
import { audioSettings, beep as sound, enableSound, finishIntro, setAudioHidden } from './utils/sound'
import LaunchScreen from './components/LaunchScreen.vue'
import SoundSettings from './components/SoundSettings.vue'
import StatChange from './components/StatChange.vue'
import { useStatFeedback } from './utils/statFeedback'

const launching = ref(true)
function enterApp() {
  if (!launching.value) return
  launching.value = false
  finishIntro()
}
const profile = ref(loadProfile())
const game = shallowRef<Game | null>(null)
const tour = shallowRef<GuidedRun | null>(null)
const tourRev = ref(0)
const training=ref(readTraining())
saveTraining(training.value)
const preferred=preference()
const difficulty=ref<Difficulty>(unlocked(training.value,preferred)?preferred:'easy')
const achieveStore = ref(loadAchievements())
const achieveToast = ref<AchievementDef | null>(null)
const achieveToastId = ref(0)
let achieveTimer: ReturnType<typeof setTimeout>
type MetaPanel='settings'|'quit'|'achievements'|'leaderboard'|'courses'|'normal'|'hard'
const metaPanel=ref<MetaPanel|''>('')
const gateCourse=computed(()=>metaPanel.value==='hard' && training.value.advanced?'hard':'normal')
const leaderRev = ref(0)
const lastRunRank = ref<{ placement: number; isPersonalBest: boolean } | null>(null)
let recordedGame: Game | null = null

function syncAchievements(g: Game) {
  if (tour.value) return
  const newly = checkGameAchievements(g, achieveStore.value)
  if (!newly.length) return
  saveAchievements(achieveStore.value)
  achieveToast.value = newly.find(a=>a.hidden)??newly[0]
  achieveToastId.value++
  clearTimeout(achieveTimer)
  achieveTimer = setTimeout(() => { achieveToast.value = null }, 3600)
  sound('achievement')
}

function selectMode(mode:Difficulty) {
  if(game.value) return
  if(mode!=='easy' && !unlocked(training.value,mode)) {openMeta(mode);return}
  difficulty.value=mode
  closeMeta()
}
function openMeta(which: MetaPanel) {
  if (which==='settings' && tour.value) {
    metaPanel.value = which
    return
  }
  if(tour.value || panel.value || (game.value?.warning && !game.value.ending)) return
  tick()
  if(which==='quit' && (!game.value || game.value.ending)) return
  if(game.value?.warning && !game.value.ending) return
  sound('tap')
  metaPanel.value = which
  if (game.value && !game.value.ending) game.value.clock.pauses.add('meta')
}

function closeMeta() {
  if(metaPanel.value) last=performance.now()
  metaPanel.value = ''
  if (!tour.value) game.value?.clock.resume('meta')
}
function finishRun() {
  if (metaPanel.value!=='quit' || !game.value || tour.value) return
  game.value.retire()
  triggerRef(game)
}

// 教学局里每次状态变化：先同步界面状态，让教程判断当前步骤是否完成，再通知界面刷新。
function changed() {
  const run = tour.value
  if (run) { run.ui.panel = panel.value; run.ui.target = target.value?.id ?? 0; run.observe() }
  else if (game.value) syncAchievements(game.value)
  triggerRef(game); tourRev.value++
}
const blocked = (...args: Parameters<GuidedRun['can']>) => { const run = tour.value; if (!run || run.can(...args)) return false; changed(); return true }
type Panel = '' | 'reply' | 'skills' | 'trends' | 'notes' | 'mood'
const panel = ref<Panel>('')
let interruptedPanel:{game:Game;post:Post|null;which:Panel;floor:Comment|null}|null=null
const target = shallowRef<Comment | null>(null)
const choices=ref<{tier:Tier;text:string}[]>([])
const replyOptions=computed(()=>{
  const g=game.value,c=target.value,p=g?.current
  if(panel.value!=='reply' || !g || !p || !c) return []
  return choices.value.map(choice=>({...choice,...g.forecast(p,c,choice.tier,choice.text)}))
})
const showForecast=computed(()=>game.value?.difficulty!=='hard')
const highRisk=computed(()=>showForecast.value && replyOptions.value.some(option=>(game.value?.carnival??0)+option.risk>=80))
const exitHint=computed(()=>{
  const g=game.value,p=g?.current
  if(!p || !g) return ''
  const exit=g.exitPlan(p)
  const attention='账号关注 '+g.attention+'/4'
  if(!showForecast.value) return attention
  if(exit.cover) return attention+' · 撤帖将消耗「留好退路」'
  if(!exit.raises) return attention
  return attention+' · 此时撤帖后 '+exit.next+'/4'+(exit.loss?' · 心情 −'+exit.loss:'')+(exit.review?' · 后台复核':'')
})
const focused=ref(false)
const rank=computed(()=>scoreRank(game.value?.finalScore??0))
const pressure=computed(()=>{const g=game.value;return g && (g.red || g.carnival>=85 || g.marks>=2)?2:g && (g.carnival>=60 || g.current?.scanAt)?1:0})
const readoutHidden=ref(false)
let scrollAnchor=0, scrollRaf=0
function scrollRoom() {
  if(scrollRaf) return
  scrollRaf=requestAnimationFrame(()=>{
    scrollRaf=0
    const y=Math.max(0,window.scrollY)
    if(!game.value?.current || panel.value || game.value.warning || tour.value) return
    if(y<48) {readoutHidden.value=false;scrollAnchor=y;return}
    // The sticky readout itself changes height. Scroll anchoring at the end
    // of a thread must not turn that adjustment into a reverse swipe.
    if(Math.abs(y-scrollAnchor)<32) return
    readoutHidden.value=y>scrollAnchor
    scrollAnchor=y
  })
}
const threadFloors=computed(()=>{
  const comments=game.value?.current?.comments??[]
  if(!focused.value) return comments
  const visible=new Set<number>()
  for(let i=comments.length-1;i>=0;i--) {
    const c=comments[i]
    if(!c.ambient || visible.has(c.id)) {
      visible.add(c.id)
      if(c.parent) visible.add(c.parent)
    }
  }
  return comments.filter(c=>visible.has(c.id))
})
function jumpFloor(id:number) {
  const el=document.querySelector<HTMLElement>('[data-floor="'+id+'"]')
  el?.scrollIntoView({block:'center'})
  el?.focus({preventScroll:true})
}
let menus = new WeakMap<Comment,{signature:string;options:typeof choices.value}>()
let threadScroll=new WeakMap<Post,number>()
let feedScroll=0
let suspended: {game: Game|null; menus:typeof menus; threadScroll:typeof threadScroll; feedScroll:number; y:number; focused:boolean; hidden:boolean} | null=null
let history:string[]=[]
try {
  const data=JSON.parse(localStorage.getItem('ragebait.scenes.v1') || '[]')
  if(Array.isArray(data)) history=data.filter((v):v is string=>typeof v==='string')
} catch { /* A session-only deck is enough when local storage is unavailable. */ }
function rememberFeed() {
  if(!game.value || tour.value) return
  history=game.value.content.savedHistory
  try {localStorage.setItem('ragebait.scenes.v1',JSON.stringify(history))} catch { /* session history is retained */ }
}
const clockText = (ms: number) => Math.floor(ms / 60000) + '分' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '秒'
const fmt = (n: number) => n.toLocaleString('zh-CN')
const posts = computed(() => game.value?.visibleFeed.map(id => game.value!.posts.find(p => p.id === id)!).filter(Boolean) ?? [])
const recentBan=computed(()=>{
  const g=game.value,ban=g?.current?.lastBan
  return g && ban && g.now-ban.at<5000?ban:null
})
watch(recentBan,ban=>{
  if(ban && !game.value?.warning && !game.value?.ending && !tour.value) sound('removed')
})
const secretProgress=computed(()=>game.value?.current?.secretProgress)
const storedPhoto = computed(() => profile.value?.photo || avatarUrl(profile.value?.avatar ?? 0))
const bossRows=computed(()=>{
  const g=game.value
  if(!g) return []
  if(g.scriptedBosses) {
    return challenges.map(b=>({id:b.id,title:g.bossPosts.get(b.id)?.story.title??b.story.title,threshold:b.threshold,
      post:g.bossPosts.get(b.id),archived:g.bossPosts.get(b.id)?.archived??false,wave:0}))
  }
  const rows:{id:string;title:string;threshold:number;post?:Post;archived:boolean;wave:number}[]=Array.from(g.bossPosts.values()).map(post=>({
    id:String(post.id),title:post.story.title,threshold:post.unlockScore,
    post,archived:post.archived,wave:post.bossWave
  }))
  rows.push({
    id:`upcoming_${g.nextTrendScore}`,
    title:`第 ${g.trendWave+1} 弹随机热搜（高难挑战）`,
    threshold:g.nextTrendScore,
    post:undefined,archived:false,wave:g.trendWave+1
  })
  return rows
})
function canRecoverByTalking(c:Comment) {
  const g=game.value,p=g?.current
  if(!g || !p || g.mood>=100 || g.difficulty!=='easy' || !c.directReply || c.actor?.pro || p.conversationRewarded || g.now<g.conversationAt) return false
  return g.forecast(p,c,'mild').effects.some(e=>e.reason==='聊起来了')
}
function canOpen(c:Comment) {
  const g=game.value,p=g?.current
  if(!g || !p || p.archived || !interactive(c.actor)) return false
  const floor=c.floorId && p.script?.scriptedFloors.find(f=>f.id===c.floorId)
  if(!floor || (!c.answered && (floor.playerChoices.length || floor.allowTopicRedFallback))) return true
  return c.actor.pro ? g.learned.includes(9) || (g.learned.includes(7) && !p.reportUsed) : g.learned.includes(5)
}
const title = computed(() => ({ '': '', reply: target.value?.id===0?'发评论':'选择回复', skills: '技能树', trends: '热搜榜', notes: '通知', mood:'心情明细' }[panel.value]))
const status = { unregistered: '已发布', pending_mod: '本轮待查', pending_next_round: '后续待查', cleared: '已结案', violated: '违规折叠', deleted_by_player: '已删评' }
const float = ref(''), floatId = ref(0)
let floatTimer: ReturnType<typeof setTimeout>
let last = 0, interval: ReturnType<typeof setInterval>
let nativeHidden = false
// Keep the illusion outside the comment, save and moderation data.
const returnLines=new WeakMap<Post,{line:string;opened:boolean}>()
const returnLine=computed(()=>game.value?.current && returnLines.get(game.value.current))
let away:{post:Post;since:number}|null=null
const handles: PluginListenerHandle[] = []
const pageTop = () => window.scrollTo({top: 0, behavior: 'instant'})
const moodCause=useStatFeedback(game,sound)
function tick() {
  const time = performance.now()
  const g = game.value
  const run = tour.value
  if (run || metaPanel.value) {last=time; return}
  if (g && !g.ending) {
    const before=g.now, mood=g.mood, carnival=g.carnival, count=g.current?.comments.length, delivered=g.current?.delivered, scan=g.current?.locked[0], note=g.notes[0]
    g.clock.advance(time-last)
    if(Math.floor(before/1000)!==Math.floor(g.now/1000) || count!==g.current?.comments.length ||
      mood!==g.mood || carnival!==g.carnival || delivered!==g.current?.delivered || scan!==g.current?.locked[0] || note!==g.notes[0] || g.warning || g.ending) {
      if(g.now!==before) changed()
    }
  }
  last = time
}
function syncVisibility() {
  setAudioHidden(document.hidden || nativeHidden)
  tick()
  const g=game.value,p=g?.current
  if (document.hidden || nativeHidden) {
    if(g && !g.ending && !tour.value && !g.clock.pauses.has('hidden') &&
      p?.story.id==='secret_pause' && !p.archived && !returnLines.has(p)) {
      away={post:p,since:performance.now()}
    }
    g?.clock.pauses.add('hidden')
  } else {
    g?.clock.resume('hidden')
    if(away && p===away.post && !g?.ending && !p.archived) {
      const line=returnWhisper(performance.now()-away.since)
      if(line) returnLines.set(p,{line,opened:false})
    }
    away=null
  }
  changed()
}
function start(identity: Profile,difficulty:Difficulty) {
  if(game.value || metaPanel.value || !unlocked(training.value,difficulty)) return
  profile.value = identity
  const saved = saveProfile(identity)
  const g = new Game(crypto.getRandomValues(new Uint32Array(1))[0],undefined,defaultPace,history,identity.interests ?? [],false,
    achieveStore.value.unlocked.map(u=>u.id),difficulty)
  if (!saved) g.notes.unshift('本机未能保存账号，本局可继续游玩。')
  if (document.hidden || nativeHidden) g.clock.pauses.add('hidden')
  last = performance.now()
  game.value = g
  menus = new WeakMap()
  threadScroll=new WeakMap()
  panel.value = ''; target.value = null; float.value = ''; lastRunRank.value = null; metaPanel.value = ''
  feedScroll=0; rememberFeed()
  pageTop()
  if(difficulty==='easy' && training.value.basic==='new') startTour('easy')
}
function restart() {
  if (tour.value) return
  game.value = null; target.value = null; panel.value = ''; metaPanel.value = ''
  interruptedPanel=null; away=null; choices.value=[]; focused.value=false; readoutHidden.value=false
  clearTimeout(floatTimer); float.value=''
  clearTimeout(achieveTimer); achieveToast.value=null
  void nextTick(pageTop)
}
function startTour(mode:Difficulty) {
  const g=game.value
  if (tour.value || panel.value || g?.ending || g?.warning || (mode==='hard' && !training.value.advanced)) return
  closeMeta()
  suspended={game:g,menus,threadScroll,feedScroll,y:window.scrollY,focused:focused.value,hidden:readoutHidden.value}
  g?.clock.pauses.add('tour')
  const run=new GuidedRun(mode)
  tour.value=run
  game.value=run.game
  menus=new WeakMap(); threadScroll=new WeakMap()
  focused.value=false; readoutHidden.value=false; feedScroll=0
  target.value=null; float.value=''
  changed(); void nextTick(pageTop)
}
function endTour(completed:boolean) {
  const run=tour.value, saved=suspended
  if(!run || !saved || (completed && !run.last)) return
  const mode=run.game.difficulty
  finishCourse(training.value,mode,completed)
  saveTraining(training.value)
  const g=saved.game
  tour.value=null; suspended=null; game.value=g
  if(g) {
    g.clock.resume('tour')
    if(document.hidden || nativeHidden) g.clock.pauses.add('hidden'); else g.clock.resume('hidden')
  } else if(completed) difficulty.value=mode
  menus=saved.menus; threadScroll=saved.threadScroll; feedScroll=saved.feedScroll
  focused.value=saved.focused; readoutHidden.value=saved.hidden
  panel.value=''; target.value=null; float.value=''
  last=performance.now()
  void nextTick(()=>{scrollAnchor=saved.y;window.scrollTo({top:saved.y,behavior:'instant'})})
}
function tourAnswer(index:number) {
  tour.value?.answer(index)
  changed()
}
function tourNext() {
  const run = tour.value
  if (!run) return
  if (run.last) { endTour(true); return }
  run.next(); changed()
}
function enter(p: Post) {
  if (blocked('enter', p.id)) return
  tick()
  const top=window.scrollY
  game.value?.enter(p)
  if(game.value?.current!==p) return
  feedScroll=top; changed()
  void nextTick(()=>{scrollAnchor=threadScroll.get(p)??0;readoutHidden.value=false;window.scrollTo({top:scrollAnchor,behavior:'instant'})})
}
function leave() {
  if (blocked('back')) return
  tick()
  if(game.value?.current) threadScroll.set(game.value.current,window.scrollY)
  game.value?.leave()
  if(game.value?.current) return
  changed(); rememberFeed(); void nextTick(()=>window.scrollTo({top:feedScroll,behavior:'instant'}))
}
function refresh() {
  tick()
  const g=game.value
  if(!g || tour.value || g.paused || g.current || g.now<g.refreshAt) return
  g.refresh(); changed(); rememberFeed(); sound('refresh');feedScroll=0;void nextTick(pageTop)
}
function openPanel(which: Panel, c: Comment | null = null) {
  if (tour.value) {
    const action = which === 'reply' ? 'reply' : which === 'skills' ? 'skills' : which==='mood'?'mood':'panel'
    if (game.value?.paused || blocked(action, c?.id)) return
  }
  tick()
  const g = game.value
  if(g?.warning && !g.ending && !tour.value) {
    interruptedPanel={game:g,post:g.current,which,floor:c}
    return
  }
  if (!g || g.paused || (which === 'reply' && (!c || (c!==g.current?.composer && !interactive(c.actor)) || g.current?.archived))) return
  panel.value = which; target.value = c
  if(which==='reply' && g.current && c) {
    const whisper=returnLines.get(g.current)
    if(c===g.current.composer && whisper) whisper.opened=true
    const signature=g.available.join(',')+'-'+Boolean(c.answered)+'-'+(!c.id && g.current.hasDiversion)
    let menu=menus.get(c)
    if(menu?.signature!==signature) {
      menu={signature,options:g.choices(c)}
      menus.set(c,menu)
    }
    choices.value=menu.options
  }
  if (which === 'reply' || which === 'skills' || which === 'mood') g.clock.pauses.add(which)
  changed()
}
// 玩家主动关闭：教学局里先过一遍放行规则。发送、举报等内部收起面板走 closePanel。
function close() {
  const g = game.value
  if (blocked(g?.warning && !g.ending ? 'ack' : 'close')) return
  closePanel()
}
function closePanel() {
  tick()
  const g = game.value
  if (g?.warning && !g.ending) {
    g.acknowledge();changed()
    const intent=interruptedPanel;interruptedPanel=null
    if(intent?.game===g && intent.post===g.current && !panel.value && !g.paused) openPanel(intent.which,intent.floor)
    return
  }
  const old = panel.value
  panel.value = ''; target.value = null
  if (old) g?.clock.resume(old)
  changed()
}
function send(tier: Tier, text: string) {
  const g = game.value, c = target.value
  if (!g?.current || !c || panel.value !== 'reply' || !g.available.includes(tier)) return
  const breaks = g.breaks
  if(!choices.value.some(o=>o.tier===tier && o.text===text)) return
  const preview=g.forecast(g.current,c,tier,text)
  if (blocked('send', tier)) return
  closePanel()
  if (!g.reply(c, tier, text,choices.value)) return
  const sent=g.current.comments.slice().reverse().find(f=>f.author!=='npc')
  if(sent && (!tour.value || c.id===0)) void nextTick(()=>jumpFloor(sent.id))
  menus.delete(c)
  changed()
  const event=preview.completes?'完成讨论 · 历练 +1':preview.counter?'逆风开麦':preview.flood?'刷屏受查':preview.deescalate?'降调解围':preview.catchOn?'接热度 ×1.5':g.breaks>breaks?'对方破防':'已发布'
  float.value = event+' · +'+fmt(preview.points)+' 分'; floatId.value++
  clearTimeout(floatTimer); floatTimer = setTimeout(() => { float.value = '' }, 2100)
  if(!g.warning && !g.ending) sound(preview.flood?'flagged':preview.deescalate?'cool':preview.catchOn?'catch':g.breaks>breaks?'break':'send')
}
function report() { if (blocked('report')) return; const c = target.value; closePanel(); if (c) game.value?.report(c); changed() }
function retreat() {
  if(panel.value!=='reply' || game.value?.warning) return
  closePanel(); leave()
}
function useOnTarget(action:'block'|'message') { const c=target.value; closePanel(); if(c) game.value?.[action](c); changed() }
function openBoss(p:Post) { if(blocked('enter', p.id)) return; if(panel.value) closePanel(); enter(p) }
const seconds=(deadline:number)=>Math.max(0,Math.ceil((deadline-(game.value?.now??0))/1000))
function ownAction(action:'remove'|'promote',c:Comment) {tick(); game.value?.[action](c); changed()}
function buy(id:number) { if(blocked('learn', id)) return; if(game.value?.buy(id)) { sound('purchase'); changed() } }
function quoteText(c?:Comment) {
  if(!c || c.status==='deleted_by_player') return '原评论已删除'
  if(c.status==='violated') return '原评论因违规被折叠'
  return c.text
}
function authorName(c?:Comment) { return c?.actor?.name || (c?.author==='alt'?'临时小号':profile.value?.name || '练习账号') }
function npcGrade(tier:Tier) { return npcTierMeta[tier as NpcTier]?.label ?? '吃瓜路人' }
function back() {
  if (launching.value) { enterApp(); return true }
  if (metaPanel.value) { closeMeta(); return true }
  if (game.value?.warning || panel.value) { close(); return true }
  if (game.value?.current && !game.value.ending) { leave(); return true }
  if (game.value && !game.value.ending && !tour.value) { openMeta('quit'); return true }
  return false
}
function keydown(e: KeyboardEvent) { if (e.key === 'Escape' && back()) e.preventDefault() }
watch(() => game.value?.warning, warning => { if (warning) sound('warning') })
watch(pressure,(level,old)=>{if(level===2 && old<2 && !game.value?.warning && !game.value?.ending) sound('danger')})
watch(()=>game.value?.current?.delivered,(n,old)=>{if(n && old!==undefined && n>old && !game.value?.warning) sound('incoming')})
watch(() => game.value?.current?.scanAt ? game.value.current.id : 0, id => { if(id && !game.value?.warning) sound('scan') })
watch(() => game.value?.ending, async ending => {
  if (ending) {
    sound(ending==='banned'?'ban':'signoff');panel.value = ''; target.value = null; metaPanel.value = ''
    if (game.value && !tour.value && recordedGame !== game.value) {
      recordedGame = game.value
      achieveStore.value.totalRuns++
      syncAchievements(game.value)
      saveAchievements(achieveStore.value)
      const res = recordLeaderboardRun({
        name: profile.value?.name || '匿名路人',
        handle: profile.value?.handle || 'anonymous',
        avatar: profile.value?.avatar ?? 0,
        photo: profile.value?.photo,
        difficulty: game.value.difficulty,
        score: game.value.finalScore,
        rankName: rank.value.rank.name,
        ending,
        durationMs: game.value.now,
        bestReply: game.value.bestReply,
      })
      lastRunRank.value = { placement: res.placement, isPersonalBest: res.isPersonalBest }
      leaderRev.value++
    }
    await nextTick(); pageTop()
  }
})
onMounted(async () => {
  last = performance.now()
  interval = setInterval(tick, 200)
  setAudioHidden(document.hidden)
  window.addEventListener('click',enableSound,true)
  window.addEventListener('keydown',enableSound,true)
  document.addEventListener('visibilitychange', syncVisibility)
  window.addEventListener('keydown', keydown)
  window.addEventListener('scroll',scrollRoom,{passive:true})
  if (Capacitor.isNativePlatform()) {
    handles.push(await NativeApp.addListener('appStateChange', state => { nativeHidden = !state.isActive; syncVisibility() }))
    handles.push(await NativeApp.addListener('backButton', () => { if (!back()) void NativeApp.minimizeApp() }))
  }
})
onUnmounted(() => {
  window.removeEventListener('click',enableSound,true)
  window.removeEventListener('keydown',enableSound,true)
  setAudioHidden(true)
  clearInterval(interval); clearTimeout(floatTimer); clearTimeout(achieveTimer); cancelAnimationFrame(scrollRaf)
  document.removeEventListener('visibilitychange', syncVisibility); window.removeEventListener('keydown', keydown)
  window.removeEventListener('scroll',scrollRoom)
  handles.forEach(h => { void h.remove() })
})
</script>
<template>
  <LaunchScreen v-if="launching" @done="enterApp"/>
  <template v-else>
  <header class="mast"><div class="mast-inner"><div class="wordmark"><img class="logomark" src="/maestro.svg" alt=""><strong>带节奏大师</strong><small>RAGEBAIT MAESTRO</small></div>
    <div class="mast-actions"><button class="sound" title="成就系统" @click="openMeta('achievements')"><Award :size="18"/><span>成就</span></button><button class="sound" title="排行榜" @click="openMeta('leaderboard')"><Trophy :size="18"/><span>排行榜</span></button><button v-if="!game?.ending && !tour" class="sound" @click="openMeta('courses')">新手教程</button>
      <button class="sound" title="设置" aria-label="设置" :disabled="!!tour" @click="openMeta('settings')"><component :is="audioSettings.muted ? VolumeX : Settings" :size="18"/><span>设置</span></button>
    </div></div></header>
  <div v-if="!game || (tour && !suspended?.game)" v-show="!game">
    <AccountPage :previous="profile" :training="training" :difficulty="difficulty" @select="selectMode" @start="start"/>
  </div>
  <main v-if="game?.ending" class="result">
    <div class="ink-rule"><span></span> 本局结算</div>
    <component :is="game.ending==='retired' ? LogOut : game.ending==='banned' ? ShieldAlert : Radio" class="result-icon" :size="42"/>
    <h1>{{ game.ending==='retired' ? '主动收工' : game.ending==='banned' ? '账号永久封禁' : '卸载退网' }}</h1>
    <p v-if="game.ending==='retired'" class="lead">今天就聊到这儿。本局按退出时的积分结算。</p>
    <p v-else class="lead">{{ game.ending==='burnout' ? '心情耗尽，今天的评论区就到这里。' : game.marks>=3 ? '累计三次警告标记，账号已封禁。' : '狂欢值达到 100，账号已封禁。' }}</p>
    <p v-if="game.ending==='banned' && game.warning" class="warn-text final-warning">{{game.warning}}</p>
    <div class="result-score"><span>{{game.mode.name}} · 最终积分</span><strong>{{fmt(game.finalScore)}}</strong><b>{{rank.rank.name}}</b>
      <small>{{rank.next?'距「'+rank.next.name+'」还差 '+fmt(rank.next.min-game.finalScore)+' 分':'已达到最高称号'}}</small></div>
    <dl class="numbers score-breakdown"><div><dt>发言得分</dt><dd>{{fmt(game.score)}}</dd></div><div><dt>计分存活 {{Math.floor(game.survivalMs/1000)}} 秒</dt><dd>+{{fmt(game.survivalBonus)}}</dd></div></dl>
    <dl class="numbers"><div><dt>实际游玩</dt><dd>{{clockText(game.clock.realPlayMs)}}</dd></div><div><dt>有效游戏时间</dt><dd>{{clockText(game.now)}}</dd></div><div><dt>首次购技</dt><dd>{{game.firstBuyMs===null ? '未购买' : clockText(game.firstBuyMs)}}</dd></div><div><dt>已结案净分</dt><dd>{{fmt(game.settledScore)}}</dd></div></dl>
    <dl class="numbers"><div><dt>首次热搜</dt><dd>{{game.firstBossMs===null?'未解锁':clockText(game.firstBossMs)}}</dd></div><div><dt>免查净分占比</dt><dd>{{game.settledScore?Math.round(100*game.exemptNet/game.settledScore):0}}%</dd></div><div><dt>破防路人</dt><dd>{{game.brokenActors.size}} 人</dd></div><div><dt>逼疯串子</dt><dd>{{game.provokedActors.size}} 人</dd></div></dl>
    <blockquote v-if="game.bestReply"><b>最爆神评 · {{fmt(game.bestReply.net)}} 分</b><p>{{game.bestReply.text}}</p></blockquote>
    <p v-if="lastRunRank" class="muted" style="margin-bottom:12px">本局已计入排行榜：全网第 <b>{{lastRunRank.placement}}</b> 名<span v-if="lastRunRank.isPersonalBest"> · 刷新个人最高分！</span></p>
    <div class="result-actions"><button class="primary" @click="restart">再来一局 <ArrowRight :size="16"/></button><button class="outline" @click="openMeta('leaderboard')"><Trophy :size="15"/> 查看排行榜</button><button class="outline" @click="openMeta('achievements')"><Award :size="15"/> 成就进度</button></div>
    <AuditLog title="查看结算日志" :seed="game.seed" :lines="game.audit" :count="game.audit.length"/>
  </main>
  <div v-else-if="game" class="shell" :class="{red:game.red,guided:!!tour}" :data-pressure="pressure">
    <aside class="sidebar">
      <div class="ink-rule"><span></span> 导航</div>
      <nav><button :class="{active:!panel}" @click="game.current ? leave() : pageTop()"><House/> 信息流</button><button :class="{active:panel==='trends'}" @click="openPanel('trends')"><TrendingUp/> 热搜榜</button>
        <button :class="{active:panel==='skills'}" data-tour="nav-skills" @click="openPanel('skills')"><GitFork/> 技能树</button><button :class="{active:panel==='notes'}" @click="openPanel('notes')"><Bell/> 通知 <i v-if="game.notes.length" class="count">{{game.notes.length}}</i></button>
        <button v-if="!tour" class="quit-run" @click="openMeta('quit')"><LogOut/> 退出本局</button>
      </nav>
      <div class="account-box" data-tour="status"><div class="byline"><img :src="storedPhoto" alt=""><div><strong>{{profile?.name || '练习账号'}}</strong><small>@{{profile?.handle || 'practice'}}</small></div></div>
        <button data-tour="heart" class="meter-label mood-link" title="心情明细" aria-label="心情明细" @click="openPanel('mood')"><span><Heart/> 心情 <ChevronRight/></span><b>{{game.mood}}<StatChange stat="mood"/></b></button><meter min="0" max="100" :value="game.mood"></meter>
        <div data-tour="fire" class="meter-label"><span><Flame/> 狂欢值</span><b>{{game.carnival}}<StatChange stat="carnival"/></b></div><meter class="risk" min="0" max="100" :value="game.carnival"></meter>
        <div data-tour="shield" class="stat-row"><span><ShieldAlert/> 警告标记</span><b>{{game.marks}} / 3<StatChange stat="marks"/></b></div>
        <div class="stat-row" data-tour="score"><span><Zap/> 预计总分</span><b>{{fmt(game.finalScore)}}<StatChange stat="score"/></b></div><div class="stat-row"><span><GitFork/> 历练</span><b>{{game.practice}}<StatChange stat="practice"/></b></div>
        <div class="stat-row" data-tour="coins"><span><Coins/> 乐子币</span><b>{{fmt(game.coins)}}<StatChange stat="coins"/></b></div>
      </div>
    </aside>
    <div class="mobile-status" data-tour="status">
      <span class="identity"><UserRound/>{{game.alt?'小号':'大号'}}</span>
      <button data-tour="heart" class="mood-link" aria-label="心情明细" @click="openPanel('mood')"><Heart/>{{game.mood}}<StatChange stat="mood"/></button>
      <span data-tour="fire" title="狂欢值"><Flame/>{{game.carnival}}<StatChange stat="carnival"/></span>
      <span data-tour="shield" title="警告标记"><ShieldAlert/>{{game.marks}}/3<StatChange stat="marks"/></span>
      <span data-tour="score" title="预计总分"><Zap/>{{fmt(game.finalScore)}}<StatChange stat="score"/></span>
      <span data-tour="coins" title="乐子币"><Coins/>{{fmt(game.coins)}}<StatChange stat="coins"/></span>
    </div>
    <main class="stream">
      <div v-if="game.alt" class="alt-strip"><UserRound :size="16"/> 小号模式 <b>{{Math.ceil((game.altUntil-game.now)/1000)}} 秒</b></div>
      <template v-if="!game.current">
        <div class="stream-heading"><div><div class="ink-rule"><span></span> 首页 · {{game.mode.name}}</div><h1>信息流</h1></div>
          <button class="outline" :disabled="game.now<game.refreshAt" @click="refresh"><RefreshCw :size="15"/>{{game.now<game.refreshAt ? Math.ceil((game.refreshAt-game.now)/1000)+' 秒' : '刷新'}}</button></div>
        <div class="pending"><ShieldCheck :size="16"/> 后台待查 {{game.backgroundCount}} 条 <span>来自 {{game.background.length}} 个帖子</span></div>
        <p v-if="game.attention" data-tour="attention" class="strategy-readout">账号关注 {{game.attention}} / 4<span v-if="showForecast"> · 在主页连续休息 30 秒可降一级。</span></p>
        <p v-if="game.readingGrace" class="strategy-readout">阅读时间还剩 {{Math.ceil(game.readingGrace/1000)}} 秒，发言后开始消耗心情。</p>
        <p v-else-if="game.exposure" class="strategy-readout">热搜曝光 {{game.exposure}} / 3 · 当前主页每 {{game.moodInterval/1000}} 秒消耗 1 心情。</p>
        <section v-if="game.recent.length" class="recent-threads" aria-label="最近讨论"><h2>继续对线</h2>
          <button v-for="p in game.recent" :key="p.id" :data-tour="p===tour?.room?'recent-room':undefined" @click="enter(p)"><MessageCircle :size="15"/><span>{{p.story.title}}</span><small>{{p.pending()?'待查 '+p.pending():'共 '+p.comments.length+' 楼'}}</small><ChevronRight :size="14"/></button>
        </section>
        <article v-for="post in posts" :key="post.id" class="post" :class="{'secret-post':post.story.secret}" :data-tour="post===tour?.room?'room-post':post.boss?'boss-post':undefined">
          <div class="byline"><img :src="avatarUrl(post.avatar)" alt="" loading="lazy" decoding="async"><div><strong>{{post.story.name}}</strong><small>@{{post.story.handle}}</small></div>
            <em v-if="post.story.secret" class="topic secret-tag"><Sparkles :size="13"/>{{post.story.topic}}</em>
            <em v-else class="topic">{{post.boss?'置顶热搜':post.story.topic}}</em></div>
          <h2><button @click="enter(post)">{{post.story.title}}</button></h2><p v-if="!post.story.short">{{post.story.intro}}</p>
          <button v-if="post.story.image" class="image-link" :aria-label="'查看帖子：'+post.story.title" @click="enter(post)"><img :src="'./'+post.story.image" :alt="post.story.imageAlt" loading="lazy" decoding="async"></button>
          <footer><span><Flame/> {{post.heat}} 热度 · {{post.story.secret?'彩蛋挑战':post.boss?'热搜挑战':post.discussion.play.name}}</span><button @click="enter(post)"><MessageCircle/> {{post.story.secret && post.visited?'继续挑战':'进入讨论'}} <ArrowRight/></button></footer>
        </article>
      </template>
      <div v-if="!game.current" class="feed-end"><button class="outline" :disabled="!!tour || game.now<game.refreshAt" @click="refresh"><RefreshCw :size="15"/>{{game.now<game.refreshAt ? Math.ceil((game.refreshAt-game.now)/1000)+' 秒后换一批' : '换一批帖子'}}</button></div>
      <template v-else>
        <div class="room-toolbar">
        <div class="thread-tools"><button data-tour="back" @click="leave"><ArrowLeft/> 返回 <small>待查 {{game.current.pending()}}{{showForecast && game.exitPlan(game.current).review?' · 撤帖复核':''}}</small></button><span>串度 <b>{{game.current.chaos}}<StatChange stat="chaos"/></b> · {{game.current.scanAt?'巡逻中':'未巡逻'}}</span>
          <button class="focus-view" :disabled="!!tour" :aria-pressed="focused" title="切换围观楼层显示" @click="focused=!focused"><ListFilter/>只看对线</button></div>
        <div class="room-readout" :class="{retracted:readoutHidden && tour?.step.id!=='readout'}" aria-label="帖子现场">
          <div><span><Flame/>热度</span><b>{{heatLabel(game.current.heat)}} · {{game.current.heat}}<StatChange stat="heat"/></b><progress aria-label="热度" :value="game.current.heat" max="100"/></div>
          <div><span><Thermometer/>攻击性</span><b>{{angerLabel(game.current.anger)}} · {{game.current.anger}}<StatChange stat="anger"/></b><progress aria-label="攻击性" :value="game.current.anger" max="100"/></div>
        </div>
        <div v-if="game.current.scanAt || recentBan" class="scan-banner">
          <Eye :size="16"/><span v-if="game.current.scanAt">管理员正查 #{{game.current.locked[0]?.id}}</span>
          <span v-if="recentBan" :key="recentBan.id" class="patrol-ban" role="status">#{{recentBan.id}} {{recentBan.name}} 已封禁</span>
        </div>
        </div>
        <section class="strategy-readout" aria-label="讨论进度与账号关注">
          <div v-if="!game.current.boss" data-tour="goal"><b>{{game.current.discussion.play.name}} · {{game.current.discussion.progress}}/3</b>
            <span v-if="showForecast || game.current.discussion.done">{{game.current.discussion.done?'已完成':tour || game.difficulty==='easy'?'每步换个人：'+game.current.discussion.route:game.current.discussion.play.context}}</span></div>
          <small>{{exitHint}}</small>
          <small data-tour="watch" v-if="!game.current.boss && !game.current.observed && game.current.spokeAt!==null && game.difficulty!=='hard'">
            守楼 · 已回 {{Math.min(2,game.current.visitSpeakers.size)}}/2 人 · {{game.current.visitListened?'已用温和试探':'未用温和试探'}} · {{Math.min(18,Math.floor((game.current.time-game.current.spokeAt)/1000))}}/18 秒
            <span>{{game.exitPlan(game.current).observed?'已达成，离帖时心情 +5':'达成后离帖，心情 +5'}}</span>
          </small>
          <small v-if="game.readingGrace">阅读时间 {{Math.ceil(game.readingGrace/1000)}} 秒 · 首次发言后开始消耗心情</small>
          <small v-else-if="game.exposure">热搜曝光 {{game.exposure}} / 3 · 当前在帖每 {{game.moodInterval/1000}} 秒消耗 1 心情。</small>
        </section>
        <header class="thread-head"><span class="topic" :class="{'secret-tag':game.current.story.secret}">{{game.current.story.topic}}</span><h1 v-if="!game.current.story.short || game.current.story.secret">{{game.current.story.title}}</h1><b v-else>{{game.current.story.name}}</b>
          <p class="thread-attribution">@{{game.current.story.handle}} · {{game.current.story.secret?'帖子 #???':'帖子 #'+game.current.id}}</p>
          <img v-if="game.current.story.image" :src="'./'+game.current.story.image" :alt="game.current.story.imageAlt">
          <p v-if="returnLine" class="return-whisper" role="status"><b>楼主补充</b>{{returnLine.line}}<template v-if="returnLine.opened || game.current.archived"> 它说：「{{unsentWhisper}}」</template></p>
        </header>
        <div v-if="game.current.story.secret && secretProgress" class="boss-progress secret-progress">
          <Sparkles :size="16"/><b>{{game.current.archived?'彩蛋已通关':'彩蛋挑战'}}</b>
          <span>正题净分 {{fmt(secretProgress.score)}} / {{fmt(game.current.bossGoal)}}</span>
          <span>{{game.current.story.secret.objective}} {{secretProgress.progress}} / {{game.current.story.secret.count}}</span>
          <small>只计已结案的正题发言，违规、删评和刷屏不计。</small>
          <p v-if="game.current.archived">{{game.current.story.secret.epilogue}}</p>
        </div>
        <div v-else-if="game.current.boss" class="boss-progress"><Flame :size="16"/><b>{{game.current.archived?'已通关':game.current.bossWave?`热搜第 ${game.current.bossWave} 弹`:'热搜挑战'}}</b><span>净分 {{fmt(game.current.net)}} / {{fmt(game.current.bossGoal)}} · 场内串子 {{game.current.actors.filter(a=>a.pro && interactive(a)).length}} 人 · 达标回 {{game.current.scoreClearMood}} 心情，清场回 {{game.current.rivalClearMood}}</span></div>
        <div class="comment-title"><h2>讨论</h2><span>{{game.current.comments.length}} 条</span>
          <button v-if="game.learned.includes(1)" class="outline" :disabled="game.current.altBanned || !!game.altUntil || game.now<game.altCd" @click="tick(); game.switchAlt(); changed()"><UserRound :size="14"/>{{game.current.altBanned?'本帖小号已封':game.alt?'小号中':game.now<game.altCd ? '冷却 '+Math.ceil((game.altCd-game.now)/1000)+'s' : '切换小号'}}</button></div>
        <button v-if="game.current.followupFloor && !game.current.followedUp && interactive(game.current.followupFloor.actor)" class="followup-link" @click="openPanel('reply',game.current.followupFloor)"><MessageCircle :size="16"/>{{game.current.followupFloor.actor.name}} 追评了你 · 回复 #{{game.current.followupFloor.id}}<ChevronRight :size="15"/></button>
        <article v-for="c in threadFloors" :key="game.current.id+'-'+c.id" class="comment" :data-floor="c.id" :data-root="c.root" :data-depth="c.depth" tabindex="-1" :class="{scanning:game.current.locked[0]?.id===c.id, own:!c.actor, ambient:c.ambient, folded:c.status==='violated'}">
          <button v-if="c.actor" class="avatar-button" :aria-label="'回应 '+c.actor.name" :disabled="!canOpen(c)" @click="openPanel('reply',c)"><img :src="avatarUrl(c.actor.avatar)" alt="" loading="lazy" decoding="async" :class="{gray:c.actor.banned}"></button>
          <span v-else-if="c.author==='alt'" class="anon"><UserRound/></span><img v-else class="comment-avatar" :src="storedPhoto" alt="">
          <div class="comment-body"><div class="comment-by"><strong :class="{banned:c.actor?.banned}">{{ c.actor?.name || (c.author==='alt'?'临时小号':profile?.name || '练习账号') }}</strong><span v-if="c.actor?.banned" class="npc-grade pro">已封禁</span><b v-if="!c.actor" class="me">你</b><span v-else-if="(c.id>1 || c.actor.pro) && !c.actor?.banned" class="npc-grade" :class="c.actor?.pro ? 'pro' : c.tier">{{ c.actor?.pro ? '职业串子' : npcGrade(c.tier) }}</span><small>#{{c.id}}</small></div>
            <div v-if="c.parent" class="reply-context">
              <button @click="jumpFloor(c.parent)">回复 @{{authorName(game.current.comments[c.parent-1])}} · #{{c.parent}}</button>
              <button v-if="c.root && c.root!==c.parent" @click="jumpFloor(c.root)" title="回到这串对话的第一楼"><GitFork :size="13"/> #{{c.root}} · 第 {{c.depth}} 层</button>
              <button class="reply-quote" @click="jumpFloor(c.parent)" :title="'回到 #'+c.parent+' 楼'"><span>{{quoteText(game.current.comments[c.parent-1])}}</span></button>
            </div>
            <details v-if="c.status==='violated'"><summary>该回复因违规被折叠</summary><p>{{c.text}}</p></details><p v-else-if="c.status==='deleted_by_player'" class="muted">你已删除这条回复</p><p v-else>{{c.text}}</p>
            <span v-if="c.actor?.blocked" class="warn-text">已拉黑</span><span v-if="c.actor?.marked" class="warn-text">已被标记</span><span v-if="c.actor?.healed && !c.actor.banned" class="muted">已免疫阴阳</span>
            <button v-if="canOpen(c)" class="reply-link" @click="openPanel('reply',c)"><MessageCircle :size="14"/> {{c.answered?'查看互动':'回复'}}<span v-if="canRecoverByTalking(c)" class="healing-link"><Heart :size="12"/> 接话恢复心情</span></button><small v-else-if="!c.actor">{{status[c.status]}} · {{c.flood?'刷屏优先审查 · ':''}}原始积分 {{c.points}}</small>
            <div v-if="!c.actor && !c.settled && !game.current.archived" class="skill-actions">
              <button v-if="game.learned.includes(2)" class="outline" :disabled="seconds(game.deleteAt)>0" @click="ownAction('remove',c)">删评跑路 {{seconds(game.deleteAt)?seconds(game.deleteAt)+'s':''}}</button>
              <button v-if="game.learned.includes(8) && c.tier==='mild' && c.status==='pending_mod'" class="outline" :disabled="game.current.promoted || game.coins<80" @click="ownAction('promote',c)">控评 · 80 币</button>
            </div>
            <small v-if="c.receipt" class="floor-receipt">{{c.receipt}}</small>
            <details v-if="c.bursts.length" class="burst-detail"><summary>{{game.current.comments[c.parent-1]?.actor?.name}} 破防 · {{c.bursts.length}} 条连回</summary>
              <div class="bursts"><span v-for="(line,n) in c.bursts" :key="n">{{line}}</span></div></details>
          </div>
        </article>
      </template>
    </main>
    <div v-if="game.current && (!tour || tour.showComposer) && !game.current.archived && !game.current.script" class="compose-dock">
      <button type="button" class="compose" aria-label="发评论" aria-haspopup="dialog" @click="openPanel('reply',game.current.composer)">
        <UserRound v-if="game.alt" class="alt-avatar" :size="34"/><img v-else :src="storedPhoto" alt="">
        <span>{{returnLine && !returnLine.opened ? unsentWhisper : game.alt?'用小号说点什么…':'说点什么…'}}<PenLine :size="17"/></span>
      </button>
    </div>
    <aside class="rail"><div class="ink-rule"><span></span> {{game.current?'帖内动态':'热搜榜'}}</div>
      <template v-if="game.current"><h2><Activity/> 现场数据</h2><dl class="numbers"><div><dt>热度</dt><dd>{{game.current.heat}}</dd></div><div><dt>攻击性</dt><dd>{{game.current.anger}}</dd></div><div><dt>本帖串度</dt><dd>{{game.current.chaos}}</dd></div><div><dt>巡逻状态</dt><dd>{{game.current.scanAt?'扫描中':'未入场'}}</dd></div></dl></template>
      <template v-else><h2><TrendingUp/> 热搜挑战</h2><BossBoard :rows="bossRows" :inside="!!game.current" @enter="openBoss"/></template>
      <div class="guide"><h3><Radio :size="16"/> 局内指南</h3><p>点红心查看恢复方法。连续强攻会招来优先审查。回主页能降狂欢值，已登记的楼层继续受查。</p><p>正常发言后 15 秒内，每存活 1 个有效秒，战报加 3 分。窗口可续，刷屏会中断计时。</p></div>
      <AuditLog title="结算日志" :seed="game.seed" :lines="game.audit" :count="game.audit.length"/></aside>
    <nav class="bottom-nav"><button :class="{active:!panel}" aria-label="信息流" @click="game.current ? leave() : pageTop()"><House/>信息流</button><button :class="{active:panel==='trends'}" @click="openPanel('trends')"><TrendingUp/>热搜</button><button :class="{active:panel==='skills'}" data-tour="nav-skills" @click="openPanel('skills')"><GitFork/>技能树</button><button :class="{active:panel==='notes'}" @click="openPanel('notes')"><Bell/>通知</button>
      <button v-if="!tour" class="quit-run" aria-label="退出本局" @click="openMeta('quit')"><LogOut/>退出</button>
    </nav>
    <div v-if="float" :key="floatId" class="score-pop" role="status">{{float}}</div>
    <div v-if="moodCause && !panel && !game.warning" class="live-note mood-cause" role="status" :key="moodCause"><Heart :size="15"/> {{moodCause}}</div>
    <div v-else-if="game.notes[0] && !panel && !game.warning" class="live-note" :key="game.notes[0]"><Bell :size="13"/>{{game.notes[0]}}</div>
    <Drawer v-if="game.warning" key="warning" title="账号警告" warning @close="close"><div class="warning-icon"><ShieldAlert/></div><h3>您的账号因违反社区准则已被警告（{{game.marks}}/3）</h3><p>{{game.warning}}</p><button class="primary" @click="close">知道了</button></Drawer>
    <Drawer v-else-if="panel" :key="panel" :title="title" :wide="panel==='skills'" @close="close">
      <template v-if="panel==='reply' && target && game.current"><blockquote><b>{{target.id===0?game.current.story.name:target.actor?.name}} <span v-if="target.actor && target.id>1" class="npc-grade" :class="target.actor.pro ? 'pro' : target.tier">{{ target.actor.pro ? '职业串子' : npcGrade(target.tier) }}</span></b><p>{{target.text}}</p></blockquote>
        <div v-if="game.red" class="red-lock"><LockKeyhole :size="16"/> 红温中 · {{game.difficulty==='easy'?'仍可用温和试探':'只能强攻'}}</div>
        <small v-if="!choices.length">这一层的剧情已结束，可以回复其他楼层。</small>
        <div class="skill-actions">
          <button v-if="target.actor?.pro && game.learned.includes(9)" class="outline" :disabled="seconds(game.blockAt)>0" @click="useOnTarget('block')">一键拉黑 {{seconds(game.blockAt)?seconds(game.blockAt)+'s':''}}</button>
          <button v-if="target.actor && !target.actor.pro && game.learned.includes(5)" class="outline" :disabled="!!target.actor.primed || seconds(game.messageAt)>0" @click="useOnTarget('message')">{{target.actor.primed?'已私信点名':'私信破防 · 狂欢值 +8'}} {{seconds(game.messageAt)?seconds(game.messageAt)+'s':''}}</button>
        </div>
        <template v-if="showForecast">
        <small class="patrol-note" v-if="choices.length">{{game.current.scanAt?'巡逻中，管理员优先查举报与刷屏。':game.now<game.firstPatrol?'还有 '+seconds(game.firstPatrol)+' 秒开始自然巡逻，举报或刷屏会提前触发。':'当前全帖自然巡逻率约 '+(game.patrolChance(game.current)*100).toFixed(1)+'% / 秒。'}}</small>
        <small v-if="replyOptions.some(o=>o.flood)" class="warn-text">本帖强攻过密。关掉选项后，距强攻恢复正常收益还需 {{Math.ceil(game.current.strongCooldown(game.now)/1000)}} 个有效秒。</small>
        <small v-if="game.recoverAt>game.now">靠破防或阴阳恢复心情还需 {{seconds(game.recoverAt)}} 秒，追评和热搜奖励仍可触发。</small>
        <small class="reward-key" v-if="choices.length">{{game.difficulty==='easy'?'已暂停 · 热度越高，发言得分越多':'已暂停 · 发言得多少分，就有多少乐子币'}}</small>
        </template>
        <small v-else-if="choices.length" class="reward-key">已暂停 · 狂欢值 {{game.carnival}} / 100</small>
        <button v-for="({tier,text,risk,review,flood,points,moodDelta,effects,fracture,breakGain,ping,heatDelta,angerDelta},i) in replyOptions" :key="tier+'-'+text" :data-tier="tier" class="choice" :class="{fatal:showForecast && game.carnival+risk>=100}" @click="send(tier,text)">
          <b>{{target.id===0 && i>=game.available.length?'硬拐':tiers[tier].label}}</b><span v-if="showForecast" class="reply-score">+{{fmt(points)}} 分</span><span v-if="game.difficulty==='easy'" class="reply-coins">+{{fmt(points)}} 乐子币</span><strong>{{text}}</strong>
          <template v-if="showForecast">
          <small v-if="effects.length" :class="moodDelta<0?'reply-loss':'reply-gain'">{{effects.map(e=>e.reason).join('、')}} · 心情 {{signed(moodDelta)}}</small>
          <small v-if="fracture && breakGain" class="reply-gain">{{Math.round(fracture*100)}}% 机会让路人破防，心情 +{{breakGain}}</small>
          <small>狂欢值 {{signed(risk)}} · 被查时违规 {{Math.round(review*100)}}%</small>
          <small v-if="game.difficulty==='easy'" class="reply-atmosphere">热度 {{signed(heatDelta)}} · 攻击性 {{signed(angerDelta)}} · 串子有机会时点名率 {{Math.round(ping*100)}}%</small>
          <small v-if="flood" class="warn-text">刷屏优先审查 · {{flood===2?'本句零收益':'仅计基础收益的一半'}} · 生存计时中断</small>
          <em v-if="game.carnival+risk>=100">发送即满 100 狂欢值，将封号</em>
          </template><ChevronRight :size="15"/>
        </button>
        <button v-if="target.actor?.pro && game.learned.includes(7)" data-tour="report" class="outline" :disabled="game.current.reportUsed" @click="report"><Flag :size="15"/> {{game.current.reportUsed?'本帖已举报':seconds(game.reportRewardAt)?'反手举报 · 恢复冷却 '+seconds(game.reportRewardAt)+' 秒':'反手举报 · 在场封禁回 12'}}</button>
        <div v-if="highRisk" class="retreat"><span v-if="showForecast"><Flame :size="15"/> 当前狂欢值 <b>{{game.carnival}} / 100</b></span><small>{{exitHint}}<template v-if="showForecast && (game.current.pending() || game.backgroundCount || game.exitPlan(game.current).review)"> · 回主页后仍会查旧发言，警告标记也会增加狂欢值。</template></small><button class="outline" @click="retreat"><ArrowLeft :size="14"/>返回主页</button></div>
      </template>
      <SkillTree v-else-if="panel==='skills'" :coins="game.coins" :learned="game.learned" :practice="game.practice" :focus="tour?.step.skill" @buy="buy"/>
      <section v-else-if="panel==='mood'" class="mood-detail">
        <div class="mood-summary"><Heart :size="18"/><b>{{game.mood}} / 100</b><span>{{game.current?'帖内':'主页'}}每 {{game.moodInterval/1000}} 秒 −1</span></div>
        <p v-if="game.readingGrace" class="muted">首次发言或 {{Math.ceil(game.readingGrace/1000)}} 秒后开始消耗。</p>
        <h3>最近变化</h3>
        <p v-if="!game.moodEvents.length" class="muted">本局还没有心情变化。</p>
        <div v-for="e in game.moodEvents.slice(-6).reverse()" :key="e.id" class="mood-event">
          {{e.reason}}<b :class="e.amount>0?'gain':'loss'">{{signed(e.amount)}}</b>
        </div>
        <h3>怎么恢复心情？</h3>
        <dl>
          <dt>聊起来了 +4 <small>{{seconds(game.conversationAt)?seconds(game.conversationAt)+' 秒后':'每 24 秒'}}</small></dt>
          <dd>{{game.current?.conversationRewarded?'这帖已经拿过，换个普通帖试试。':'普通帖里，路人直接回你后，用温和试探或经典反串接回正题。每帖一次，刷屏、硬拐不算。'}}</dd>
          <dt>完成讨论 +4 <small>{{seconds(game.discussionAt)?seconds(game.discussionAt)+' 秒后':'每 20 秒'}}</small></dt>
          <dd>普通帖讨论进度达到 3/3，收尾要在正题上。接住专属追评另回 4 点。</dd>
          <dt>守楼 +5 <small>普通帖每帖一次</small></dt>
          <dd>从本次进帖的第一句起待满 18 秒，回复两位不同的人，离帖时恢复心情。期间至少用一次温和试探。主动发评论也算用过话术，但不算回复了人。</dd>
          <dt>路人破防 +6 / 阴阳职业串子 +5 <small>{{seconds(game.recoverAt)?seconds(game.recoverAt)+' 秒后':'共享 20 秒'}}</small></dt>
          <dd>同一人只算一次。对路人说得越冲、帖子攻击性越高，越容易破防。温和试探职业串子通常会扣 5 心情。</dd>
          <dt>在场举报成功 +12 <small>{{seconds(game.reportRewardAt)?seconds(game.reportRewardAt)+' 秒后':'每 30 秒'}}</small></dt>
          <dd>学会反手举报后，等对方被封再走。只被标记不会恢复心情。</dd>
          <dt>热搜、彩蛋通关</dt>
          <dd>首波热搜 +25，之后净分达标 +16、清场 +8。彩蛋 +20。</dd>
        </dl>
      </section>
      <template v-else-if="panel==='notes'"><p v-if="!game.notes.length" class="muted">暂时没有通知。</p><p v-for="(note,i) in game.notes" :key="i" class="notice">{{note}}</p></template>
      <template v-else-if="panel==='trends'"><p>当前已结案 <b>{{fmt(game.settledScore)}}</b> 分</p><BossBoard :rows="bossRows" :inside="!!game.current" @enter="openBoss"/></template>
    </Drawer>
  </div>
  <div v-if="achieveToast" :key="achieveToastId" class="achieve-toast" :class="{secret:achieveToast.hidden}" role="status"><Award :size="20"/><div><strong>{{achieveToast.hidden?'隐藏成就':'成就解锁'}} · {{achieveToast.title}}</strong><small>{{achieveToast.desc}}</small></div></div>
  <Drawer v-if="metaPanel==='settings'" class="settings-overlay" key="settings" title="设置" @close="closeMeta"><SoundSettings/></Drawer>
  <Drawer v-else-if="metaPanel==='achievements'" key="achievements" title="成就系统" wide @close="closeMeta"><AchievementBoard :store="achieveStore"/></Drawer>
  <Drawer v-else-if="metaPanel==='leaderboard'" key="leaderboard" title="全网排行榜" wide @close="closeMeta"><LeaderboardBoard :rev="leaderRev" :difficulty="game?.difficulty"/></Drawer>
  <Drawer v-else-if="metaPanel==='quit'" key="quit" title="退出本局？" @close="closeMeta">
    <p v-if="game">游戏已暂停。现在退出将按 <b>{{fmt(game.finalScore)}} 分</b> 结算，计入完成局数和{{game.mode.name}}排行榜。结算后无法继续本局。</p>
    <div class="quit-actions">
      <button class="outline" @click="closeMeta">继续游戏</button>
      <button class="primary" @click="finishRun"><LogOut :size="16"/>结算并退出</button>
    </div>
  </Drawer>
  <Drawer v-else-if="metaPanel==='courses'" key="courses" title="新手教程" @close="closeMeta">
    <p class="muted">{{game?'本局已暂停。练完会回到这里，难度不变。':'练习不计入战绩。通过后会选中对应的难度。'}}</p>
    <button v-for="(course,key) in courses" :key="key" :data-course="key" class="course-link" :disabled="key==='hard' && !training.advanced" @click="startTour(key)">
      <span><b>{{course.name}}课 · {{modes[key].name}}</b><small>{{course.summary}}</small></span>
      <span v-if="key==='hard' && !training.advanced"><LockKeyhole :size="14"/>先通过进阶课</span>
      <span v-else>{{passed(training,key)?'已通过 · 复习':'开始练习'}}<ChevronRight :size="16"/></span>
    </button>
  </Drawer>
  <Drawer v-else-if="metaPanel==='normal' || metaPanel==='hard'" key="gate" :title="'解锁'+modes[metaPanel].name+'难度'" @close="closeMeta">
    <div class="course-gate">
      <p v-if="metaPanel==='hard' && !training.advanced">先通过进阶课，再通过大师课，就能挑战困难难度。</p>
      <p v-else>先通过{{courses[metaPanel].name}}课，再来挑战{{modes[metaPanel].name}}难度吧。</p>
      <p class="muted">这次练习：{{courses[gateCourse].summary}}。</p>
      <button class="primary" @click="startTour(gateCourse)">开始{{courses[gateCourse].name}}课 <ArrowRight :size="16"/></button>
      <button class="text-button" @click="closeMeta">暂不切换</button>
    </div>
  </Drawer>
  <TutorialCoach v-if="tour" :run="tour" :rev="tourRev" @next="tourNext" @answer="tourAnswer" @skip="endTour(false)" @settings="openMeta('settings')"/>
  </template>
</template>
