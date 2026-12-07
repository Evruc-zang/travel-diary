# SKILL：Travel Diary · 旅行城市记录（英文界面 + Palatino 正文）

一本可以自己生长的旅行日记：**左边放照片/视频，右边写文字说明，按月归档去过的城市**。
纯静态网页（无构建、无依赖、无 CDN），可以直接部署到 GitHub Pages，得到一个可访问的链接。

参考版式：出版物式列表（left media / right text），类似论文站 "Selective Publications"，标题为 **Travel Diary**。
界面文案**全部英文**，正文字体 `"Palatino Linotype"`（回退 Book Antiqua / Palatino / Georgia）。

在线示例：<https://evruc-zang.github.io/travel-diary/>

---

## 什么时候用这个 skill

当用户想要：

- 「按月份记录去过的城市 / 旅行轨迹 / 足迹」
- 一个有链接、能在手机和电脑上打开的旅行记录主页
- 每条记录 **左边是照片或视频、右边是文字说明**
- 能自己加照片、视频、写说明，也能让所有访问者看到（发布到 GitHub Pages）

---

## 产出物

| 文件 | 作用 |
| --- | --- |
| `index.html` | 页面骨架：品牌栏、Hero（标题 Travel Diary）、年份/统计/搜索索引条、按月列表、右侧详情抽屉、表单、数据对话框、大图预览 |
| `assets/css/style.css` | 样式：白底出版物式排版、左媒体右文字、夜间主题、响应式（1020 / 820 断点） |
| `assets/js/app.js` | 逻辑：IndexedDB 本地存储、增删改、图片压缩、视频缩略图、拖拽上传、导出/导入、搜索高亮 |
| `data/trips.json` | **演示数据**，同时是「所有访问者看到的默认记录」 |
| `assets/images/` | 演示插画（SVG）与 favicon，可替换成自己的照片 |
| `assets/flags/` | 打包的国旗 PNG（`xx.png`，40px 宽，ISO 3166-1 alpha-2 小写），按 `country` 自动匹配 |
| `scripts/add-trip.mjs` | 命令行往 `data/trips.json` 追加/更新一条记录（给 agent 或终端用） |
| `.nojekyll` | 让 GitHub Pages 跳过 Jekyll |

---

## 页面结构

```
顶部栏：TD / Travel Diary · Month by month   ｜ Data · Night · + Add trip
Hero：大标题 "Travel Diary"   →   一句话说明
索引条：Years（All 5 / 2026 3 / 2025 2）· 统计（cities / months / media / days）· 搜索
按月分组：月份名 + 年份（December 2026）· 右侧 "1 city · 2 media"
每条记录（出版物式，左媒体右文字）：
  左：媒体框（照片或视频封面，按素材自身比例自适应：竖图/方图/横图/全景都不会被裁成同一形状）+ PHOTO/VIDEO 标记 + 项数 + 右上角缩略图条
  右：城市名（25px bold）
      [media][detail][map][标签]  蓝色链接行
      国家/地区 · 日期区间 · days
      Image: 一句话概括（表单里标签显示为 Image，数据字段仍是 summary）
      正文（默认 3 行）
      底部：标签 + 「2 photos →」
右侧面板（点任意记录打开）：城市大图/播放器、缩略图网格、Add photos / videos、放大、说明、Edit note、Delete entry
```

交互要点：

- 点整条记录、媒体、`[detail]`、缩略图条 → 打开右侧详情抽屉，并切到对应媒体。
- `[media]` → 直接大图预览；`[map]` → Google 地图搜索城市；`[标签]` → 立即搜索该标签。
- 面板里可以 **点「Add photos / videos」或把文件直接拖进面板**。
- **设首图**：详情面板每个缩略图左上角的 ★ 点一下即设为该条记录的首图（大图预览里也有「Set as cover」）。未设置时默认用第一项。
- **国旗**：每条记录城市名右上方、以及详情面板国家旁自动显示该国国旗。依据 `country` 文本识别（支持「Malaysia」「China · Zhejiang」「马来西亚」等写法）；国旗 SVG 打包在 `assets/flags/`（ISO 3166-1 alpha-2，全小写文件名），不请求外部 CDN。
- 「Data」→ Export JSON / Import JSON / Restore sample / Clear everything。
- `Esc` 关闭大图 → 抽屉；方向键切换媒体。

---

## 两种「加记录」的方式（重要）

1. **在网页里加（自己看）**：右上角「+ Add trip」→ 存进当前浏览器的 IndexedDB。
   - 可以随时改、上传照片/视频、编辑说明。
   - 只有这台设备 + 这个浏览器能看到。
2. **改 `data/trips.json`（所有人看）**：push 之后 GitHub Pages 更新，任何访问者都能看到。
   - 适合「正式发布」的行程，也是给 agent 批量录入的入口。

两边可以互相流转：网页「Data」→「Export JSON」，得到的 `trips` 数组可以直接写回 `data/trips.json`。

> 首次访问时浏览器里没有存档，页面会用 `data/trips.json` 作为演示内容，并显示 "Sample entries · Use my own"。

---

## 数据格式

```json
{
  "meta": {
    "title": "Travel Diary",
    "subtitle": "Photos and videos on the left, notes on the right — every city filed under its month.",
    "owner": "Evruc-zang",
    "version": "2027.1.1",
    "demo": true
  },
  "trips": [
    {
      "id": "trip_2026_10_lisbon",
      "city": "Lisbon",
      "country": "Portugal",
      "start": "2026-10-21",
      "end": "2026-10-27",
      "summary": "TL;DR shown above the notes.",
      "note": "Longer notes. Line breaks are kept.",
      "tags": ["Trams", "Old town"],
      "cover": "img_lisbon_2",
      "media": [
        { "id": "img_lisbon_1", "type": "image", "src": "assets/images/lisbon-1.jpg", "width": 1600, "height": 1200, "caption": "Tram 28", "alt": "A yellow tram in Lisbon" },
        { "id": "img_lisbon_2", "type": "video", "src": "assets/media/lisbon.webm", "poster": "assets/images/lisbon-1.jpg", "width": 1920, "height": 1080, "duration": 12.4, "caption": "Tram at dusk" }
      ]
    }
  ]
}
```

字段规则：

- `id` 建议 `trip_YYYY_MM_slug`，全站唯一；重复会自动改写。
- `start` / `end` 用 `YYYY-MM-DD`；`end` 不早于 `start`；只写 `start` 时按单日旅程处理。
- **月份分组取 `start` 的月份**——要记在某个月，就把开始日期写在该月。
- `media[].type` 只能是 `image` 或 `video`（缺省按图片处理）。
- `media[].id`（可选）：建议给每项一个唯一 id（`cover` 靠它引用；缺省会自动生成）。
- `cover`（可选）：首图，填某个 `media[].id`。列表卡片、折叠态都用它作为封面；缺省或指向不存在的 id 时回退到第一项。网页里点缩略图 ★ 或大图「Set as cover」会自动写入。
- `media[].src` 支持：相对路径（推荐，放 `assets/images/`、`assets/media/`）、`https://…`、`data:image/…` / `data:video/…`。
- `width` / `height`（可选）：素材原始像素尺寸。填写后列表与详情会按素材真实比例布局，竖图、方图、全景都不会被裁成同一形状；缺省时回退到默认 4:3。网页上传会自动写入。
- 界面是纯英文的：城市、国家、标签、说明都建议写英文，避免中英混排。
- 网页上传：照片会压缩成最长边 1800px 的 JPEG（约 200–500KB），并记录原始 `width` / `height`；视频保留原文件但单条上限 60MB；每条旅程最多 30 项媒体。
- `poster` 是视频封面（可选）；网页添加视频时会自动截帧生成，并在详情面板 / 大图预览中直接播放。

---

## 命令行添加记录

```powershell
# 追加一条记录（媒体留空，之后在网页里上传，或手动写 media）
node scripts/add-trip.mjs --city "Kyoto" --country "Japan · Kansai" `
  --start 2026-12-03 --end 2026-12-07 --tags "Autumn leaves,Temples" `
  --summary "Five days in Kyoto while the maple leaves were still on the trees." `
  --note "Out of Tofuku-ji before six…"

# 带一张本地图片（会被复制到 assets/images/ 并写成相对路径）
node scripts/add-trip.mjs --city "Hangzhou" --start 2026-05-02 --image "D:\photos\west-lake.jpg"
```

脚本只修改 `data/trips.json`，不碰网页存档；改完 `git commit && git push` 即对所有访问者生效。

---

## 部署到 GitHub Pages（命令行，无需 gh CLI）

```powershell
# 1. 提交
git init -b main
git add .
git commit -m "travel diary: init"

# 2. 建仓库（token 从 git 凭据管理器取，绝不打印）
$token = ("protocol=https`nhost=github.com`n`n" | git credential fill | Select-String '^password=(.*)$').Matches.Groups[1].Value
$body = @{ name = "travel-diary"; description = "Travel Diary - month-based city travel journal"; private = $false } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "https://api.github.com/user/repos" -Headers @{ Authorization = "token $token"; "User-Agent" = "dsh" } -Body $body -ContentType "application/json"

# 3. 推送
git remote add origin https://github.com/<USER>/travel-diary.git
git push -u origin main

# 4. 开启 Pages（分支部署，不需要 Actions）
$pages = @{ source = @{ branch = "main"; path = "/" } } | ConvertTo-Json -Depth 3
Invoke-RestMethod -Method Put -Uri "https://api.github.com/repos/<USER>/travel-diary/pages" -Headers @{ Authorization = "token $token"; "User-Agent" = "dsh"; Accept = "application/vnd.github+json" } -Body $pages -ContentType "application/json"

# 5. 查构建状态（status 变成 built 即可访问）
Invoke-RestMethod -Uri "https://api.github.com/repos/<USER>/travel-diary/pages/builds/latest" -Headers @{ Authorization = "token $token"; "User-Agent" = "dsh" }
```

最终链接：

- 仓库名 **不是** `<user>.github.io` → `https://<user>.github.io/<repo>/`
- 仓库名 **是** `<user>.github.io` → `https://<user>.github.io/`

首次构建通常 30–90 秒。

---

## 本地预览

```powershell
python -m http.server 8765 --bind 127.0.0.1
# 打开 http://127.0.0.1:8765/
```

不要直接双击 `index.html`：`file://` 下 `fetch('data/trips.json')` 会被浏览器拦截。

---

## 改造成自己的版本

1. **标题 / 文案**：`index.html` 里 `.brand-title`、`.hero-title`（Travel Diary）、`.hero-desc`、`<title>`、`meta[name=description]`。
2. **配色**：`assets/css/style.css` 顶部 `:root`（`--ink`、`--accent`、`--line`、`--media` 等）；夜间模式在 `[data-theme="night"]`。
3. **字体**：`--font-body` = `"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif`（`--font-mono` 同族）；全部系统字体，不依赖 CDN。
4. **媒体尺寸**：`--media: 300px` 控制左侧媒体栏宽度；`.entry-media { aspect-ratio: 4/3 }` 只是无尺寸信息时的兜底比例，素材带 `width`/`height` 时会按真实比例自适应。
5. **正式使用**：把 `data/trips.json` 的 `trips` 换成自己的数组，`meta.demo` 设为 `false`。

---

## 常见问题

- **网页上加了记录，别人看不到？** 正常：页面编辑存在本机 IndexedDB。要让所有人看到，把导出的 JSON 写进 `data/trips.json` 并 push（或用 `scripts/add-trip.mjs`）。
- **视频很大怎么办？** 浏览器里添加的视频会以 base64 存进 IndexedDB，单条上限 60MB；正式发布建议把视频放进 `assets/media/` 并在 `trips.json` 里写相对路径。
- **换电脑怎么带走？** 「Data」→「Export JSON」，在另一台设备「Import JSON」。
- **隐私**：不要在公开仓库放精确住址、证件照等敏感信息。
