<template>
  <main class="kb">
    <header class="intro">
      <div>
        <h1>跨视频知识库</h1>
        <p v-if="own">搜索 {{ personal.length }} 份视频字幕，点击片段回到原视频。</p>
        <p v-else>在 {{ librarySize }} 门示例课程的语音和画面文字中检索。</p>
      </div>
      <button class="alt import" @click="$emit('upload')">上传视频</button>
    </header>
    <div class="switcher">
      <button :aria-pressed="own" @click="switchMode(true)">我的视频</button>
      <button :aria-pressed="!own" @click="switchMode(false)">示例课程</button>
      <button class="alt quick" @click="importOpen = !importOpen" :aria-expanded="importOpen">
        导入本地字幕
      </button>
    </div>
    <AskVideos v-if="own && cloudSub.length" :items="cloudSub" :ready="cloud.ai" />
    <section v-if="demo && importOpen" class="local">
      <p>
        可多选 UTF-8 编码的 SRT 或 VTT 字幕。一起选择同名的 MP4 或 WebM
        文件，就能跳转播放。文件仅留在当前标签页，刷新后清空。
      </p>
      <div class="local-row">
        <input
          type="file"
          ref="picker"
          multiple
          accept=".srt,.vtt,.mp4,.webm"
          hidden
          @change="addFiles"
        />
        <button class="alt" :disabled="importing" @click="picker.click()">
          {{ importing ? '正在读取…' : '选择文件' }}
        </button>
        <span v-if="importMessage" role="status">{{ importMessage }}</span>
        <button
          v-for="item in imports"
          :key="item.id"
          class="chip local-file"
          :title="'移除 ' + item.name"
          @click="removeItem(item)"
        >
          {{ item.name }} ×
        </button>
      </div>
    </section>
    <form class="query" @submit.prevent="search()">
      <svg viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="7.5" />
        <path d="m16 16 5 5" />
      </svg>
      <input
        type="search"
        aria-label="跨视频搜索"
        v-model="query"
        placeholder="输入关键词，多个词用空格分隔"
        maxlength="80"
        autocomplete="off"
      />
      <button type="submit" :disabled="loading || !query.trim()">
        {{ loading ? '检索中…' : '搜索' }}
      </button>
    </form>
    <div class="picks">
      <template v-if="demo && !own"
        ><span>试试</span>
        <button
          type="button"
          class="chip"
          v-for="word in ['栈', '递归', '队列', 'Java', '栈 复杂度', '线程池']"
          :key="word"
          :class="{ active: word === submitted && source === 'ALL' }"
          @click="suggest(word)"
        >
          {{ word }}
        </button>
      </template>
      <span v-else>多个词用空格分隔，同一条字幕需包含所有关键词。</span>
    </div>
    <div class="line-up">
      <h2 aria-live="polite" v-if="submitted && !error">
        <span>{{ page.videoCount }}</span> 个视频 <i></i> <span>{{ page.total }}</span> 条片段
      </h2>
      <h2 v-else>检索结果</h2>
      <div class="filters" role="group" aria-label="按证据来源筛选">
        <button
          v-for="key in available"
          :key="key"
          :aria-pressed="source === key"
          @click="filter(key)"
        >
          {{ sources[key] }}
        </button>
      </div>
    </div>
    <div class="blank" v-if="error" role="alert">
      {{ error }} <button @click="search()" class="alt">重试</button>
    </div>
    <div v-else-if="!submitted" class="blank">
      {{
        loading ? '正在搜索…' : '输入关键词搜索。可以在工作台给视频添加字幕，或临时导入本地字幕。'
      }}
    </div>
    <div v-else-if="!page.hits.length" class="blank">
      <strong>没有找到“{{ submitted }}”</strong>
      <p>
        {{
          source !== 'ALL' ? '可切换到全部来源再试。' : '试试更短的关键词，或确认对应视频已有字幕。'
        }}
      </p>
      <button v-if="source !== 'ALL'" class="alt" @click="filter('ALL')">查看全部来源</button>
    </div>
    <div v-else class="workspace" :aria-busy="loading">
      <section class="hits" aria-label="匹配片段">
        <button
          v-for="(item, i) in page.hits"
          class="hit"
          :key="i"
          :aria-pressed="i === selected"
          @click="choose(i)"
        >
          <span class="thumb" v-if="item.cover" :class="item.cover">
            <svg v-if="item.cover === 'stack' || item.cover === 'jvm'" viewBox="0 0 24 24">
              <path d="m2 7 10-5 10 5-10 5zm0 5 10 5 10-5M2 17l10 5 10-5" />
            </svg>
            <svg v-else-if="item.cover === 'code'" viewBox="0 0 24 24">
              <path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16" />
            </svg>
            <svg v-else-if="item.cover === 'tree'" viewBox="0 0 24 24">
              <circle cx="12" cy="5" r="3" />
              <circle cx="5" cy="18" r="3" />
              <circle cx="19" cy="18" r="3" />
              <path d="M12 8v3H5v4m7-4h7v4" />
            </svg>
            <svg v-else viewBox="0 0 24 24">
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="M7 11h10M7 15h7" />
            </svg>
          </span>
          <span class="thumb" v-else
            ><svg viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="m10 9 5 3-5 3z" /></svg
          ></span>
          <span class="hit-content">
            <span class="filename">{{ item.filename }}</span>
            <span class="excerpt"
              ><template v-for="(part, j) in highlight(item.snippet, terms)" :key="j"
                ><mark v-if="part.mark">{{ part.text }}</mark
                ><template v-else>{{ part.text }}</template></template
              ></span
            >
            <span class="meta">
              <svg viewBox="0 0 24 24"><path d="m7 4 12 8-12 8z" /></svg>
              <time>{{ clock(item.startMs) }} – {{ clock(item.endMs) }}</time
              ><i></i> {{ sources[item.source]
              }}<span v-if="item.source !== 'SUB'">{{ item.source }}</span>
            </span>
          </span>
        </button>
        <button
          v-if="page.total > page.hits.length"
          :disabled="loading"
          class="alt load"
          @click="search(true)"
        >
          加载更多
        </button>
      </section>
      <aside ref="preview" v-if="picked" aria-label="片段详情" class="preview">
        <div class="preview-title">
          <span>片段详情</span>
          <div class="turn">
            <button
              aria-label="上一条"
              @click="choose(selected - 1, false)"
              :disabled="selected === 0"
            >
              <svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
            </button>
            <span>{{ selected + 1 }} / {{ page.hits.length }}</span>
            <button
              aria-label="下一条"
              @click="choose(selected + 1, false)"
              :disabled="selected >= page.hits.length - 1"
            >
              <svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          </div>
        </div>
        <video
          v-if="playUrl"
          ref="player"
          :key="playUrl"
          :src="playUrl"
          controls
          playsinline
          preload="metadata"
          @loadedmetadata="seek"
          @error="failed"
        />
        <KnowledgeSlide v-else-if="demo" :theme="picked.cover" />
        <div v-else-if="!videoError" class="loading">正在载入原片…</div>
        <p v-if="videoError" class="issue" role="alert">
          {{ videoError }}
          <button v-if="!demo" @click="choose(selected, false)" class="alt">重新加载</button>
        </p>
        <div class="detail">
          <div class="meta">
            <time>{{ clock(picked.startMs) }} – {{ clock(picked.endMs) }}</time
            ><i></i> {{ sources[picked.source]
            }}{{ picked.source === 'OCR' ? '文字' : picked.source === 'SUB' ? '原文' : '转写' }}
          </div>
          <h3>{{ picked.filename }}</h3>
          <blockquote>
            <template v-for="(part, j) in highlight(picked.snippet, terms)" :key="j"
              ><mark v-if="part.mark">{{ part.text }}</mark
              ><template v-else>{{ part.text }}</template></template
            >
          </blockquote>
          <div class="actions">
            <button v-if="playUrl" class="primary" @click="replay">从这里播放</button>
            <button type="button" class="alt" @click="copy">
              <svg viewBox="0 0 24 24">
                <rect x="8" y="8" width="13" height="13" rx="2" />
                <path d="M15 5V3H3v12h2" />
              </svg>
              {{ copyStatus || '复制引用' }}
            </button>
            <button v-if="!playUrl" class="alt" @click="saveNotes">导出检索结果</button>
          </div>
          <textarea
            v-if="manual"
            aria-label="引用文本"
            readonly
            :value="manual"
            @focus="$event.target.select()"
          ></textarea>
          <p v-if="demo && !own && picked.source !== 'SUB'" class="note">
            课程内容与时间戳为演示样例。
          </p>
          <p v-else-if="demo && !playUrl" class="note">和字幕同时导入同名视频，即可定位播放。</p>
          <button v-else class="export" @click="saveNotes">导出已加载的检索结果</button>
        </div>
        <button class="back" @click="returnToList">返回检索结果</button>
      </aside>
    </div>
  </main>
</template>
<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick, shallowRef } from 'vue'
import { apiRequest, captureAuthSession } from '../api.js'
import {
  clock,
  tokenize,
  highlight,
  sources,
  samples,
  searchLocal,
  readCaptions,
  citation,
} from '../knowledge.js'
import KnowledgeSlide from './KnowledgeSlide.vue'

import AskVideos from './AskVideos.vue'
import { urlFor } from '../vault.js'
const props = defineProps({
  demo: Boolean,
  active: Boolean,
  cloud: { type: Object, default: () => ({ items: [], ai: false }) },
})
defineEmits(['upload'])
const own = ref(false)
const cloudSub = computed(() => props.cloud.items.filter((x) => x.rows?.length))
const personal = computed(() => [...cloudSub.value, ...imports.value])
let chosenMode = false
function switchMode(mine, word = '') {
  chosenMode = true
  own.value = mine
  query.value = mine ? word : '栈'
  source.value = 'ALL'
  loading.value = false
  invalidate()
  searchId++
  submitted.value = ''
  page.value = empty()
  error.value = ''
  if (query.value) search()
}
function openCloud(item) {
  switchMode(true)
  if (item?.rows?.length) {
    const needle = item.rows[0].snippet.trim().split(/\s+/)[0].slice(0, 8)
    if (needle) {
      query.value = needle
      search()
    }
  }
  nextTick(() => {
    window.scrollTo({ top: 0 })
    document.querySelector('.kb .query input')?.focus({ preventScroll: true })
  })
}
defineExpose({ openCloud })
watch(cloudSub, (items) => {
  if (!chosenMode && items.length) {
    switchMode(true)
    return
  }
  if (own.value) {
    if (query.value.trim()) search()
    else switchMode(true)
  }
})
watch(
  () => props.active,
  (v) => {
    if (!v) player.value?.pause()
  },
)
const query = ref(props.demo ? '栈' : ''),
  submitted = ref(''),
  source = ref('ALL'),
  terms = ref([])
const imports = shallowRef([]),
  importOpen = ref(false),
  importing = ref(false),
  importMessage = ref(''),
  picker = ref()
const available = computed(() => (own.value ? ['ALL', 'ASR', 'OCR', 'SUB'] : ['ALL', 'ASR', 'OCR']))
const librarySize = new Set(samples.map((s) => s.mediaId)).size
const empty = () => ({ total: 0, videoCount: 0, hits: [] })
const page = shallowRef(empty()),
  error = ref(''),
  loading = ref(false),
  selected = ref(0)
const picked = computed(() => page.value.hits[selected.value])
const preview = ref(),
  player = ref(),
  playUrl = ref(''),
  videoError = ref(''),
  copyStatus = ref(''),
  manual = ref('')
let searchId = 0,
  videoId = 0,
  localId = 2000,
  closed = false,
  copyTimer
let searchAbort, playAbort, lastButton
function invalidate() {
  videoId++
  playAbort?.abort()
  player.value?.pause()
  playUrl.value = ''
  videoError.value = ''
  manual.value = ''
  copyStatus.value = ''
  clearTimeout(copyTimer)
}
async function search(more = false) {
  const text = more ? submitted.value : query.value.trim()
  const version = ++searchId
  searchAbort?.abort()
  searchAbort = new AbortController()
  const current = props.demo ? () => true : captureAuthSession()
  const offset = more ? page.value.hits.length : 0
  if (!more) {
    invalidate()
    page.value = empty()
    selected.value = 0
    submitted.value = ''
  }
  error.value = ''
  loading.value = true
  try {
    const words = tokenize(text)
    let result
    if (props.demo) {
      const corpus = own.value ? personal.value.flatMap((x) => x.rows) : samples
      result = searchLocal(corpus, words, source.value, offset)
    } else {
      const params = new URLSearchParams({ query: text, source: source.value, offset })
      const res = await apiRequest('/analysis/knowledge?' + params, { signal: searchAbort.signal })
      if (!res.ok) throw Error((await res.text()) || '检索失败')
      result = await res.json()
    }
    if (closed || version !== searchId || !current()) return
    terms.value = words
    submitted.value = text
    page.value = more ? { ...result, hits: [...page.value.hits, ...result.hits] } : result
    if (!more && result.hits.length) choose(0, false)
  } catch (e) {
    if (version === searchId && current() && !closed) error.value = e.message
  } finally {
    if (version === searchId && !closed) loading.value = false
  }
}
function suggest(word) {
  query.value = word
  source.value = 'ALL'
  search()
}
function filter(key) {
  source.value = key
  if (query.value.trim()) search()
  else {
    invalidate()
    page.value = empty()
    submitted.value = ''
    error.value = ''
    searchAbort?.abort()
    searchId++
    loading.value = false
  }
}
async function choose(i, scroll = true) {
  const hit = page.value.hits[i]
  if (!hit) return
  if (scroll) lastButton = document.activeElement
  invalidate()
  const version = videoId
  selected.value = i
  if (scroll)
    nextTick(() => {
      const panel = preview.value
      if (!panel) return
      if (
        window.matchMedia('(max-width: 820px)').matches ||
        panel.getBoundingClientRect().bottom < 100
      ) {
        panel.scrollIntoView({ block: 'start' })
      }
    })
  if (props.demo) {
    playUrl.value = cloudSub.value.some((v) => v.id === hit.mediaId)
      ? urlFor(hit.mediaId)
      : imports.value.find((f) => f.id === hit.mediaId)?.url || ''
    await nextTick()
    if (version === videoId) seek()
    return
  }
  const current = captureAuthSession()
  playAbort = new AbortController()
  try {
    const response = await apiRequest('/media/playback?id=' + encodeURIComponent(hit.mediaId), {
      signal: playAbort.signal,
    })
    if (!response.ok) throw Error('原片暂时无法加载，请重试。')
    const url = await response.text()
    if (!url) throw Error('暂时没有可播放的原片。')
    if (version === videoId && current() && !closed) {
      playUrl.value = url
      await nextTick()
      seek()
    }
  } catch (e) {
    if (version === videoId && current() && !closed) videoError.value = e.message
  }
}
function seek() {
  const video = player.value
  if (!video || !video.readyState || !picked.value) return
  const start = picked.value.startMs / 1000
  if (Number.isFinite(video.duration) && start >= video.duration) {
    videoError.value = '该时间戳超出视频时长，请核对文件。'
    return
  }
  video.currentTime = start
}
function failed() {
  videoError.value = '原片暂时无法播放，仍可查看文字证据。'
}
function replay() {
  seek()
  if (!videoError.value) player.value?.play().catch(failed)
}
function returnToList() {
  const target = lastButton?.isConnected
    ? lastButton
    : preview.value?.parentElement.querySelector('.hit[aria-pressed="true"]')
  target?.focus()
  target?.scrollIntoView({ block: 'center' })
}
async function copy() {
  const hit = picked.value
  const text = citation(hit)
  try {
    await navigator.clipboard.writeText(text)
    if (picked.value === hit) copyStatus.value = '引用已复制'
  } catch {
    if (picked.value === hit) {
      copyStatus.value = '请手动复制'
      manual.value = text
    }
  }
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copyStatus.value = ''), 2200)
}
function saveNotes() {
  const note = [
    '检索词　' + submitted.value,
    '已加载 ' + page.value.hits.length + ' 条，共 ' + page.value.total + ' 条',
    ...page.value.hits.map(citation),
  ].join('\n\n')
  const url = URL.createObjectURL(new Blob([note], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'DOVideo-检索摘录.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
const base = (name) => name.replace(/\.[^.]+$/, '').toLowerCase()
async function addFiles(event) {
  const files = [...event.target.files]
  event.target.value = ''
  if (!files.length) return
  importing.value = true
  importMessage.value = ''
  const additions = []
  let ignored = 0
  const captions = files.filter((f) => /\.(srt|vtt)$/i.test(f.name))
  const videos = files.filter((f) => /\.(mp4|webm)$/i.test(f.name))
  for (const file of captions) {
    if (imports.value.length + additions.length >= 12 || file.size > 2 * 1024 * 1024) {
      ignored++
      continue
    }
    try {
      const id = ++localId
      const video = videos.find((f) => base(f.name) === base(file.name))
      const rows = readCaptions(await file.text(), video?.name || file.name, id)
      if (closed) {
        additions.forEach((f) => {
          if (f.url) URL.revokeObjectURL(f.url)
        })
        return
      }
      if (!rows.length || rows.length > 15000) {
        ignored++
        continue
      }
      additions.push({ id, rows, name: file.name, url: video ? URL.createObjectURL(video) : '' })
    } catch {
      ignored++
    }
  }
  if (closed) return
  imports.value = [...imports.value, ...additions]
  importing.value = false
  importMessage.value = additions.length
    ? '已导入 ' + additions.length + ' 份，请搜索字幕中的词。'
    : '请选择有效的 SRT 或 VTT 字幕。'
  if (ignored)
    importMessage.value += ' 跳过 ' + ignored + ' 份，每份最多 2 MB、15000 条，共 12 份。'
  if (additions.length) {
    switchMode(true, own.value ? query.value : '')
  }
}
function removeItem(item) {
  imports.value = imports.value.filter((x) => x !== item)
  if (item.url) URL.revokeObjectURL(item.url)
  importMessage.value = ''
  if (own.value) switchMode(true, query.value)
}
onMounted(() => {
  if (cloudSub.value.length) switchMode(true)
  else if (props.demo) search()
})
onBeforeUnmount(() => {
  closed = true
  searchId++
  searchAbort?.abort()
  invalidate()
  imports.value.forEach((i) => {
    if (i.url) URL.revokeObjectURL(i.url)
  })
})
</script>
<style scoped src="./knowledge.css"></style>

<style scoped>
.switcher {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 24px 0 10px;
  flex-wrap: wrap;
}
.switcher button {
  border-radius: 8px;
  padding: 8px 15px;
  color: #c2c7d0;
  border: 1px solid #363c45;
  font-size: 0.94rem;
}
.switcher button[aria-pressed='true'] {
  border-color: #89ac3b;
  color: #c5f946;
  background: #222b18;
}
.switcher .quick {
  margin-left: auto;
}
@media (max-width: 600px) {
  .switcher {
    gap: 6px;
  }
  .switcher button,
  .switcher .quick {
    font-size: 0.88rem;
    padding: 7px 9px;
  }
  .switcher .quick {
    margin-left: 0;
  }
  .intro h1 {
    font-size: 1.55rem;
  }
}
</style>
