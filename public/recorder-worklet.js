// Plain AudioWorklet script. Served as a static file (never bundled).
// Posts each 128-sample chunk of the first input channel to the main thread.
class RecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    const ch = input && input[0];
    if (ch && ch.length > 0) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('recorder-worklet', RecorderProcessor);
