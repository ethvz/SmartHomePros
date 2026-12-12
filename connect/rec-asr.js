/* Recorder transcripts (connect/rec.js), made on this device: Whisper tiny.en through Transformers.js, in a worker so the app
   stays smooth. The library and the model (about 40 MB) are downloaded the first time and kept by the browser; the audio itself
   never leaves the device. Messages in: { id, pcm: Float32Array at 16 kHz, at most ~30 s }. Out: load progress, then
   { type: 'done', id, out: { text, chunks: [{ timestamp: [from, to], text }] } } or { type: 'err', id, msg }. */
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const MODEL = 'onnx-community/whisper-tiny.en';
let asr = null, loading = null;
const files = {};
function load() {
  if (loading) return loading;
  loading = import(LIB).then(async (T) => {
    T.env.allowLocalModels = false;
    asr = await T.pipeline('automatic-speech-recognition', MODEL, {
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm',
      progress_callback: (p) => {
        if (!p || !p.file || p.status !== 'progress' || !p.total) return;
        files[p.file] = [p.loaded || 0, p.total]; let a = 0, b = 0; for (const k in files) { a += files[k][0]; b += files[k][1]; }
        self.postMessage({ type: 'load', p: Math.min(99, Math.round(100 * a / b)) });
      }
    });
    self.postMessage({ type: 'load', p: 100 }); self.postMessage({ type: 'ready' });
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
self.onmessage = async (e) => {
  const m = e.data || {};
  try {
    await load();
    const out = await asr(m.pcm, { return_timestamps: true, chunk_length_s: 30 });
    self.postMessage({ type: 'done', id: m.id, out: { text: out.text, chunks: (out.chunks || []).map((c) => ({ timestamp: c.timestamp, text: c.text })) } });
  } catch (err) {
    self.postMessage({ type: 'err', id: m.id, msg: String((err && err.message) || err) });
  }
};
