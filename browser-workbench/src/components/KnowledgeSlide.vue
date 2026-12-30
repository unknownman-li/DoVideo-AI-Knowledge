<template>
  <svg
    :viewBox="'0 0 480 228'"
    role="img"
    :aria-label="labels[theme][0] + ' 示意图'"
    :style="{ color: labels[theme][2] }"
    class="scene"
  >
    <defs>
      <pattern :id="uid + 'grid'" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r=".93" fill="currentColor" opacity=".22" />
      </pattern>
      <linearGradient :id="uid + 'bg'" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="currentColor" stop-opacity=".15" />
        <stop offset="100%" stop-color="currentColor" stop-opacity=".025" />
      </linearGradient>
      <linearGradient :id="uid + 'fade'">
        <stop stop-color="currentColor" stop-opacity=".14" />
        <stop offset="100%" stop-color="currentColor" stop-opacity=".36" />
      </linearGradient>
    </defs>
    <rect width="480" height="228" fill="#11151c" />
    <rect width="480" height="228" :fill="'url(#' + uid + 'bg)'" />
    <rect width="480" height="228" :fill="'url(#' + uid + 'grid)'" />
    <g font-family="system-ui, sans-serif">
      <text
        x="28"
        y="55"
        font-family="monospace"
        font-weight="600"
        font-size="13"
        letter-spacing="2"
        fill="currentColor"
      >
        {{ labels[theme][1] }}
      </text>
      <text x="27" y="106" font-size="32" font-weight="720" fill="#f3f6f8">
        {{ labels[theme][0] }}
      </text>
      <text x="28" y="143" font-size="16" fill="#d6dcdf">{{ labels[theme][3] }}</text>
      <text x="28" y="202" font-size="12" fill="#a5afb7" letter-spacing="2">
        DOVIDEO / 示例课件
      </text>
    </g>
    <g v-if="theme === 'tree'" stroke="currentColor" stroke-width="2">
      <path
        fill="none"
        d="M341 52 284 108 252 170M341 52 398 108 430 170M284 108 317 170M398 108 366 170"
        opacity=".65"
      />
      <g
        v-for="([x, y, n], i) in [
          [341, 52, 'A'],
          [284, 108, 'B'],
          [398, 108, 'C'],
          [252, 170, 'D'],
          [317, 170, 'E'],
          [366, 170, 'F'],
          [430, 170, 'G'],
        ]"
        :key="n"
      >
        <circle :cx="x" :cy="y" r="19" :fill="i === 0 ? 'currentColor' : '#222a38'" />
        <text
          :x="x"
          :y="y + 6"
          font-family="monospace"
          font-size="18"
          :fill="i === 0 ? '#161925' : '#eee'"
          text-anchor="middle"
          stroke="none"
        >
          {{ n }}
        </text>
      </g>
    </g>
    <g v-else-if="theme === 'code'" font-family="monospace" font-size="34" font-weight="700">
      <rect
        x="224"
        y="42"
        width="226"
        height="141"
        rx="14"
        fill="#11131d"
        stroke="currentColor"
        stroke-opacity=".47"
      />
      <text x="250" y="82" font-size="14" fill="#b3bdcb">isValid ( )</text>
      <text x="250" y="142" fill="currentColor" letter-spacing="8">{[()]}</text>
    </g>
    <g v-else-if="theme === 'queue'" stroke="currentColor" stroke-width="2">
      <rect
        v-for="i in 3"
        :key="i"
        :x="174 + i * 60"
        y="84"
        width="49"
        height="60"
        rx="7"
        :fill="i === 3 ? 'currentColor' : 'url(#' + uid + 'fade)'"
      />
      <path d="M213 114h12m-8-8 8 8-8 8m198-8h30m-8-8 8 8-8 8" fill="none" />
    </g>
    <g v-else-if="theme === 'sub'" fill="currentColor">
      <rect
        x="249"
        y="50"
        width="184"
        height="128"
        rx="12"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <path d="m327 73 36 22-36 22zM276 135h130v5H276zm20 16h90v5h-90z" />
    </g>
    <g
      v-else
      transform="translate(340 115)"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linejoin="round"
    >
      <g v-for="(dy, i) in [46, 2, -42]" :key="dy" :transform="'translate(0 ' + dy + ')'">
        <path d="M-89 0 0 36 89 0v13L0 49-89 13Z" fill="#151b24" />
        <path d="M0 36 89 0v13L0 49Z" fill="currentColor" opacity=".42" />
        <path d="M-89 0 0 -36 89 0 0 36Z" :fill="i === 2 ? 'currentColor' : '#253034'" />
        <path v-if="i < 2" d="M-89 0 0 -36 89 0 0 36Z" :fill="'url(#' + uid + 'fade)'" />
        <path d="M-74 12l10 4" stroke-width="3" stroke-linecap="round" />
      </g>
      <text
        x="0"
        y="-37"
        font-family="monospace"
        font-size="15"
        font-weight="bold"
        text-anchor="middle"
        fill="#151b1b"
        stroke="none"
      >
        {{ theme === 'jvm' ? 'method()' : 'TOP' }}
      </text>
    </g>
  </svg>
</template>
<script setup>
import { useId } from 'vue'
defineProps({ theme: String })
const uid = 'slide' + useId()
const labels = {
  stack: ['栈与队列', 'DATA STRUCTURES', '#c4f760', '后进先出 · 先进先出'],
  jvm: ['虚拟机栈', 'JAVA / JVM', '#aeabff', '方法调用与栈帧'],
  code: ['括号匹配', 'ALGORITHMS', '#ffbd87', '用栈检查嵌套顺序'],
  tree: ['二叉树遍历', 'BINARY TREE', '#81d6fc', '递归与迭代'],
  queue: ['线程池', 'CONCURRENCY', '#61e6cf', '任务提交与排队'],
  sub: ['本地字幕', 'CAPTIONS', '#8cc5ff', '仅在此标签页读取'],
}
</script>
<style scoped>
.scene {
  width: 100%;
  display: block;
  aspect-ratio: 480/228;
}
</style>
