// WebAudio synth SFX — no external audio assets, generated at runtime
class AudioSynth {
  constructor() {
    this.ctx = null
    this.master = null
    this.muted = false
    try { this.muted = localStorage.getItem('ddMuted') === '1' } catch {}
    this._lastLaser = 0
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true }
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return false
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.35
      this.master.connect(this.ctx.destination)
      return true
    } catch { return false }
  }
  setMuted(m) {
    this.muted = m
    try { localStorage.setItem('ddMuted', m ? '1' : '0') } catch {}
    if (this.master) this.master.gain.value = m ? 0 : 0.35
  }
  tone(freq, dur, type = 'square', vol = 0.2, slideTo = null) {
    if (this.muted || !this.ensure()) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g); g.connect(this.master)
    o.start(t); o.stop(t + dur)
  }
  noise(dur = 0.4, vol = 0.3, freq = 800) {
    if (this.muted || !this.ensure()) return
    const t = this.ctx.currentTime
    const len = Math.floor(this.ctx.sampleRate * dur)
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = this.ctx.createBufferSource(); src.buffer = buf
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq
    const g = this.ctx.createGain(); g.gain.value = vol
    src.connect(f); f.connect(g); g.connect(this.master)
    src.start(t)
  }
  laser() {
    const now = performance.now()
    if (now - this._lastLaser < 90) return // throttle twin-gun zap
    this._lastLaser = now
    this.tone(880, 0.08, 'square', 0.08, 220)
  }
  explosion() { this.noise(0.5, 0.4, 500); this.tone(120, 0.4, 'sine', 0.3, 40) }
  hit() { this.noise(0.15, 0.25, 1200); this.tone(200, 0.12, 'sawtooth', 0.15, 80) }
  rocket() { this.noise(0.6, 0.3, 900); this.tone(300, 0.5, 'sawtooth', 0.15, 900) }
  // Guns hitting their heat limit: a steam hiss over a falling tone.
  overheat() { this.noise(0.6, 0.22, 2600); this.tone(320, 0.55, 'sawtooth', 0.12, 90) }
  roar() { this.tone(90, 0.7, 'sawtooth', 0.25, 55); this.noise(0.7, 0.2, 300) }
  uiClick() { this.tone(660, 0.05, 'square', 0.08, 440) }
  lock() { this.tone(1200, 0.06, 'square', 0.1); setTimeout(() => this.tone(1600, 0.06, 'square', 0.1), 70) }
}
export const audio = new AudioSynth()
