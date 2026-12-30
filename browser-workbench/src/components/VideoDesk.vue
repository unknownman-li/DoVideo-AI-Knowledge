<template>
  <div
    class="desk"
    @dragover.prevent="drag = true"
    @dragleave.self="drag = false"
    @drop.prevent="drop"
  >
    <section class="upzone" :class="{ drag }" @dragleave="exitDrag">
      <div class="lead">
        <h1>视频工作台</h1>
        <p>上传视频，搜索字幕，回到你想看的那一秒。</p>
        <div class="actions">
          <button class="primary" :disabled="busy || !ready || loading" @click="picker.click()">
            <svg viewBox="0 0 24 24"><path d="M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5" /></svg>
            {{ busy ? '上传中…' : '上传视频' }}
          </button>
          <span class="drag-tip">或将视频拖到这里</span>
        </div>
        <p class="fine">MP4、WebM、MOV、M4V · 单个最多 2 GB · 可同时选择同名 SRT / VTT 字幕</p>
        <input
          hidden
          type="file"
          multiple
          ref="picker"
          accept=".mp4,.webm,.mov,.m4v,.srt,.vtt"
          @change="picked"
          aria-label="选择要上传的视频"
        />
      </div>
      <svg aria-hidden="true" class="scene" viewBox="0 0 396 224" fill="none">
        <defs>
          <linearGradient id="dvCard" x1="0" x2=".68" y1="0" y2="1">
            <stop stop-color="#a9db39" stop-opacity=".42" />
            <stop offset="1" stop-color="#1c271d" stop-opacity=".94" />
          </linearGradient>
          <linearGradient id="dvEdge" x1="0" x2=".9" y1="0" y2=".6">
            <stop stop-color="#efffc6" />
            <stop offset="1" stop-color="#b4e644" stop-opacity=".45" />
          </linearGradient>
          <pattern id="dvDots" width="15" height="15" patternUnits="userSpaceOnUse">
            <circle r="1.1" cx="4" cy="4" fill="#c5f946" opacity=".25" />
          </pattern>
        </defs>
        <path d="M0 8H396V216H0z" fill="url(#dvDots)" />
        <g transform="translate(75 46) rotate(-8 119 67)">
          <rect
            x="19"
            y="-4"
            width="220"
            height="134"
            rx="17"
            fill="#303e27"
            stroke="#6f8d44"
            stroke-width="1.5"
            transform="rotate(18 129 63)"
          />
          <rect
            x="7"
            y="0"
            width="222"
            height="136"
            rx="17"
            fill="#233022"
            stroke="#8dae50"
            stroke-width="1.5"
            transform="rotate(9 115 67)"
          />
          <rect
            width="222"
            height="136"
            rx="16"
            fill="url(#dvCard)"
            stroke="url(#dvEdge)"
            stroke-width="2"
          />
          <path d="M97 43Q97 38 102 41L137 61Q141 64 137 67L102 88Q97 91 97 85Z" fill="#c5f946" />
          <path d="M20 115H202" stroke="#97ab70" stroke-width="3" stroke-linecap="round" />
          <path d="M20 115H92" stroke="#c5f946" stroke-width="3" stroke-linecap="round" />
          <circle cx="92" cy="115" r="5" fill="#c5f946" />
        </g>
        <g transform="translate(236 138)">
          <rect width="106" height="48" rx="12" fill="#c5f946" />
          <path
            v-for="(h, i) in [5, 10, 17, 27, 14, 6, 16, 25, 32, 16, 8, 19, 11, 5]"
            :key="i"
            :d="'M' + (14 + 6 * i) + ' ' + (24 - h / 2) + 'v' + h"
            stroke="#263118"
            stroke-width="3"
            stroke-linecap="round"
          />
        </g>
      </svg>
    </section>
    <div class="privacy">
      <svg viewBox="0 0 24 24">
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></svg
      >视频保存在当前账号的私有空间。无字幕视频可点击「语音与画面识别」，在本机提取内容。
    </div>
    <div v-if="busy" class="status transfer" role="status">
      <div>
        <b>{{ stage }}</b> {{ progress }}%　{{ uploadName }}
      </div>
      <button @click="controller?.abort()">取消上传</button>
      <progress max="100" :value="progress" />
    </div>
    <div
      v-if="notice"
      class="status"
      :class="{ bad: problem }"
      :role="problem ? 'alert' : 'status'"
    >
      <span>{{ notice }}</span>
      <button class="icon" aria-label="关闭提示" @click="notice = ''">×</button>
    </div>
    <div class="head">
      <h2>
        我的视频 <span>{{ videos.length }}</span>
      </h2>
      <div class="tools">
        <label
          ><svg viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="m16 16 5 5" />
          </svg>
          <input type="search" v-model="query" aria-label="搜索视频名称" placeholder="搜索视频名称"
        /></label>
        <button
          class="icon"
          aria-label="刷新视频列表"
          title="刷新视频列表"
          :disabled="busy || loading || attaching || deleting"
          @click="refresh()"
        >
          <svg viewBox="0 0 24 24"><path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6" /></svg>
        </button>
      </div>
    </div>
    <div v-if="loading" class="empty">正在读取视频…</div>
    <div class="empty" v-else-if="loadError" role="alert">
      {{ loadError }} <button @click="refresh()">重试</button>
    </div>
    <div v-else-if="!filtered.length" class="empty">
      <template v-if="query"
        >没有匹配的视频。<button @click="query = ''">清空搜索</button></template
      >
      <template v-else
        >还没有上传视频。<button @click="picker.click()" :disabled="busy || !ready">
          选择第一个视频
        </button></template
      >
    </div>
    <div v-else class="grid">
      <article v-for="(v, i) in filtered" :key="v.id">
        <button class="cover" @click="play(v)" :aria-label="'播放 ' + v.name">
          <video
            v-if="i < 8"
            muted
            playsinline
            :preload="i < 4 ? 'metadata' : 'none'"
            :src="urlFor(v.id) + '#t=0.1'"
          />
          <span class="play"
            ><svg viewBox="0 0 24 24"><path d="M6 4v16l14-8Z" fill="currentColor" /></svg
          ></span>
          <span v-if="v.duration" class="duration">{{ clock(v.duration * 1000) }}</span>
        </button>
        <div class="cardtext">
          <button class="name" :title="v.name" @click="play(v)">{{ v.name }}</button>
          <div class="details">
            {{ size(v.size) }} · {{ new Date(v.created).toLocaleDateString('zh-CN') }}
            <span :class="{ ok: v.sub }">{{ v.sub ? '已存字幕' : '无字幕' }}</span>
          </div>
          <button
            class="analyze"
            @click="recognition.open(v)"
            :disabled="attaching || deleting || loading || busy"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7V4h4m10 0h4v3M3 17v3h4m10 0h4v-3M7 11v2m3-5v8m4-10v12m3-7v2" />
            </svg>
            语音与画面识别
          </button>
          <div class="cardactions">
            <button class="small" @click="play(v)">播放</button>
            <button class="small" @click="attach(v)" :disabled="attaching">
              {{ v.sub ? '更换字幕' : '添加字幕' }}
            </button>
            <button class="small" v-if="v.sub" @click="toLibrary(v)">知识库</button>
            <button
              class="icon danger"
              aria-label="删除视频"
              title="删除视频"
              :disabled="attaching"
              @click="confirmDelete(v)"
            >
              <svg viewBox="0 0 24 24">
                <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7" />
              </svg>
            </button>
          </div>
        </div>
      </article>
    </div>
    <input
      type="file"
      hidden
      ref="subPicker"
      accept=".srt,.vtt"
      aria-label="选择视频字幕"
      @change="attached"
    />
    <div class="sample" v-if="!query">
      <div class="tree">
        <svg viewBox="0 0 88 48" fill="none">
          <path d="M44 12v9H20v13m24-13h24v13" stroke="currentColor" stroke-width="2.5" />
          <circle cx="44" cy="10" r="7" />
          <circle cx="20" cy="37" r="7" />
          <circle cx="68" cy="37" r="7" />
        </svg>
      </div>
      <div>
        <h3>数据结构 · 二叉树遍历</h3>
        <p>示例课程 · 体验带时间戳的分析报告</p>
      </div>
      <button class="outline" @click="$emit('sample')">查看示例分析</button>
    </div>
    <RecognitionDialog ref="recognition" @saved="recognized" />
    <dialog
      ref="removeDlg"
      class="confirm"
      @close="removing = null"
      @cancel="deleting && $event.preventDefault()"
    >
      <template v-if="removing"
        ><h2>删除视频？</h2>
        <p>将同时删除「{{ removing.name }}」及其字幕。此操作无法撤销。</p>
        <p v-if="deletionError" role="alert">{{ deletionError }}</p>
        <div class="actions">
          <button class="outline" @click="removeDlg.close()" :disabled="deleting">取消</button
          ><button class="outline danger" @click="remove()" :disabled="deleting">
            {{ deleting ? '正在删除…' : '确认删除' }}
          </button>
        </div>
      </template>
    </dialog>
    <dialog class="viewer" ref="dialog" @close="closePlayer">
      <template v-if="playing">
        <div class="head">
          <h2 :title="playing.name">{{ playing.name }}</h2>
          <button class="icon" @click="dialog.close()" aria-label="关闭播放器">×</button>
        </div>
        <video
          :src="urlFor(playing.id)"
          :key="playing.id"
          ref="player"
          controls
          autoplay
          playsinline
          preload="metadata"
          @error="playError = true"
        >
          <track
            v-if="track"
            :key="track"
            :src="track"
            kind="subtitles"
            label="原字幕"
            srclang="zh"
            default
          />
        </video>
        <p class="err" v-if="playError">
          浏览器无法播放此编码。可以下载原片，或转为 H.264 编码的 MP4 再上传。
        </p>
        <div class="actions">
          <button v-if="playing.sub" class="primary" @click="toLibrary(playing)">搜索字幕</button>
          <button class="outline" :disabled="attaching" @click="attach(playing)">
            {{ playing.sub ? '更换字幕' : '添加字幕' }}
          </button>
          <a :href="urlFor(playing.id)" :download="playing.name" class="outline">下载原片</a>
        </div>
        <p v-if="playNotice">{{ playNotice }}</p>
        <div v-if="playing.rows?.length" class="cue-list">
          <button
            v-for="row in playing.rows.slice(0, showRows)"
            :key="row.startMs + '-' + row.snippet"
            @click="seek(row)"
          >
            <time>{{ clock(row.startMs) }}</time> <span>{{ row.snippet }}</span>
          </button>
          <button v-if="playing.rows.length > showRows" @click="showRows += 80">更多字幕</button>
        </div>
      </template>
    </dialog>
  </div>
</template>
<script setup>
import RecognitionDialog from './RecognitionDialog.vue'

import { computed, nextTick, ref, watch, onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { call, sendVideo, urlFor, autoCaptions, saveCaptions, trackURL } from '../vault.js'
import { readCaptions, clock } from '../knowledge.js'
const emit = defineEmits(['sample', 'library', 'update'])
const props = defineProps({ active: Boolean })
const picker = ref(),
  subPicker = ref(),
  dialog = ref(),
  player = ref(),
  removeDlg = ref()
const videos = shallowRef([]),
  query = ref(''),
  notice = ref(''),
  problem = ref(false),
  loadError = ref('')
const busy = ref(false),
  loading = ref(false),
  ready = ref(false),
  stage = ref(''),
  progress = ref(0),
  uploadName = ref(''),
  drag = ref(false)
const playing = shallowRef(null),
  track = ref(''),
  playError = ref(false),
  playNotice = ref(''),
  showRows = ref(80)
const removing = ref(null),
  deletionError = ref(''),
  deleting = ref(false),
  attaching = ref(false)
const ai = ref(false)
const recognition = ref()
function recognized(next) {
  broadcast(videos.value.map((v) => (v.id === next.id ? next : v)))
  inform('已保存到知识库。点击视频下方的「知识库」即可检索、总结和提问。')
}
const filtered = computed(() =>
  videos.value.filter((v) => v.name.toLowerCase().includes(query.value.toLowerCase().trim())),
)
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB')
let controller,
  attachTo,
  version = 0
function inform(msg, bad = false) {
  notice.value = msg
  problem.value = bad
}
function broadcast(items) {
  videos.value = items
  emit('update', { items, ai: ai.value })
}
async function refresh() {
  const token = ++version
  loading.value = true
  loadError.value = ''
  try {
    const res = await call('/api/videos')
    if (token !== version) return
    ai.value = res.ai
    ready.value = true
    let errors = 0
    const remaining = res.videos.filter((x) => x.sub)
    const workers = Array.from({ length: Math.min(4, remaining.length) }, async () => {
      while (remaining.length && token === version) {
        const v = remaining.shift()
        try {
          const existing = videos.value.find((x) => x.id === v.id && v.sub === x.sub && x.rows)
          v.rows =
            existing?.rows ||
            readCaptions(await call(urlFor(v.id) + '/captions', { text: true }), v.name, v.id)
        } catch {
          errors++
        }
      }
    })
    await Promise.all(workers)
    if (token !== version) return
    broadcast(res.videos)
    if (errors) inform('有 ' + errors + ' 份字幕未读到，请刷新列表重试。', true)
  } catch (e) {
    if (token === version) {
      loadError.value = e.message
      ready.value = false
    }
  } finally {
    if (token === version) loading.value = false
  }
}
defineExpose({
  chooseFile() {
    if (!busy.value && !loading.value && ready.value) picker.value?.click()
  },
})
function exitDrag(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) drag.value = false
}
function drop(event) {
  drag.value = false
  if (!busy.value && ready.value && !loading.value) start([...event.dataTransfer.files])
  else inform('当前视频列表或上传任务尚未完成，请稍后再试。', true)
}
function picked(event) {
  const list = [...event.target.files]
  event.target.value = ''
  start(list)
}
const stem = (name) => name.replace(/\.[^.]+$/, '').toLowerCase()
async function start(files) {
  if (busy.value || !files.length) return
  const batch = files.filter((f) => /\.(mp4|webm|m4v|mov)$/i.test(f.name))
  if (!batch.length)
    return inform('请选择 MP4、WebM、MOV 或 M4V 视频。已有视频可点击卡片上的「添加字幕」。', true)
  const captions = files.filter((f) => /\.(srt|vtt)$/i.test(f.name))
  controller = new AbortController()
  const signal = controller.signal
  busy.value = true
  query.value = ''
  notice.value = ''
  const issues = []
  let count = 0,
    subs = 0
  if (files.length > batch.length + captions.length) issues.push('已跳过不支持的文件。')
  if (captions.some((sub) => !batch.some((v) => stem(v.name) === stem(sub.name))))
    issues.push('未匹配的字幕可在视频卡片上单独添加。')
  try {
    for (const [i, file] of batch.entries()) {
      uploadName.value = file.name
      progress.value = 0
      stage.value = '上传 ' + (i + 1) + ' / ' + batch.length
      try {
        const item = await sendVideo(file, signal, (n) => (progress.value = n))
        count++
        stage.value = '检查字幕'
        const side = captions.find((c) => stem(c.name) === stem(file.name))
        try {
          if (side?.size > 2097152) throw Error('字幕超过 2 MB。')
          const sub = await autoCaptions(item, file, side, signal)
          if (sub) {
            Object.assign(item, sub)
            subs++
          }
        } catch (e) {
          if (!signal.aborted)
            issues.push(item.name + ' 已保存，' + (side ? e.message : '未能读取内嵌字幕。'))
        }
        broadcast([item, ...videos.value.filter((v) => v.id !== item.id)])
      } catch (e) {
        if (!signal.aborted) issues.push(file.name + ' · ' + e.message)
      }
      if (signal.aborted) break
    }
    inform(
      (signal.aborted ? '已取消。' : '') +
        (count
          ? '已保存 ' +
            count +
            ' 个视频。' +
            (subs ? subs + ' 份字幕已加入知识库。' : '可点击「语音与画面识别」生成字幕。')
          : '') +
        issues.join(' '),
      Boolean(issues.length),
    )
    if (signal.aborted || issues.length) await refresh()
  } finally {
    busy.value = false
    controller = null
  }
}
function attach(v) {
  attachTo = v
  subPicker.value.click()
}
async function attached(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file || !attachTo) return
  const v = attachTo
  attaching.value = true
  try {
    if (!/\.(srt|vtt)$/i.test(file.name) || file.size > 2097152)
      throw Error('请选择 2 MB 以内的 SRT 或 VTT 字幕。')
    const result = await saveCaptions(v, file)
    const next = { ...v, ...result }
    broadcast(videos.value.map((x) => (x.id === v.id ? next : x)))
    if (playing.value?.id === v.id) {
      playing.value = next
      updateTrack(next)
    }
    inform('已保存 ' + result.rows.length + ' 条字幕，可在知识库搜索。')
    playNotice.value = notice.value
  } catch (err) {
    inform(err.message, true)
    playNotice.value = err.message
  } finally {
    attaching.value = false
  }
}
function updateTrack(v) {
  if (track.value) URL.revokeObjectURL(track.value)
  track.value = v.rows?.length ? trackURL(v.rows) : ''
}
async function play(v) {
  playing.value = v
  showRows.value = 80
  playError.value = false
  playNotice.value = ''
  updateTrack(v)
  await nextTick()
  dialog.value.showModal()
}
function closePlayer() {
  player.value?.pause()
  playing.value = null
  updateTrack({})
}
function seek(row) {
  player.value.currentTime = row.startMs / 1000
  player.value.play().catch(() => {})
}
function toLibrary(v) {
  if (dialog.value?.open) dialog.value.close()
  emit('library', v)
}
function confirmDelete(v) {
  deletionError.value = ''
  removing.value = v
  removeDlg.value.showModal()
}
async function remove() {
  if (!removing.value || deleting.value) return
  const id = removing.value.id
  deleting.value = true
  try {
    await call(urlFor(id), { method: 'DELETE' })
    broadcast(videos.value.filter((x) => x.id !== id))
    removeDlg.value.close()
    inform('已删除视频和对应字幕。')
  } catch (e) {
    deletionError.value = e.message
  } finally {
    deleting.value = false
  }
}
watch(
  () => props.active,
  (active) => {
    if (!active && dialog.value?.open) dialog.value.close()
  },
)
function guard(e) {
  if (busy.value || attaching.value) {
    e.preventDefault()
    e.returnValue = ''
  }
}
function outside(e) {
  if (!e.target.closest?.('.desk')) drag.value = false
}
onMounted(() => {
  window.addEventListener('dragend', outside)
  window.addEventListener('drop', outside)
  refresh()
  window.addEventListener('beforeunload', guard)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragend', outside)
  window.removeEventListener('drop', outside)
  version++
  controller?.abort()
  closePlayer()
  window.removeEventListener('beforeunload', guard)
})
</script>
<style scoped src="./video-desk.css"></style>
