export class GameClock {
  realPlayMs = 0
  effectiveGameMs = 0
  private remainder = 0
  private sending = 0
  advancingSend = false
  readonly pauses = new Set<string>()
  constructor(private readonly step: () => void, private readonly finished: () => boolean,
    private readonly finishStep: () => void = () => {}) {}
  get isSending() { return this.sending > 0 }
  advance(realMs: number) {
    if (this.finished() || this.pauses.has('hidden') || !Number.isFinite(realMs)) return
    let remaining = Math.max(0, realMs)
    while (remaining >= 100 - this.remainder && !this.pauses.size) {
      const elapsed = 100 - this.remainder
      this.realPlayMs += elapsed
      remaining -= elapsed
      this.remainder = 0
      this.tick()
      if (this.finished()) return
    }
    this.realPlayMs += remaining
    if (!this.pauses.size) this.remainder += remaining
  }
  sent() {
    if (this.finished() || this.isSending || this.pauses.size) return
    this.sending = 1000
    this.drainSend()
  }
  resume(reason: string) {
    this.pauses.delete(reason)
    if (!this.pauses.size && !this.finished()) this.finishStep()
    this.drainSend()
  }
  private drainSend() {
    while (this.sending > 0 && !this.pauses.size && !this.finished()) {
      this.sending -= 100
      this.advancingSend = true
      this.tick()
      this.advancingSend = false
    }
    if (this.finished()) this.sending = 0
  }
  private tick() { this.effectiveGameMs += 100; this.step() }
}
