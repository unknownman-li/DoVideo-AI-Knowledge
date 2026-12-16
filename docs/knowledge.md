# DoVideo 跨视频知识库

这个版本在 [DOVideo-AI](https://github.com/Xiaoc7r/DOVideo-AI/tree/b44f460be6c746a0e6c941f8b850f5580c3fda17) 上增加了跨视频关键词检索。上游的单视频检索、分析和追问仍然可用。仓库保留原 MIT 许可。

## 两分钟体验

可从 [Releases](https://github.com/unknownman-li/DoVideo-AI-Knowledge/releases) 下载 `DoVideo-Demo.html` 后直接打开。也可进入 `client`，使用 Node.js 22.12 或更高版本，运行 `npm ci` 和 `npm run dev`。打开 [知识库演示](http://localhost:5173/?demo)。这个入口不需要模型密钥和后端。

1. 搜“栈”，预期得到 4 个视频的 10 条片段。前 4 条来自不同视频。选中 JVM 的结果，查看来源和时间戳。
2. 切换“画面”，结果缩小到 3 个视频的 3 条片段。再点“栈 复杂度”，观察空格分词后哪些条目仍然命中。
3. 点“导入字幕”，一次选中两份 SRT 或 VTT 文件。字幕用 UTF-8 编码。若有同名 MP4 或 WebM，可在同一次选择时加入视频。在“字幕”下搜索一个实际出现过的词。点片段即可定位，点“从这里播放”复核。
4. 用“复制引用”或“导出检索结果”保存视频名、时间段和文字。导出只含已加载的结果。导入内容仅在当前标签页内存中，刷新后清空。

使用真实后端时，按根目录 README 的运行步骤启动应用。打开无 `?demo` 的工作台，注册并登录，上传至少两个视频并分别提交分析。切到“知识库”搜索已保存的语音或画面文字。模型费用取决于你配置的供应商。单独上传或只做转写不一定产生完整的 VideoContext。

## 阅读顺序

| 步骤 | 代码位置 | 关注点 |
| --- | --- | --- |
| 1 | `server/src/main/resources/db/migration/V9__knowledge_segments.sql` | 从已有的 media:context 回填历史数据，外键负责随视频删除 |
| 2 | `AgentCheckpointService.saveContext` | 在写入上下文的同一事务里刷新片段 |
| 3 | `KnowledgeService.replace` | 批量写入语音和画面原文，来源、时间段与媒体 ID 可回溯 |
| 4 | `KnowledgeController.search` | 从鉴权拦截器拿到用户身份，校验来源和查询输入 |
| 5 | `KnowledgeService.search` | SQL 先按归属和内容筛选，再去重、分散排序、分页 |
| 6 | `client/src/components/KnowledgeLibrary.vue` | 防止旧请求覆盖新结果，点击后按媒体 ID 获取短期播放地址 |
| 7 | `KnowledgeScenarios` 与 `knowledge.test.js` | 用真实 MySQL 检查隔离和回滚，用前端测试检查分词、排序与字幕解析 |

## API 约定

登录后发送 `GET /analysis/knowledge?query=Java%20栈&source=ALL&offset=0`，沿用原项目的 Bearer 会话。客户端不需要提交用户 ID。

- `query` 最多 80 个字符。空白分隔，忽略大小写，去重后最多 6 个词。所有词都要出现在同一条语音或同一条 OCR 文字中。百分号和下划线按字面匹配。
- `source` 可选 ALL、ASR、OCR。SUB 只用于浏览器本地字幕。每个视频时间片最多返回一条最佳证据。
- `offset` 从 0 开始，每页最多 24 条。响应的 `data` 包含 `videoCount`、`total` 和 `hits`。末页以外的空页返回空结果及零计数。每条记录包含媒体 ID、文件名、起止毫秒、来源、以及围绕第一个关键词截取的原文。距离较远的其他词可能在摘录之外。时间戳精确到片段，不能据此断言某个字的发音时刻。
- 排序先按每个视频内部的连续短语命中、首词出现位置和片段开始时间确定名次，再按名次交错输出。每个视频的第 1 条排完，才开始第 2 条。

## 设计取舍

跨视频检索复用了单视频分析产出的原文与时间段。下面说明为什么选择在写入时展开片段，以及这对检索开销和数据一致性的影响。

**为什么不把每个视频的检索接口调用一遍？**

原有单视频接口需要读取上下文，并可能触发分块或模型调用。对 N 个视频重复执行会放大开销。这里在分析阶段把可检索证据拆成独立行，在线按当前用户查询一次，选中结果后再取该视频的播放地址。

**片段会重复或者过期吗？**

主键是媒体 ID、片段序号、行号。行号 0 表示语音，正数表示画面文字。每次保存新上下文时，以已有的检查点写锁串行更新，在同一事务里删除该视频旧片段并批量插入新片段。写入失败一起回滚。删除视频用外键级联。代价是长视频重建时写入较多，且片段写入失败会阻止新上下文提交。

**怎样防止搜到其他人的视频？**

接口通过登录拦截器获取用户 ID。查询从 media_files 关联片段，先按 user_id 和 COMPLETED 状态限定候选集，再统计、排序和分页。返回列表没有存储密钥或永久直链。原有 playback 接口再次核对媒体归属。

**检索能扩展到大规模吗？**

这个版本适合个人视频库。MySQL 通过媒体归属和片段主键缩小范围，LOCATE 做关键词匹配，扫描成本仍会随可见文字量增长。尚未做大规模压测，也未接入跨视频向量召回。后续可先采集查询延迟、扫描行数与人工标注的 Recall@K，再评估倒排索引和向量混合检索。外部检索层同样要限制用户范围，并验证删除与重建的一致性。

## 升级与验证

在 `server` 目录中使用 JDK 21 和 Maven Wrapper。常规测试执行 `./mvnw test`。如需运行下面的完整测试，先准备一个专用、可丢弃的本地 MySQL 8 实例，创建空库 `dovideo_ci`，给测试账号授予此库的权限，并确保 FFmpeg 和 ffprobe 在 PATH 中。以下命令适用于 Bash，按实际端口和用户名修改。不要指向开发库或生产库。

```bash
export DOVIDEO_IT_PORT=3306
export DOVIDEO_IT_USER=dovideo
read -rs -p "MySQL test password " DOVIDEO_IT_PASSWORD
export DOVIDEO_IT_PASSWORD DOVIDEO_MEDIA_IT=1
./mvnw test
unset DOVIDEO_IT_PASSWORD DOVIDEO_IT_USER DOVIDEO_IT_PORT DOVIDEO_MEDIA_IT
```

升级前备份数据库，暂停旧版消费者和写入实例，再由新版 Flyway 完成 V9。大库应先在副本上评估 JSON 展开耗时和磁盘容量。V9 对旧快照做一次回填，跳过非法 JSON、空文本和无效时间段。恢复旧服务前要考虑旧代码不会刷新新片段表。不要在共享数据库中运行清空或重建测试。

- 本次通过 616 项后端测试及 45 项前端测试。后端使用独立空库以及 FFmpeg 实跑了默认需开启的集成用例。执行细节可参考[持续集成配置](../.github/workflows/ci.yml)中的 `DOVIDEO_IT_PORT`、`DOVIDEO_IT_USER`、`DOVIDEO_IT_PASSWORD` 和 `DOVIDEO_MEDIA_IT`。普通 `./mvnw test` 默认跳过其中 4 项。
- 联调用两个账号各自上传视频，共三段。用真实 OCR 检索“JAVA”，账号 A 命中自己的两段。检索同一条模拟语音，账号 B 只能看到自己的片段。删除 A 的一段后，A 的语音匹配数从 2 降到 1，B 保持 1。旧版保存的测试片段在 V9 升级后可检索。
- 联调环境使用实际 MySQL、Redis、RocketMQ、MinIO、FFmpeg 和 Tesseract。MinIO 在临时环境中限定本机回环地址。语音识别、向量和大模型请求使用本地模拟响应，未验证外部模型效果。项目源码保留原来的模型配置入口，未包含密钥、会话或测试数据库。
