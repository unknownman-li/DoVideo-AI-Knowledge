export const PAGE_SIZE = 24
export const sources = { ALL: '全部', ASR: '语音', OCR: '画面', SUB: '字幕' }

export function clock(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const hh = Math.floor(seconds / 3600)
  return [...(hh ? [hh] : []), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function tokenize(input) {
  const parts = [...new Set(input.toLowerCase().trim().split(/\s+/u).filter(Boolean))]
  if (!parts.length || [...input].length > 80) throw Error('请输入 1 至 80 个字符')
  if (parts.length > 6) throw Error('最多输入 6 个关键词，用空格分隔')
  return parts
}

// Only literal terms become highlights. Output is always rendered as Vue text nodes.
export function highlight(text, terms) {
  const ranges = []
  const lower = text.toLowerCase()
  for (const term of terms) {
    if (!term) continue
    let pos = 0
    while ((pos = lower.indexOf(term, pos)) !== -1) {
      ranges.push([pos, pos + term.length])
      pos += term.length
    }
  }
  const out = []
  let cursor = 0
  for (const [a, b] of ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
    if (b <= cursor) continue
    if (a > cursor) out.push({ text: text.slice(cursor, a), mark: false })
    out.push({ text: text.slice(Math.max(cursor, a), b), mark: true })
    cursor = b
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), mark: false })
  return out
}

const course = (mediaId, filename, cover, items) =>
  items.map(([seconds, source, snippet, length = 25]) => ({
    mediaId,
    filename,
    cover,
    source,
    snippet,
    startMs: seconds * 1000,
    endMs: (seconds + length) * 1000,
  }))
export const samples = [
  ...course(1004, '数据结构 · 栈与队列', 'stack', [
    [96, 'ASR', '栈遵循后进先出原则。新元素从栈顶压入，出栈时先移除最近压入的元素。', 28],
    [198, 'OCR', '入栈 push、出栈 pop、读取栈顶 peek，这三个基本操作的时间复杂度均为 O(1)。', 14],
    [330, 'ASR', '队列从一端入队，另一端出队。与栈不同，普通队列遵循先进先出的规则。'],
    [487, 'ASR', 'Java 中可以用 ArrayDeque 实现栈或队列。它不支持插入 null，也不保证线程安全。'],
  ]),
  ...course(1003, 'JVM · 方法调用与内存分区', 'jvm', [
    [
      31,
      'ASR',
      'Java 虚拟机栈是线程私有的。每次调用方法时都会创建栈帧，方法结束后对应的栈帧出栈。',
      36,
    ],
    [277, 'OCR', '栈帧结构包括局部变量表、操作数栈、动态链接和方法返回地址。', 18],
    [
      382,
      'ASR',
      '递归层次过深可能抛出 StackOverflowError。排查时先看重复调用的方法，再检查递归出口。',
    ],
    [507, 'ASR', '堆通常由多个线程共享。判断对象是否可回收时，可以从 GC Roots 出发做可达性分析。'],
  ]),
  ...course(1002, '算法实战 · 括号匹配', 'code', [
    [21, 'OCR', '栈存储尚未匹配的左括号。遇到右括号时，先判断栈是否为空，再比较括号类型。', 19],
    [156, 'ASR', '扫描结束时，栈应当为空。每个括号最多进出一次，所以整个算法的时间复杂度是 O(n)。'],
    [
      301,
      'ASR',
      'Java 实现中，Deque 的 push 和 pop 操作都发生在队首。队列的 offer 和 poll 则操作不同的端。',
    ],
  ]),
  ...course(1001, '数据结构课程 · 二叉树遍历', 'tree', [
    [125, 'ASR', '前序遍历先访问根节点，再访问左子树和右子树。', 3],
    [128, 'OCR', '前序遍历的顺序为根节点、左子树、右子树。', 12],
    [
      522,
      'ASR',
      '迭代遍历用显式栈保存待访问节点。要得到前序遍历顺序，应先压入右子节点，再压入左子节点。',
      60,
    ],
    [604, 'ASR', '如果不是递归遍历，也可以使用队列实现二叉树的层序遍历，依次访问每一层。'],
    [733, 'ASR', '递归调用栈的深度由树高决定。若二叉树退化为链表，递归的空间复杂度可能达到 O(n)。'],
  ]),
  ...course(1000, 'Java 并发 · 线程池的工作流程', 'queue', [
    [45, 'ASR', '提交任务时，如果工作线程数小于核心线程数，线程池会尝试新建核心线程执行任务。'],
    [
      206,
      'OCR',
      '核心线程忙碌时，线程池优先尝试将任务加入阻塞队列。队列已满才尝试扩容到最大线程数。',
    ],
    [443, 'ASR', '线程池和工作队列都无法接收新任务时，拒绝策略决定后续行为。默认策略会抛出异常。'],
  ]),
]

// Mirror the server's per-video round-robin ordering for examples and local captions.
export function searchLocal(corpus, words, source = 'ALL', offset = 0) {
  const perVideo = new Map()
  const phrase = words.join(' ')
  const compare = (a, b) => b.phrase - a.phrase || a.pos - b.pos
  for (let i = 0; i < corpus.length; i++) {
    const hit = corpus[i]
    if (source !== 'ALL' && hit.source !== source) continue
    const body = hit.snippet.toLowerCase()
    if (!words.every((t) => body.includes(t))) continue
    if (!perVideo.has(hit.mediaId)) perVideo.set(hit.mediaId, [])
    perVideo
      .get(hit.mediaId)
      .push({ hit, phrase: Number(body.includes(phrase)), pos: body.indexOf(words[0]), i })
  }
  const rows = []
  for (const group of perVideo.values()) {
    group.sort((a, b) => compare(a, b) || a.hit.startMs - b.hit.startMs)
    group.forEach((row, k) => rows.push({ ...row, k }))
  }
  rows.sort((a, b) => a.k - b.k || compare(a, b) || b.hit.mediaId - a.hit.mediaId || a.i - b.i)
  return {
    total: rows.length,
    videoCount: perVideo.size,
    hits: rows.slice(offset, offset + PAGE_SIZE).map((r) => r.hit),
  }
}

function asMs(value) {
  const m = value.match(/^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/)
  return m ? ((+(m[1] || 0) * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4] : NaN
}
export function readCaptions(input, filename, mediaId) {
  const out = []
  for (const block of input
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)) {
    const lines = block.trim().split('\n')
    if (/^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0])) continue
    const i = lines.findIndex((v) => v.includes('-->'))
    if (i < 0 || i + 1 === lines.length) continue
    const [a, b] = lines[i].trim().split(/\s*-->\s*/)
    const startMs = asMs(a),
      endMs = asMs(b.split(/\s/)[0])
    if (!(endMs > startMs)) continue
    const snippet = lines
      .slice(i + 1)
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    const tag = /^【(ASR|OCR)】/.exec(snippet)
    const content = tag ? snippet.slice(tag[0].length).trim() : snippet
    if (content)
      out.push({
        filename,
        mediaId,
        source: tag?.[1] || 'SUB',
        startMs,
        endMs,
        snippet: content,
        cover: 'sub',
      })
  }
  return out
}

export function citation(hit) {
  return (
    '《' +
    hit.filename +
    '》 ' +
    clock(hit.startMs) +
    ' – ' +
    clock(hit.endMs) +
    ' · ' +
    sources[hit.source] +
    '\n' +
    hit.snippet
  )
}
