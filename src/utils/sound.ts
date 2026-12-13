import { reactive, watch } from 'vue'

const cues = ['reply','send','refresh','purchase','break','scan','warning','catch','cool','flagged','incoming','danger','ban','signoff'] as const
type SynthCue = 'removed' | 'achievement' | 'tap' | 'milestone' | 'recover' | 'recoverBig' | 'hurt'
export type Cue = typeof cues[number] | SynthCue

const storageKey = 'ragebait.audio.v1'
const defaults = { muted:false, music:true, effects:true, musicVolume:25, effectsVolume:75 }
export function readSoundSettings() {
  const result = { ...defaults }
  try {
    result.muted = localStorage.getItem('ragebait.muted') === '1'
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    for (const key of ['muted','music','effects'] as const) {
      if (typeof saved?.[key] === 'boolean') result[key] = saved[key]
    }
    for (const key of ['effectsVolume','musicVolume'] as const) {
      if (Number.isFinite(saved?.[key])) result[key] = Math.min(100, Math.max(0, Math.round(saved[key])))
    }
  } catch { /* Keep session defaults on restricted devices. */ }
  return result
}

export const audioSettings = reactive(readSoundSettings())
const clips = new Map<string, HTMLAudioElement>()
const levels = new Map<HTMLAudioElement, number>()
const gains = new WeakMap<HTMLAudioElement, GainNode>()
let music: HTMLAudioElement | null = null
let audioCtx: AudioContext | null = null
let synth: GainNode | null = null
let unlocked = false
let hidden = typeof document !== 'undefined' && document.hidden
let started = false

function effectLevel() {
  return hidden || audioSettings.muted || !audioSettings.effects ? 0 : audioSettings.effectsVolume / 75
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) {
      try {
        audioCtx = new Ctor()
        synth = audioCtx.createGain()
        synth.gain.value = effectLevel()
        synth.connect(audioCtx.destination)
      } catch { return null }
    }
  }
  if (audioCtx?.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

// iOS ignores HTMLMediaElement.volume. Use a gain node for its WebView;
// file:// in Electron should play directly, without a cross-origin source.
function setLevel(clip: HTMLAudioElement, value: number) {
  const ctx = audioCtx
  if (ctx && location.protocol !== 'file:' && !gains.has(clip)) {
    try {
      const gain = ctx.createGain()
      ctx.createMediaElementSource(clip).connect(gain).connect(ctx.destination)
      gains.set(clip, gain)
    } catch { /* Some embedded players only support element volume. */ }
  }
  const gain = gains.get(clip)
  if (gain) gain.gain.value = value
  else clip.volume = value
}

function syncAudio() {
  const level = effectLevel()
  if (synth) synth.gain.value = level
  for (const [clip, volume] of levels) {
    setLevel(clip, volume * level)
    if (!level) clip.pause()
  }
  if (!started || !unlocked || hidden || audioSettings.muted || !audioSettings.music || !audioSettings.musicVolume) {
    music?.pause()
    return
  }
  if (!music) {
    music = new Audio('./audio/quirky-runner-dnb.mp3')
    music.loop = true
  }
  setLevel(music, audioSettings.musicVolume / 100)
  if (music.paused) void music.play().catch(() => { /* Retry on the next gesture. */ })
}

watch(audioSettings, () => {
  try { localStorage.setItem(storageKey, JSON.stringify(audioSettings)) } catch { /* Session only. */ }
  syncAudio()
}, { flush:'sync' })

export function setAudioHidden(value: boolean) {
  hidden = value
  if (hidden) {
    if (audioCtx?.state === 'running') void audioCtx.suspend().catch(() => {})
  } else if (unlocked) getAudioContext()
  syncAudio()
}

export function finishIntro() {
  started = true
  if (audioCtx?.state === 'running') unlocked = true
  syncAudio()
}

export function introSound() {
  if (!effectLevel()) return
  const ctx = getAudioContext()
  // Never queue a delayed startup jingle behind the autoplay gate.
  if (!ctx || ctx.state !== 'running' || !synth) return
  for (const [delay, freq] of [[.1,392],[.27,587],[.48,784],[.78,1175]]) {
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator(), amp = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq * .82, start)
    osc.frequency.exponentialRampToValueAtTime(freq, start + .045)
    amp.gain.setValueAtTime(.001, start)
    amp.gain.linearRampToValueAtTime(.1, start + .012)
    amp.gain.exponentialRampToValueAtTime(.001, start + .21)
    osc.connect(amp).connect(synth)
    osc.start(start)
    osc.stop(start + .22)
  }
}

function playSynth(cue: SynthCue) {
  const ctx = getAudioContext()
  const output = synth
  if (!ctx || !output) return
  const now = ctx.currentTime
  if(cue==='hurt') {
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type='triangle'
    osc.frequency.setValueAtTime(238,now)
    osc.frequency.exponentialRampToValueAtTime(73,now+.16)
    gain.gain.setValueAtTime(.001,now)
    gain.gain.linearRampToValueAtTime(.15,now+.008)
    gain.gain.exponentialRampToValueAtTime(.001,now+.21)
    osc.connect(gain).connect(output)
    osc.start(now); osc.stop(now+.22)
    return
  }
  if (cue === 'tap') {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(620, now)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045)
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
    osc.connect(gain).connect(output)
    osc.start(now)
    osc.stop(now + 0.055)
    return
  }
  const notes = cue==='removed' ? [330,196,110] : cue==='recover' ? [554,830] : cue==='recoverBig' ? [554,830,1108] :
    cue === 'achievement' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880]
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = cue.startsWith('recover')?'sine':'triangle'
    const start = now + idx * 0.075
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.linearRampToValueAtTime(0.11, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24)
    osc.connect(gain).connect(output)
    osc.start(start)
    osc.stop(start + 0.25)
  })
}

export function enableSound() {
  if (hidden) return
  unlocked = true
  getAudioContext()
  if (!music || music.paused) syncAudio()
}

export function beep(cue: Cue) {
  if (!effectLevel() || !unlocked) return
  if (cue === 'removed' || cue === 'achievement' || cue === 'tap' || cue === 'milestone' || cue==='hurt' || cue==='recover' || cue==='recoverBig') {
    playSynth(cue)
    return
  }
  let clip = clips.get(cue)
  const volume = cue === 'incoming' ? 0.2 : cue === 'scan' ? 0.28 : 0.48
  if (!clip) {
    clip = new Audio('./audio/' + cue + '.wav')
    clips.set(cue, clip)
    levels.set(clip, volume)
    setLevel(clip, volume * effectLevel())
  }
  if (!clip.paused && clip.currentTime > 0.02) {
    const overlap = clip.cloneNode(true) as HTMLAudioElement
    const forget = () => levels.delete(overlap)
    levels.set(overlap, volume)
    setLevel(overlap, volume * effectLevel())
    overlap.onended = overlap.onpause = forget
    void overlap.play().catch(forget)
    return
  }
  clip.currentTime = 0
  void clip.play().catch(() => {})
}
