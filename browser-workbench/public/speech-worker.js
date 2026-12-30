// Each job has its own worker. Terminating the job also releases ONNX memory.
let recognizer
self.onmessage = async ({ data: { samples, language } }) => {
  try {
    if (!recognizer) {
      const { env, pipeline } = await import('/api/ml/v1/transformers.min.js')
      env.allowRemoteModels = false
      env.allowLocalModels = true
      env.localModelPath = '/api/ml/'
      env.useBrowserCache = false
      env.backends.onnx.wasm.wasmPaths = self.location.origin + '/api/ml/v1/'
      env.backends.onnx.wasm.numThreads = 1
      env.backends.onnx.wasm.proxy = false
      recognizer = await pipeline(
        'automatic-speech-recognition',
        language === 'zh' ? 'v1/base' : 'v1',
        { quantized: true },
      )
    }
    const output = await recognizer(samples, {
      language,
      task: 'transcribe',
      return_timestamps: true,
      max_new_tokens: 260,
      no_repeat_ngram_size: 6,
      do_sample: false,
    })
    self.postMessage({
      chunks: output.chunks?.length ? output.chunks : [{ text: output.text, timestamp: [0, null] }],
    })
  } catch (err) {
    self.postMessage({ error: String(err?.message || err).slice(0, 180) })
  }
}
