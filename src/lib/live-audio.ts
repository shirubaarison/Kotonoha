/**
 * Client-side Web Audio utilities for Gemini Live API:
 * - Mic capture: 16kHz, 16-bit little-endian mono PCM (base64 chunks)
 * - Speaker playback: 24kHz, 16-bit little-endian mono PCM (gapless queue + barge-in)
 */

export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;

/**
 * Downsample Float32 audio from `inputSampleRate` to 16kHz Int16 PCM
 * using linear interpolation.
 */
export function downsampleTo16kPcm(
  input: Float32Array,
  inputSampleRate: number
): Int16Array {
  if (input.length === 0) return new Int16Array(0);
  const ratio = inputSampleRate / LIVE_INPUT_SAMPLE_RATE;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    out[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
  }
  return out;
}

export function pcm16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToPcm16(base64: string): Int16Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, 0, Math.floor(byteLength / 2));
}

export function pcm16ToFloat32(pcm: Int16Array): Float32Array {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    out[i] = pcm[i] / 32768;
  }
  return out;
}

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / samples.length);
  // Normalize speech RMS (~0.01..0.25) into a smooth 0..1 UI meter range
  return Math.min(1, rms * 4.5);
}

const WORKLET_CODE = `
class LiveMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._sampleCount = 0;
    this._targetSamples = Math.max(1024, Math.floor(sampleRate * 0.1));
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];
    this._buffer.push(new Float32Array(channel));
    this._sampleCount += channel.length;
    if (this._sampleCount >= this._targetSamples) {
      const merged = new Float32Array(this._sampleCount);
      let offset = 0;
      for (const chunk of this._buffer) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      this.port.postMessage(merged, [merged.buffer]);
      this._buffer = [];
      this._sampleCount = 0;
    }
    return true;
  }
}
registerProcessor("live-mic-processor", LiveMicProcessor);
`;

export class LiveAudioEngine {
  private micStream: MediaStream | null = null;
  private inputCtx: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private workletUrl: string | null = null;
  private muted = false;

  private outputCtx: AudioContext | null = null;
  private nextPlayTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private onSpeakingChange?: (speaking: boolean) => void;

  constructor(opts?: { onSpeakingChange?: (speaking: boolean) => void }) {
    this.onSpeakingChange = opts?.onSpeakingChange;
  }

  async startMic(
    onPcmBase64: (base64: string) => void,
    onLevel: (level: number) => void
  ): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("このブラウザではマイク入力に対応していません。");
    }

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    this.inputCtx = new AudioCtx();
    if (this.inputCtx.state === "suspended") {
      await this.inputCtx.resume();
    }

    // Prepare output AudioContext inside user gesture so autoplay never blocks
    this.outputCtx = new AudioCtx();
    if (this.outputCtx.state === "suspended") {
      await this.outputCtx.resume();
    }

    const sampleRate = this.inputCtx.sampleRate;
    this.inputSource = this.inputCtx.createMediaStreamSource(this.micStream);

    const handleFrame = (floatFrame: Float32Array) => {
      if (this.muted) {
        onLevel(0);
        return;
      }
      onLevel(computeRmsLevel(floatFrame));
      const pcm = downsampleTo16kPcm(floatFrame, sampleRate);
      if (pcm.length > 0) {
        onPcmBase64(pcm16ToBase64(pcm));
      }
    };

    if (this.inputCtx.audioWorklet) {
      const blob = new Blob([WORKLET_CODE], { type: "application/javascript" });
      this.workletUrl = URL.createObjectURL(blob);
      await this.inputCtx.audioWorklet.addModule(this.workletUrl);
      this.workletNode = new AudioWorkletNode(this.inputCtx, "live-mic-processor");
      this.workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
        handleFrame(event.data);
      };
      this.inputSource.connect(this.workletNode);
      // Connect through a zero-gain node so Chrome/Safari keeps the graph alive without echo
      const silentGain = this.inputCtx.createGain();
      silentGain.gain.value = 0;
      this.workletNode.connect(silentGain);
      silentGain.connect(this.inputCtx.destination);
    } else {
      this.scriptNode = this.inputCtx.createScriptProcessor(4096, 1, 1);
      this.scriptNode.onaudioprocess = (e) => {
        const channel = e.inputBuffer.getChannelData(0);
        handleFrame(new Float32Array(channel));
      };
      this.inputSource.connect(this.scriptNode);
      const silentGain = this.inputCtx.createGain();
      silentGain.gain.value = 0;
      this.scriptNode.connect(silentGain);
      silentGain.connect(this.inputCtx.destination);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  playPcmChunk(base64: string, onLevel?: (level: number) => void): void {
    if (!this.outputCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.outputCtx = new AudioCtx();
    }
    if (this.outputCtx.state === "suspended") {
      void this.outputCtx.resume();
    }

    const pcm = base64ToPcm16(base64);
    if (pcm.length === 0) return;

    const floatData = pcm16ToFloat32(pcm);
    if (onLevel) {
      onLevel(computeRmsLevel(floatData));
    }

    const buffer = this.outputCtx.createBuffer(
      1,
      floatData.length,
      LIVE_OUTPUT_SAMPLE_RATE
    );
    buffer.getChannelData(0).set(floatData);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;

    this.activeSources.add(source);
    if (this.activeSources.size === 1) {
      this.onSpeakingChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.onSpeakingChange?.(false);
        onLevel?.(0);
      }
    };

    source.start(startAt);
  }

  interruptPlayback(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    this.onSpeakingChange?.(false);
  }

  stop(): void {
    this.interruptPlayback();

    try {
      this.workletNode?.disconnect();
    } catch {}
    try {
      this.scriptNode?.disconnect();
    } catch {}
    try {
      this.inputSource?.disconnect();
    } catch {}

    this.workletNode = null;
    this.scriptNode = null;
    this.inputSource = null;

    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }

    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
  }
}
