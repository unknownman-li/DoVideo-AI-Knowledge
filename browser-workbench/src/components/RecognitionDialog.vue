<template>
  <dialog
    ref="dlg"
    class="confirm recog"
    aria-labelledby="recognizeTitle"
    @cancel.prevent="close"
    @close="item = null"
  >
    <template v-if="item">
      <div class="head">
        <h2 id="recognizeTitle">识别视频内容</h2>
        <button class="icon" aria-label="关闭识别" :disabled="running || saving" @click="close">
          ×
        </button>
      </div>
      <p class="video-label">{{ item.name }}</p>
      <template v-if="!rows.length && !running">
        <fieldset>
          <legend>选择识别方式</legend>
          <label
            ><input type="checkbox" v-model="options.asr" />语音转写
            <small>ASR · Whisper {{ options.language === 'zh' ? 'Base' : 'Tiny' }}</small></label
          >
          <label
            ><input type="checkbox" v-model="options.ocr" />画面文字
            <small>OCR · Tesseract</small></label
          >
        </fieldset>
        <div class="settings">
          <label
            >主要语言<select v-model="options.language">
              <option value="zh">中文</option>
              <option value="en">英语</option>
            </select></label
          >
          <label v-if="options.ocr"
            >画面采样<select v-model.number="options.interval">
              <option :value="2">每 2 秒</option>
              <option :value="5">每 5 秒</option>
              <option :value="15">每 15 秒</option>
            </select></label
          >
        </div>
        <p>
          使用<a href="/recognition-licenses.txt" target="_blank" rel="noopener">开源模型</a
          >在本机运行，首次加载约
          {{
            (options.asr ? (options.language === 'zh' ? 91 : 55) : 0) +
            (options.ocr ? (options.language === 'zh' ? 11 : 9) : 0)
          }}
          MB。请保持页面打开，建议使用电脑上的 Chrome 或 Edge。
        </p>
        <p v-if="item.sub">保留原有字幕。保存时，仅更新本次成功识别的语音或画面记录。</p>
      </template>
      <div v-if="running" role="status">
        <p>{{ stage }} · {{ progress }}%</p>
        <progress max="100" :value="progress"></progress>
        <p>识别耗时取决于设备和视频时长。请勿刷新页面。</p>
      </div>
      <div v-if="rows.length">
        <p>语音 {{ count('ASR') }} 条 · 画面 {{ count('OCR') }} 条</p>
        <div class="preview">
          <div v-for="(r, i) in rows.slice(0, 60)" :key="i">
            <b>{{ clock(r.startMs) }} {{ r.source === 'OCR' ? '画面' : '语音' }}</b> {{ r.snippet }}
          </div>
        </div>
        <p>
          上方预览前 {{ Math.min(rows.length, 60) }} 条。识别可能有误，保存后可在知识库定位原片。
        </p>
      </div>
      <p v-if="warning" role="alert">{{ warning }}</p>
      <div class="actions">
        <button class="outline" :disabled="saving" @click="close">
          {{ running ? '取消识别' : '关闭' }}
        </button>
        <button
          class="primary"
          v-if="!running && !rows.length"
          :disabled="!options.asr && !options.ocr"
          @click="run"
        >
          开始识别
        </button>
        <button class="primary" v-if="rows.length" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存到知识库' }}
        </button>
      </div>
    </template>
  </dialog>
</template>
<script setup>
import { ref, shallowRef, onBeforeUnmount } from 'vue'
import { clock } from '../knowledge.js'
import { saveCaptions, urlFor } from '../vault.js'
import { recognize, toVtt, mergeRows } from '../recognition.js'
const emit = defineEmits(['saved'])
const item = shallowRef(null),
  dlg = ref(),
  rows = shallowRef([]),
  stage = ref(''),
  warning = ref(''),
  running = ref(false),
  saving = ref(false),
  progress = ref(0)
const options = ref({ asr: true, ocr: true, language: 'zh', interval: 5 })
const count = (source) => rows.value.filter((x) => x.source === source).length
let controller
function open(v) {
  item.value = v
  rows.value = []
  warning.value = ''
  dlg.value.showModal()
}
defineExpose({ open })
function close() {
  if (saving.value) return
  controller?.abort()
  running.value = false
  dlg.value.close()
}
async function run() {
  if (running.value) return
  running.value = true
  stage.value = '读取视频'
  progress.value = 0
  warning.value = ''
  controller = new AbortController()
  const { signal } = controller
  try {
    const result = await recognize(urlFor(item.value.id), { ...options.value }, signal, (s, n) => {
      if (!signal.aborted) {
        stage.value = s
        progress.value = n
      }
    })
    if (signal.aborted) return
    rows.value = result.rows
    warning.value = result.warnings.join('。')
  } catch (e) {
    if (!signal.aborted) warning.value = e.message
  } finally {
    if (!signal.aborted) running.value = false
  }
}
async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const current = item.value
    if (current.sub && !current.rows?.length) throw Error('原字幕尚未读取，请刷新后重试。')
    const merged = mergeRows(current.rows || [], rows.value)
    const result = await saveCaptions(current, toVtt(merged), undefined, true)
    emit('saved', { ...current, ...result })
    dlg.value.close()
  } catch (e) {
    warning.value = e.message
  } finally {
    saving.value = false
  }
}
function guard(e) {
  if (running.value || saving.value) {
    e.preventDefault()
    e.returnValue = ''
  }
}
window.addEventListener('beforeunload', guard)
onBeforeUnmount(() => {
  controller?.abort()
  window.removeEventListener('beforeunload', guard)
})
</script>
<style scoped>
.recog button {
  cursor: pointer;
  font: inherit;
  color: #e9eff5;
  background: transparent;
  border: 0;
}
.recog .head .icon {
  background: #1a2027;
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 8px;
  color: #c2ccd4;
}
.recog .actions .outline:hover,
.recog .head .icon:hover {
  background: #2b323b;
}
.desk .recog {
  width: 510px;
  background: #12161b;
  color: #edf1f5;
  padding: 24px;
  border: 1px solid #39434a;
  border-radius: 16px;
  margin: auto;
  max-width: calc(100vw - 24px);
  max-height: 90dvh;
}
.recog::backdrop {
  background: #06080ad9;
}
.head,
.actions,
.settings {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.head h2 {
  font-size: 1.23rem;
  margin: 0;
}
.head button {
  font-size: 1.3rem;
}
.recog p {
  font-size: 0.9rem;
  line-height: 1.65;
  color: #b7c0cc;
  overflow-wrap: anywhere;
  margin: 12px 0;
}
.recog .video-label {
  color: #e2e9f1;
}
.recog a,
.preview b {
  color: #c5f946;
}
.recog fieldset {
  border: 0;
  padding: 0;
  margin: 16px 0;
}
.recog legend {
  font-size: 0.88rem;
  color: #a8b3c3;
}
.recog fieldset label {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #1c2229;
  border: 1px solid #303943;
  border-radius: 8px;
  margin: 8px 0;
  padding: 11px;
  cursor: pointer;
}
.recog small {
  margin-left: auto;
  color: #afbac6;
}
.recog input,
.recog progress {
  accent-color: #c5f946;
}
.recog progress {
  width: 100%;
}
.settings label {
  flex: 1;
  font-size: 0.86rem;
  color: #bac3cc;
}
.settings select {
  width: 100%;
  display: block;
  color: white;
  background: #1c2229;
  border: 1px solid #414853;
  border-radius: 6px;
  padding: 9px;
  margin-top: 6px;
}
.recog .actions {
  justify-content: flex-end;
  margin-top: 20px;
}
.recog .actions button {
  border: 1px solid #444d55;
  border-radius: 7px;
  padding: 9px 15px;
  font-size: 0.94rem;
}
.recog .actions .primary {
  color: #101507;
  background: #c5f946;
  font-weight: 600;
}
.actions button:disabled {
  opacity: 0.45;
}
.preview {
  max-height: 38vh;
  overflow: auto;
  font-size: 0.91rem;
  overflow-wrap: anywhere;
}
.preview div {
  border-bottom: 1px solid #333941;
  padding: 9px 0;
}
.preview b {
  white-space: nowrap;
  margin-right: 6px;
}
.recog p[role='alert'] {
  color: #ffbf8f;
}
</style>
