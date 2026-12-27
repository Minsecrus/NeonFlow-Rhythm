import { SFXType } from "../types";

export class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private scheduledNodes: AudioScheduledSourceNode[] = [];

  // Store volumes to apply if init happens later
  private volMaster = 0.8;
  private volMusic = 1.0;
  private volSfx = 1.0;

  private wantsSuspend = false;

  constructor() {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      this.ctx = new AudioContextClass();
      // Phones only allow sound to start inside a tap, and some songs start a while after the tap that opened them
      window.addEventListener('click', () => {
        if (!this.wantsSuspend) this.resume();
      }, true);
    }
    // Otherwise the silent switch of an iPhone also silences the game
    const { audioSession } = navigator as any;
    if (audioSession) audioSession.type = 'playback';
  }

  public async init() {
    if (!this.ctx) return;
    await this.resume();
    
    // Create Node Graph: Sources -> [MusicGain/SFXGain] -> MasterGain -> Destination
    if (!this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.gain.value = this.volMaster;
    }

    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.musicGain.gain.value = this.volMusic;
    }

    if (!this.sfxGain) {
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);
      this.sfxGain.gain.value = this.volSfx;
    }
  }

  public setMasterVolume(val: number) {
    this.volMaster = val;
    if (this.masterGain) this.masterGain.gain.setTargetAtTime(val, this.ctx?.currentTime || 0, 0.1);
  }

  public setMusicVolume(val: number) {
    this.volMusic = val;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(val, this.ctx?.currentTime || 0, 0.1);
  }

  public setSfxVolume(val: number) {
    this.volSfx = val;
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(val, this.ctx?.currentTime || 0, 0.1);
  }

  public async suspend() {
    this.wantsSuspend = true;
    // Whatever the state: iOS interrupts the audio of a hidden page, and would play on by itself afterwards
    await this.ctx?.suspend();
  }

  public async resume() {
    this.wantsSuspend = false;
    if (this.ctx && this.ctx.state !== 'running') { // 'suspended', or 'interrupted' by a phone call on iOS
      await this.ctx.resume();
      // Paused again while the context was still waking up
      if (this.wantsSuspend) await this.ctx.suspend();
    }
  }

  public stop() {
    this.scheduledNodes.forEach(node => {
      try {
        node.stop();
        node.disconnect();
      } catch (e) { }
    });
    this.scheduledNodes = [];
  }

  /** Decodes a whole file. Analysis and playback share this buffer, so their clocks agree. */
  public async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    if (!this.ctx) throw new Error('Web Audio is not available in this browser.');
    return this.ctx.decodeAudioData(data);
  }

  public playSong(buffer: AudioBuffer, startTime: number) {
    if (!this.ctx || !this.musicGain) return;

    this.stop();

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.musicGain);
    source.start(startTime);
    this.scheduledNodes.push(source);
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public playNoteSound(column: number, type: SFXType) {
    if (!this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.connect(gain);
    gain.connect(this.sfxGain);

    if (type === 'click') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(800, t);
      osc.frequency.exponentialRampToValueAtTime(100, t + 0.05);
      gain.gain.setValueAtTime(1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.start(t);
      osc.stop(t + 0.05);
    } 
    else if (type === 'tick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2000, t);
      gain.gain.setValueAtTime(1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      osc.start(t);
      osc.stop(t + 0.03);
    }
    else if (type === 'drum') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.exponentialRampToValueAtTime(0.01, t + 0.2);
      gain.gain.setValueAtTime(1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.start(t);
      osc.stop(t + 0.2);
    }
    else {
      // Default 'synth'
      const freqs = [330, 440, 550, 660, 770, 880];
      osc.frequency.setValueAtTime(freqs[column], t);
      osc.type = 'triangle';
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.5, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  public playBeat(time: number, isKick: boolean) {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (isKick) {
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
      gain.gain.setValueAtTime(1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(800, time);
      gain.gain.setValueAtTime(0.1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    }

    // Straight to master: calibration needs this beat even with the music turned down
    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.5);
    this.scheduledNodes.push(osc);
  }

  /** `firstBeat` is the chart time (seconds) of any one beat; the kick is phased to land on it. */
  public scheduleMusic(bpm: number, duration: number, startTime: number, firstBeat = 0) {
    if (!this.ctx || !this.musicGain) return;
    
    this.stop();

    const secondsPerBeat = 60 / bpm;
    const beatPhase = firstBeat % secondsPerBeat;
    // Add a bit of buffer to duration
    const totalDuration = duration + 2; 

    // Drone / Bass
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.value = 60; 
    osc.type = 'sawtooth';
    
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(this.musicGain);
    
    osc.start(startTime);
    osc.stop(startTime + totalDuration); 

    this.scheduledNodes.push(osc);
    
    // Rhythm Section
    const totalBeats = Math.ceil(totalDuration / secondsPerBeat);

    for (let i = 0; i < totalBeats; i++) {
        const beatTime = startTime + beatPhase + i * secondsPerBeat;
        
        // Kick on beat 1, 2, 3, 4
        // Hi-hats on off-beats (standard 4/4) or every beat
        
        // Strong beat (Kick)
        const kick = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kick.frequency.setValueAtTime(150, beatTime);
        kick.frequency.exponentialRampToValueAtTime(0.01, beatTime + 0.4);
        kickGain.gain.setValueAtTime(0.7, beatTime);
        kickGain.gain.exponentialRampToValueAtTime(0.001, beatTime + 0.4);
        kick.connect(kickGain);
        kickGain.connect(this.musicGain);
        kick.start(beatTime);
        kick.stop(beatTime + 0.4);
        this.scheduledNodes.push(kick);

        // Hi-hat (Offbeat)
        const hatTime = beatTime + (secondsPerBeat / 2);
        const hat = this.ctx.createOscillator();
        const hatGain = this.ctx.createGain();
        hat.type = 'square';
        hat.frequency.setValueAtTime(800, hatTime);
        hatGain.gain.setValueAtTime(0.1, hatTime);
        hatGain.gain.exponentialRampToValueAtTime(0.001, hatTime + 0.05);
        hat.connect(hatGain);
        hatGain.connect(this.musicGain);
        hat.start(hatTime);
        hat.stop(hatTime + 0.1);
        this.scheduledNodes.push(hat);
    }
  }
}

export const audioService = new AudioService();
