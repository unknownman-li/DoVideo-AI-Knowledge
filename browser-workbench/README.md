# DoVideo 浏览器工作台

给无字幕的课程视频生成两类带时间戳的记录。语音由 Whisper 转写，投影片、代码和板书由 Tesseract 识别。两类记录都可搜索，选中命中项可回到原片核对。

这是独立的 Vue 3 工作台，使用 Worker API。原有 [Spring Boot 服务](../server) 和 [Vue 客户端](../client) 仍沿用各自的接口、账号和存储。

## 本地运行

使用 Node.js 22.12+ 和新版桌面 Chrome 或 Edge。在仓库根目录运行以下命令。

```sh
cd browser-workbench
npm ci
npm run models
npm run dev
```

打开终端中显示的本地地址。首次准备模型需要联网，脚本从 Hugging Face、jsDelivr 和 GitHub 下载约 136 MiB 的去重资源，按 [清单](worker/models.json) 验证每块的大小及 SHA-256 摘要。资源保存在本地的 `model-data/1/`，可重复运行命令补齐缺失文件。

1. 上传一段 H.264 / AAC 编码的 MP4，点击「语音与画面识别」。
2. 选择主要语言，需要时单独勾选语音或画面。画面采样可选 2、5 或 15 秒。
3. 保持页面打开，预览结果并点击「保存到知识库」。
4. 在「知识库 → 我的视频」中搜索关键词。使用「语音」「画面」筛选，点击命中项定位原片。

本地开发服务使用内存存储和固定的开发身份。重启服务会清空视频与字幕，请仅在本机运行。识别和检索无需 API 密钥。要使用可选的 AI 总结和跨视频问答，可在启动前通过服务端环境变量 `DEEPSEEK_API_KEY` 注入密钥。提交问题或生成总结时，服务端会将选中的字幕文本和问题发给 DeepSeek，可能产生费用。请勿在前端、仓库或日志中保存密钥。

## 实现与限制

| 环节 | 代码 | 处理方式 |
| --- | --- | --- |
| 语音转写 | [识别流程](src/recognition.js)、[语音线程](public/speech-worker.js) | 分段解码，重采样至 16 kHz，在 Web Worker 中运行 Whisper Base（中文）或 Tiny（英语） |
| 画面文字 | [识别流程](src/recognition.js) | 定时取帧，比较画面变化，过滤低置信度行并合并连续重复内容 |
| 保存和检索 | [字幕处理](src/knowledge.js)、[存储接口](worker/api.js) | 按开始时间合并 WebVTT，区分 ASR、OCR 和原字幕。重新识别只替换成功返回的来源 |
| 多视频问答 | [问答界面](src/components/AskVideos.vue) | 最多选择 8 个视频。内容截断时显示提示，回答可按视频序号和秒数核对 |

采样可能漏掉迅速切换的画面，语音中的专有名词和低清小字可能识别错误。识别速度取决于视频时长、设备性能及浏览器的解码能力。

## 验证

```sh
npm test
npm run format:check
npm run build
```

用于人工回归的两段无字幕样片分别取自 MIT OpenCourseWare 6.0001 的[第 1 讲](https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/resources/lecture-1-what-is-computation/)（09:28 至 10:04）和[第 7 讲](https://ocw.mit.edu/courses/6-0001-introduction-to-computer-science-and-programming-in-python-fall-2016/resources/lecture-7-testing-debugging-exceptions-and-assertions/)（05:13 至 05:49）。选择英语、每 5 秒取帧后，搜索 `debugging` 可检查语音和画面两类命中。测试素材未随代码分发。

## 部署边界

构建产物 `dist/server/index.js` 导出 Worker 的 `fetch` 入口。生产部署需绑定兼容 R2 的 `BUCKET`，将准备好的模型分块按 `model-data/1/<摘要>` 原路径写入存储。部署时要由受信任的身份网关验证访问者，清除外部传入的 `oai-authenticated-user-id` 并注入真实用户标识。禁止把直接信任客户端身份头的 Worker 暴露在公网。开发预览仅用于本地测试。

第三方组件和模型的许可见 [recognition-licenses.txt](public/recognition-licenses.txt) 和 [MP4Box.js 许可](https://github.com/gpac/mp4box.js/blob/main/LICENSE)。
