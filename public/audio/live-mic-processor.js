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
