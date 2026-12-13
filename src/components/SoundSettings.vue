<script setup lang="ts">
import { Music2, Volume2, VolumeX, AudioLines, ChevronDown, Play } from 'lucide-vue-next'
import { audioSettings as prefs, beep } from '../utils/sound'
import notices from '../../public/NOTICE.txt?raw'
import groups from '../data/shorts.json' with {type:'json'}

const channels = [
  { key:'music', level:'musicVolume', label:'背景音乐', icon:Music2 },
  { key:'effects', level:'effectsVolume', label:'游戏音效', icon:AudioLines },
] as const
</script>

<template>
  <div class="settings">
    <label class="row master">
      <component :is="prefs.muted ? VolumeX : Volume2" :size="19"/>
      全部静音
      <input type="checkbox" role="switch" v-model="prefs.muted">
    </label>
    <fieldset v-for="channel in channels" :key="channel.key">
      <label class="row">
        <component :is="channel.icon" :size="19"/>
        {{channel.label}}
        <input type="checkbox" role="switch" v-model="prefs[channel.key]" :aria-label="channel.label"
          @change="channel.key==='effects' && beep('reply')">
      </label>
      <div class="row level">
        <input type="range" min="0" max="100" step="1" v-model.number="prefs[channel.level]"
          :aria-label="channel.label+'音量'" :disabled="!prefs[channel.key]"
          @change="channel.key==='effects' && beep('reply')">
        <output>{{prefs[channel.level]}}%</output>
      </div>
      <div v-if="channel.key==='music'" class="track">
        <b>Quirky Runner</b> · DnB 游戏改编版
        <small>Music by Eric Matyas<br>www.soundimage.org</small>
      </div>
      <button v-else type="button" class="text-button" :disabled="prefs.muted || !prefs.effects || !prefs.effectsVolume" @click="beep('purchase')">
        <Play :size="15"/>试听音效
      </button>
    </fieldset>
    <details class="credits">
      <summary>特别感谢 · Credits <ChevronDown :size="17"/></summary>
      <h3>带节奏大师 · Ragebait Maestro</h3>
      <p>项目组制作：游戏设计、编程、对白改写、标志与开屏、预设头像、模拟截图、合成音效及音乐改编。</p>
      <h3>背景音乐</h3>
      <p>Quirky Runner<br>Music by Eric Matyas<br>www.soundimage.org<br>© 2019 Eric Matyas</p>
      <p>原曲来自 soundimage.org/dance-techno/。游戏版做了剪辑、变速，加入合成鼓组和低音。原曲和改编版均适用 Soundimage International Public License。</p>
      <h3>字体与图标</h3>
      <p>Noto Sans SC · Adobe © 2014–2021<br>本地字形子集，SIL OFL 1.1<br>fonts.google.com/noto/specimen/Noto+Sans+SC</p>
      <p>Lucide Contributors · lucide.dev · ISC<br>含 Cole Bemis 的 Feather 图标 · feathericons.com · MIT</p>
      <h3>图文与工具</h3>
      <p>85 张插图由项目组使用 OpenAI 图像生成工具制作。75 张虚构截图由项目脚本排版。预设头像由项目脚本绘制。</p>
      <p>话题取材自公开网络讨论，账号和对白为游戏改写，不代表当事人言论或立场。</p>
      <p>Vue · Tailwind CSS · Capacitor · Electron</p>
      <details class="licenses">
        <summary>短帖采风出处 <ChevronDown :size="16"/></summary>
        <p v-for="group in groups" :key="group.id">{{group.rows[0][0]}}<br>{{group.source}}</p>
      </details>
      <details class="licenses">
        <summary>来源与许可全文 <ChevronDown :size="16"/></summary>
        <pre>{{ notices }}</pre>
      </details>
    </details>
  </div>
</template>

<style scoped>
.settings { font-size:14px }
.row,summary { display:flex; align-items:center; gap:10px; font-weight:650; min-height:40px }
fieldset,.master { border:0; border-bottom:1px solid var(--line); padding:10px 0 16px; margin:0; min-width:0 }
.master { padding-top:0; padding-bottom:12px }
input { cursor:pointer; accent-color:var(--accent) }
input[role=switch] { appearance:none; margin-left:auto; width:42px; height:24px; border-radius:20px; background:#76818a; padding:3px; transition:background-color .16s }
input[role=switch]::after { content:""; display:block; width:18px; height:18px; border-radius:50%; background:white; transition:transform .16s }
input[role=switch]:checked { background:#ce3c22 }
input[role=switch]:checked::after { transform:translateX(18px) }
.level { padding-left:29px; gap:14px; font-size:13px; font-variant-numeric:tabular-nums }
input[type=range] { flex:1; min-width:0; height:36px }
input:disabled { opacity:.4; cursor:default }
output { width:42px; text-align:right }
.track,.text-button { margin-left:29px; font-size:13px }
.track small { display:block; margin-top:4px; line-height:1.45 }
.text-button { min-height:34px }
summary { list-style:none; justify-content:space-between; padding:8px 0; min-height:48px }
summary::-webkit-details-marker { display:none }
details[open]>summary svg { transform:rotate(180deg) }
h3 { margin:14px 0 6px; font-weight:700 }
p,pre { font-size:13px; line-height:1.65; margin:6px 0; color:#43505a; overflow-wrap:anywhere; user-select:text }
pre { font:12px/1.6 monospace; white-space:pre-wrap; word-break:break-word }
.licenses { margin-top:12px; border-top:1px solid var(--line) }
</style>
