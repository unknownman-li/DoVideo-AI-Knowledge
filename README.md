# DoVideo AI Knowledge · 跨视频知识库

**只记得课上讲过“栈帧”，忘了是哪节课？** 搜索关键词，就能从多段视频的语音和画面文字中找到原文与时间段。选中结果，可回到原片核对，或把带出处的引用复制进笔记。

[下载离线演示](https://github.com/unknownman-li/DoVideo-AI-Knowledge/releases/latest/download/DoVideo-Demo.html) · [查看检索实现](server/src/main/java/com/example/server/service/KnowledgeService.java) · [接口、设计与验证](docs/knowledge.md) · [版本与源码](https://github.com/unknownman-li/DoVideo-AI-Knowledge/releases)

## 从无字幕视频开始

[浏览器工作台](browser-workbench/README.md) 支持在本机用 Whisper 转写中英文语音，用 Tesseract 提取画面文字。保存后可按来源筛选、跨视频搜索，或点击时间戳回看对应的投影片。可选的 DeepSeek 接口支持字幕总结和跨视频问答。

工作台独立运行，使用 Node.js 22.12+。首次运行需要下载模型。原有 Java 服务、Vue 客户端和单文件离线演示的运行方式保持不变。

```sh
cd browser-workbench
npm ci
npm run models
npm run dev
```

## 先试一次搜索

下载 `DoVideo-Demo.html`，用桌面浏览器打开，无需账号或模型密钥。默认检索词为 **栈**，5 门示例课中有 **4 个视频、10 条片段** 命中。以下是按页面顺序返回的前四条。

| 课程 | 时间段 | 来源 | 原文节选 |
| --- | --- | --- | --- |
| 数据结构 · 栈与队列 | `01:36 – 02:04` | 语音 | **栈**遵循后进先出原则。 |
| JVM · 方法调用与内存分区 | `04:37 – 04:55` | 画面 | **栈**帧结构包括局部变量表、操作数栈、动态链接和方法返回地址。 |
| 算法实战 · 括号匹配 | `00:21 – 00:40` | 画面 | **栈**存储尚未匹配的左括号。 |
| 数据结构课程 · 二叉树遍历 | `12:13 – 12:38` | 语音 | 递归调用**栈**的深度由树高决定。 |

点击「画面」只看 OCR 文本，或点击「栈 复杂度」要求两个词同时命中。两种操作在示例中各返回 3 条片段，内容不同。

**试用自己的文件**　点击「导入字幕」，同时选中 [checkout.srt](docs/examples/checkout.srt) 和 [consumer.vtt](docs/examples/consumer.vtt)，搜索「幂等」可找到两个业务场景。换用自己的字幕时，一起选择同名 MP4 或 WebM，即可从命中处播放。内置课程仅提供示例文字和时间戳。离线版在当前标签页处理文件，刷新即清空。

## 这次扩展解决了什么问题

上游 [DOVideo-AI](https://github.com/Xiaoc7r/DOVideo-AI/tree/b44f460be6c746a0e6c941f8b850f5580c3fda17) 已支持上传、异步分析、单视频检索和追问。本仓库在分析结果保存时，将语音转写和画面文字按时间片写入 MySQL。用户只需发起一次搜索，就能查询自己已分析的多个视频，搜索过程无需再次调用模型。

| 工程问题 | 实现方式 | 关键代码 |
| --- | --- | --- |
| 重分析后出现旧结果 | 使用同一事务保存上下文并替换片段。任一步失败，一起回滚 | [AgentCheckpointService](server/src/main/java/com/example/server/service/AgentCheckpointService.java) |
| 旧视频要重新跑模型吗 | Flyway V9 从历史快照回填片段，外键负责在删除视频时级联清理 | [V9 数据迁移](server/src/main/resources/db/migration/V9__knowledge_segments.sql) |
| 如何隔离不同用户 | 从登录态获取身份，在统计和分页前按媒体归属过滤。播放时再次检查权限 | [KnowledgeController](server/src/main/java/com/example/server/controller/KnowledgeController.java) |
| 一门长课占满首页 | 窗口函数先对同一时间片去重，再对每个视频内的片段排名。轮流显示各视频的第 1 条、第 2 条…… | [KnowledgeService](server/src/main/java/com/example/server/service/KnowledgeService.java) |
| 如何核对原文 | 搜索结果包含来源、文件名、起止时间和摘录。选中片段后再获取临时播放地址 | [KnowledgeLibrary.vue](client/src/components/KnowledgeLibrary.vue) |

**适用范围**　跨视频查询使用 MySQL 8 的 `LOCATE` 做字面匹配，适合个人视频库。可见文本越多，扫描成本越高。当前没有跨视频向量召回，也没有大规模压测数据。时间戳定位到片段，精度取决于分析时的切分。

## 在本地运行

只想试用界面时，安装 Node.js 22.12+，在仓库根目录执行以下命令。

```bash
cd client
npm ci
npm run dev
```

打开 [知识库示例](http://localhost:5173/?demo) 或 [单视频工作台示例](http://localhost:5173/?demo&workspace)。运行 `npm run build:demo` 可自行构建并验证单文件演示，输出到 `client/dist/DoVideo-Demo.html`。

<details>
<summary><strong>完整部署 · Java 21 / Spring Boot 3.5 / Vue 3</strong></summary>

### 1. 准备配置

建议在 Linux、macOS 或 WSL2 中使用 Bash。准备 JDK 21、Node.js 22.12+、Docker Compose v2、FFmpeg 与 ffprobe、Tesseract 及 `chi_sim` 和 `eng` 语言包。导入在线链接时还需 yt-dlp。

```bash
cp .env.example .env
```

编辑本地 `.env`，配置 `SILICONFLOW_API_KEY`，替换 MySQL、Redis、MinIO 与 Qdrant 的示例密码。新库保持 `DB_USERNAME` 与 `MYSQL_APP_USER` 相同。设置 `QDRANT_ENABLED=false` 可跳过向量服务。调用外部模型可能产生费用，请使用有权处理的素材。不要提交密钥或 Cookie。

### 2. 启动中间件和后端

以下命令从仓库根目录执行。启动脚本会检查依赖，并通过 Compose 启动 MySQL、Redis、RocketMQ、MinIO 和可选的 Qdrant。首次构建 MinIO 需要访问 GitHub 和 Go 模块源。升级旧库时先备份并暂停旧写入实例，阅读 [迁移说明](docs/knowledge.md#升级与验证)。

```bash
bash scripts/dev-up.sh
set -a
source .env
set +a
cd server
./mvnw spring-boot:run
```

### 3. 启动客户端

另开终端，在仓库根目录执行以下命令。

```bash
curl -fsS http://localhost:9090/health
set -a
source .env
set +a
cd client
npm ci
npm run dev
```

访问 [工作台](http://localhost:5173)，注册并登录。上传两段视频，分别发起分析。处理完成后，在「知识库」中检索两段视频都提到的词。仅上传文件不会产生可检索的上下文。

</details>

## 验证

本地发布前运行了整个项目的测试套件。下列数字包含上游已有的用例。

| 范围 | 结果 | 复现入口 |
| --- | --- | --- |
| 后端，含独立 MySQL 与 FFmpeg 集成用例 | 616 通过，0 跳过 | [环境与命令](docs/knowledge.md#升级与验证) · [检索场景](server/src/test/java/com/example/server/service/KnowledgeScenarios.java) |
| Vue 客户端 | 45 通过 | 在 `client` 下运行 `npm test`、`npm run build` |
| 浏览器扩展 | 62 通过 | 在 `extension` 下运行 `node --test` |
| 离线演示 | 通过 | 在 `client` 下运行 `npm run build:demo`，校验时间段、筛选和双字幕检索 |

另用两个账号、三段短视频验证了用户隔离和删除后的检索结果。联调使用真实 OCR，语音识别、向量与大模型接口使用模拟响应。详见 [联调记录](docs/knowledge.md#升级与验证)。

## 来源与许可

本项目基于 [Xiaoc7r/DOVideo-AI 的 b44f460 版本](https://github.com/Xiaoc7r/DOVideo-AI/tree/b44f460be6c746a0e6c941f8b850f5580c3fda17) 二次开发，保留原作者 Majst 的 [MIT 许可](LICENSE)。本仓库从源码快照开始记录，新增的服务端、前端和离线演示分别提交。上游架构与历史记录可在原仓库查看。
