<template>
  <details class="ask">
    <summary>
      字幕总结与跨视频问答 <span>{{ ready ? 'DeepSeek' : '等待配置 DeepSeek' }}</span>
    </summary>
    <p v-if="!ready">当前可以搜索、引用和回放字幕。配置模型后，可在这里选择视频生成总结或提问。</p>
    <form v-else @submit.prevent="ask">
      <p>
        选择最多 8 个视频。提交后，所选视频的字幕文本和问题将交给 DeepSeek
        处理，可能产生费用。原片不会发送。
      </p>
      <label v-for="v in items" :key="v.id"
        ><input
          type="checkbox"
          :value="v.id"
          v-model="selected"
          :disabled="busy || (!selected.includes(v.id) && selected.length >= 8)"
        />
        {{ v.name }}</label
      >
      <textarea
        aria-label="对所选视频提问"
        v-model="question"
        maxlength="600"
        rows="2"
        :disabled="busy"
        placeholder="留空则总结所选内容，也可以输入问题"
      ></textarea>
      <button class="primary" :disabled="!selected.length || busy">
        {{ busy ? '处理中…' : question.trim() ? '发送问题' : '生成总结' }}
      </button>
      <p v-if="warning" role="alert">{{ warning }}</p>
      <div v-if="answer" class="answer" aria-live="polite">
        <p v-for="(name, i) in names" :key="i">{{ i + 1 }} · {{ name }}</p>
        <p v-if="partial">字幕较长，回答仅参考了各视频的前段内容。</p>
        {{ answer }}
      </div>
    </form>
  </details>
</template>
<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import { call } from '../vault.js'
const props = defineProps({ items: Array, ready: Boolean })
const selected = ref([]),
  question = ref(''),
  busy = ref(false),
  warning = ref(''),
  answer = ref(''),
  names = ref([]),
  partial = ref(false)
let controller
watch(
  () => props.items,
  () => {
    controller?.abort()
    selected.value = []
    answer.value = ''
    warning.value = ''
  },
)
onBeforeUnmount(() => controller?.abort())
async function ask() {
  if (!props.ready || !selected.value.length || busy.value) return
  busy.value = true
  warning.value = ''
  answer.value = ''
  const ids = [...selected.value]
  names.value = ids.map((id) => props.items.find((v) => v.id === id).name)
  controller = new AbortController()
  try {
    const res = await call('/api/ask', {
      method: 'POST',
      body: {
        ids,
        question:
          question.value.trim() ||
          (ids.length === 1
            ? '请用一句话概括这段视频的核心内容，再按时间顺序列出 3 到 5 个要点，每条标明对应字幕的起始秒数。只总结本片，不作跨视频比较。'
            : '按视频归纳要点，列出共同主题与区别。'),
      },
      signal: controller.signal,
    })
    answer.value = res.answer
    partial.value = res.partial
  } catch (e) {
    if (!controller.signal.aborted) warning.value = e.message
  } finally {
    busy.value = false
  }
}
</script>
<style scoped>
.ask {
  border: 1px solid #30353e;
  border-radius: 10px;
  padding: 13px 16px;
  margin: 16px 0 0;
  background: #13161b;
}
summary {
  cursor: pointer;
}
summary span {
  font-size: 0.88rem;
  color: #b7c1cd;
  margin-left: 12px;
}
p,
label {
  display: block;
  margin: 10px 0;
  color: #b8bfcc;
  overflow-wrap: anywhere;
}
input {
  accent-color: #c5f946;
}
textarea {
  width: 100%;
  border: 1px solid #424650;
  padding: 12px;
  border-radius: 8px;
  background: #0c0f14;
  margin: 6px 0;
  color: white;
}
.answer {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding-top: 12px;
}
.ask button {
  margin: 6px 0 0;
}
</style>
