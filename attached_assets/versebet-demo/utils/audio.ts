
// A utility to handle the dApp's sound effects
class AudioController {
  private enabled: boolean = true;
  private context: AudioContext | null = null;

  setEnabled(val: boolean) {
    this.enabled = val;
  }

  private initContext() {
    if (!this.context) {
      this.context = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.context.state === 'suspended') {
      this.context.resume();
    }
  }

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number = 0.1) {
    if (!this.enabled) return;
    this.initContext();
    if (!this.context) return;

    const osc = this.context.createOscillator();
    const gain = this.context.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.context.currentTime);
    
    gain.gain.setValueAtTime(volume, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.context.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.context.destination);

    osc.start();
    osc.stop(this.context.currentTime + duration);
  }

  playLaunch() {
    this.playTone(150, 'sawtooth', 0.5, 0.05);
    setTimeout(() => this.playTone(200, 'sawtooth', 0.3, 0.03), 100);
  }

  playCashOut() {
    this.playTone(880, 'sine', 0.6, 0.1);
    setTimeout(() => this.playTone(1320, 'sine', 0.4, 0.05), 50);
  }

  playCrash() {
    this.playTone(60, 'square', 0.8, 0.15);
  }

  playDice() {
    this.playTone(400, 'triangle', 0.05, 0.05);
  }

  playBet() {
    this.playTone(220, 'sine', 0.1, 0.1);
  }

  playToast(type: 'success' | 'error') {
    if (type === 'success') {
      this.playTone(660, 'sine', 0.2, 0.05);
    } else {
      this.playTone(220, 'square', 0.3, 0.05);
    }
  }
}

export const audio = new AudioController();
