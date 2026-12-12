const cues = ['reply','send','refresh','purchase','break','scan','warning','catch','cool','flagged','incoming','danger','ban','signoff'] as const
type SynthCue = 'removed' | 'achievement' | 'tap' | 'milestone' | 'recover' | 'recoverBig' | 'hurt'
export type Cue = typeof cues[number] | SynthCue

const clips = new Map<string, HTMLAudioElement>()
let audioCtx: AudioContext | null = null
let enabled = false

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) audioCtx = new Ctor()
  }
  if (audioCtx?.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function playSynth(cue: SynthCue) {
  const ctx = getAudioContext()
  if (!ctx) return
  const now = ctx.currentTime
  if(cue==='hurt') {
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type='triangle'
    osc.frequency.setValueAtTime(238,now)
    osc.frequency.exponentialRampToValueAtTime(73,now+.16)
    gain.gain.setValueAtTime(.001,now)
    gain.gain.linearRampToValueAtTime(.15,now+.008)
    gain.gain.exponentialRampToValueAtTime(.001,now+.21)
    osc.connect(gain).connect(ctx.destination)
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
    osc.connect(gain).connect(ctx.destination)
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
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.25)
  })
}

export function enableSound() {
  enabled = true
  for (const cue of cues) {
    if (clips.has(cue)) continue
    const clip = new Audio('./audio/' + cue + '.wav')
    clip.preload = 'auto'
    clip.volume = cue === 'incoming' ? 0.2 : cue === 'scan' ? 0.28 : 0.48
    clips.set(cue, clip)
  }
}

export function beep(cue: Cue) {
  if (!enabled) enableSound()
  if (cue === 'removed' || cue === 'achievement' || cue === 'tap' || cue === 'milestone' || cue==='hurt' || cue==='recover' || cue==='recoverBig') {
    playSynth(cue)
    return
  }
  const clip = clips.get(cue)
  if (!clip) return
  if (!clip.paused && clip.currentTime > 0.02) {
    const overlap = clip.cloneNode(true) as HTMLAudioElement
    overlap.volume = clip.volume
    void overlap.play().catch(() => {})
    return
  }
  clip.currentTime = 0
  void clip.play().catch(() => {})
}
