type SoundName = 'strike' | 'balls' | 'rail' | 'pocket';

const SOUND_PATHS: Record<SoundName, string> = {
  strike: '/assets/sounds/Strike.wav',
  balls: '/assets/sounds/BallsCollide.wav',
  rail: '/assets/sounds/Side.wav',
  pocket: '/assets/sounds/Hole.wav',
};

class PoolAudio {
  private enabled = true;
  private readonly pools = new Map<SoundName, HTMLAudioElement[]>();
  private readonly cursors = new Map<SoundName, number>();

  constructor() {
    try { this.enabled = localStorage.getItem('zhongba-sound') !== 'off'; } catch { /* storage may be unavailable */ }
    (Object.keys(SOUND_PATHS) as SoundName[]).forEach((name) => {
      const pool = new Array(name === 'balls' ? 8 : 4).fill(0).map(() => {
        const audio = new Audio(SOUND_PATHS[name]);
        audio.preload = 'auto';
        return audio;
      });
      this.pools.set(name, pool);
      this.cursors.set(name, 0);
    });
  }

  isEnabled() { return this.enabled; }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('zhongba-sound', this.enabled ? 'on' : 'off'); } catch { /* storage may be unavailable */ }
    if (!this.enabled) this.pools.forEach((pool) => pool.forEach((audio) => { audio.pause(); audio.currentTime = 0; }));
    return this.enabled;
  }

  play(name: SoundName, intensity = 1) {
    if (!this.enabled) return;
    const pool = this.pools.get(name);
    if (!pool?.length) return;
    const cursor = this.cursors.get(name) ?? 0;
    const audio = pool[cursor % pool.length];
    this.cursors.set(name, cursor + 1);
    audio.pause();
    audio.currentTime = 0;
    audio.volume = Math.min(1, Math.max(0.04, Math.pow(intensity, 0.72)));
    void audio.play().catch(() => { /* browser will unlock audio on the next user gesture */ });
  }
}

export const poolAudio = new PoolAudio();
