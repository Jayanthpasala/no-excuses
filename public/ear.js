// Runs next to the microphone during a call: turns whatever the phone records into small pieces of plain 16 kHz sound.
registerProcessor('ear', class extends AudioWorkletProcessor {
  step = sampleRate / 16000; at = 0; sum = 0; n = 0; piece = new Int16Array(640); size = 0; // 640 is 40 milliseconds
  process([[sound]]) {
    for (const s of sound ?? []) {
      this.sum += s; this.n++; this.at++;
      if (this.at < this.step) continue;
      this.piece[this.size++] = Math.max(-1, Math.min(1, this.sum / this.n)) * 32767;
      this.at -= this.step; this.sum = 0; this.n = 0;
      if (this.size === 640) { this.port.postMessage(this.piece.slice()); this.size = 0; }
    }
    return true;
  }
});
