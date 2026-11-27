# 西贡越南语 · Tiếng Việt Sài Gòn

面向中文零基础学习者的南部越南语 A1–A2 自学网站。包含 29 个字母、6 种声调拼写、语音与语调训练、12 组会话、120 条词汇与短语、8 篇阅读。教材为项目生成的原创学习材料。完成题组、收藏和词卡保存在当前浏览器。

## 本地启动

需要 Python 3 和 Node.js 22。进入项目根目录运行：

```sh
python3 -m http.server 8000
```

在浏览器打开 http://localhost:8000。网页通过 HTTP 读取独立的课程 JSON。

## 发布到 GitHub Pages

1. 把解压后项目目录内的所有文件推送到 GitHub 仓库的 `main` 分支。保留隐藏目录 `.github/`，并排除你自己的 `.env`。
2. 打开仓库的 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 在 **Actions** 中运行 **Publish GitHub Pages**，也可以在开启 Pages 后再次推送触发发布。运行成功后，部署任务会显示访问链接。

也可选用 **Deploy from a branch → main → /(root)**。此模式下请提交更新后的 JSON。网站使用相对路径，支持形如 `用户名.github.io/仓库名/` 的项目地址。

## 课程文件

| 修改目标 | 文件 |
|---|---|
| 字母、拼读、声调、语调 | `data/sounds.json` |
| 日常会话 | `data/dialogues.txt` |
| 主题词汇和短语 | `data/words.txt` |
| 阅读篇章 | `data/reading.txt` |
| 布局、导航、互动 | `index.html`、`assets/style.css`、`js/` |
| 发布音频 | `audio/manifest.json`、`audio/*.mp3` |

TXT 内每组课程用空行分隔，每行用 `|` 分列。会话和阅读标题行格式为 `id|A1或A2|标题|学习提示`；词汇标题行格式为 `id|A1或A2|标题`。正文格式为 `越南语|中文`，题目格式为 `?题干|正确选项|干扰项1|干扰项2|讲解`。网页会打乱选项。课程 ID 请保持唯一，已发布课程改 ID 会重置该课的本地完成标记。

编辑后运行 `python3 scripts/compile-content.py` 和 `npm run verify`。如果更新了越南语文本，可再运行音频生成脚本补齐差异。

## ElevenLabs 南部示范音频

网站播放预生成 MP3。首次发布可以只发布课程，浏览器在有越南语系统语音时会尝试朗读，并提示口音可能不同。收到试听确认后，用同一模型和音色生成整套示范。模型支持越南语，音色用于决定具体口音。挑选音色时试听带 `má / mả / mã / mạ` 的片段和连贯问句，尤其检查短音节是否准确。

| Create API Key 字段 | 建议值 |
|---|---|
| Name | `saigon-vn-lesson-tts` |
| Expire After | 如果有可选有效期，选覆盖制作期的期限；已有 `Never` 也可在用完后撤销 |
| Restrict Key | 开启 |
| Text to Speech | **Access** |
| 其他权限 | **No Access**（已知 voice ID 时即可生成） |
| Usage Limits | 根据账号点数设置上限。可先给试听分配 1,000 credits，再按实际用量调整 |
| Restrict by IP address | 若生成机器有固定公网出口，可绑定该出口；动态家庭 IP 可留空 |

从 ElevenLabs 音色界面复制南部音色的 Voice ID，保存 API 密钥和 Voice ID 到本地 `.env`。密钥只供批量生成使用。发布只需要 MP3 和清单，避免把 `.env` 或密钥放进 GitHub、网页或聊天。免费方案生成的音频用于公开网站时，遵循 ElevenLabs 的非商业使用与署名要求，可在网站页脚加上 ElevenLabs 的署名。

```sh
cp .env.example .env
# 用本机文本编辑器填写 .env，然后预估用量
node --env-file=.env scripts/generate-audio.mjs --sample
# 同意产生费用后生成样本
node --env-file=.env scripts/generate-audio.mjs --sample --generate
# 从 audio/samples/ 试听片段，确认口音和读音后再生成完整音频
node --env-file=.env scripts/generate-audio.mjs --generate
npm run verify
```

Windows PowerShell 可用 `Copy-Item .env.example .env` 复制配置，Node 命令相同。试听文件放在被 Git 忽略的 `audio/samples/` 中。整套生成会复用同配置的试听文件。脚本按音色、模型和文本区分文件，重跑跳过已生成的文件。默认全量上限为 20,000 字符。若合成失败，已完成的音频会保留。

本版 309 条音频素材约 9,832 字符。按公开 API 定价页的千字符价格估算，v4 Turbo（`eleven_v4_turbo`）约 $0.39，v4（`eleven_v4`）约 $0.79，实际以账号扣费和订阅规则为准。已生成的 MP3 每次播放不再调用 ElevenLabs。会话全文由同一音色顺读，句子可分别播放。

## 参考资料

- [ElevenLabs 模型](https://elevenlabs.io/docs/overview/models/)
- [ElevenLabs API 定价](https://elevenlabs.io/pricing/api)
- [ElevenLabs 计费与使用权](https://elevenlabs.io/docs/overview/administration/billing)
- [GitHub Pages 发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Southern Vietnamese 的短语韵律研究，JIPA](https://doi.org/10.1017/S0025100316000402)
