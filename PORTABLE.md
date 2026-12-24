# 航迹 SkyLog · 可迁移项目说明

> 项目版本：**1.6.4** · 快照整理日期：2026-12-24
>
> 线上固定地址：<https://twim16.github.io/hangji-skylog/>
> GitHub 仓库：<https://github.com/Twim16/hangji-skylog>

本文档说明如何把项目迁移到另一台电脑/另一个目录、如何启动和测试、需要配置的环境变量、数据备份方式，以及哪些内容不在压缩包内。

---

## 1. 项目架构（先看这个）

航迹 SkyLog 是**纯静态、零运行时依赖**的网页应用：

- 只有 `index.html`、`css/`、`js/`、`assets/`（SVG favicon + 微信赞赏码）等静态文件；
- 原生 JavaScript，无框架、无构建步骤、无打包产物；
- 没有后端服务、没有服务端数据库、没有文件上传；
- 飞行记录保存在浏览器的 `localStorage`；意见反馈通过 Formspree 直接转发到作者邮箱（不存本机）；线上页面通过百度统计记录页面访问（不读取飞行记录）；
- 可选工具：Node.js 脚本用于本地启动、测试、截图、发布；Chrome 只用于截图/E2E。

因此：

| 检查项 | 本项目情况 |
| --- | --- |
| 应用依赖清单 | `package.json`（无 `dependencies` / `devDependencies`，无需 `npm install`） |
| 构建 | 不需要构建；源码即产物 |
| 数据库 / 建表 / 迁移脚本 | **无**（没有服务端数据库；见 `db/README.md`） |
| 本地上传数据 | **无**（没有上传目录/对象存储） |
| 用户数据 | 浏览器 `localStorage`，不在项目文件里，也不在压缩包内 |
| 环境变量 | 运行站点**不需要**；仅发布、截图、本地服务有可选变量 |
| 密钥 | 源码中无 API Key / 私钥；压缩包不包含 `tools/` 下的测试 SSH key；反馈使用公开的 Formspree 表单 ID，收件邮箱不进入源码；百度统计站点 ID 是公开的前端标识（不是密钥）；赞赏码是公开图片 |

---

## 2. 压缩包内容

包含：

- 页面与静态资源：`index.html`、`assets/`、`css/`、`js/`；
- 测试：`tests/`（Node 单元测试 + 浏览器 E2E）；
- 脚本：`scripts/`（`serve.mjs` 本地服务器、`capture.mjs` 截图、`publish-github.mjs` 发布、`previews/` 预览辅助）；
- 文档与预览：`README.md`、`PORTABLE.md`、`db/README.md`、`preview/`、`design/v2/`；
- 配置模板：`.env.example`、`.gitignore`、`.nojekyll`、`package.json`；
- 校验清单：`PACKAGE_MANIFEST.sha256`。

不包含（压缩时主动排除）：

- `tools/`：本地隧道二进制、云隧道工具、测试用 `serveo_key` 等，**含密钥/大二进制，不应进入分发包**；
- `deploy-state.json`：上一次发布的状态（owner/repo/URL/commit），属于部署机本地状态；
- `.env`、真实令牌/密钥文件；
- `node_modules/`、`.venv/`、`dist/`、`.git/`、`preview/_*`、`*.log` 等可重新生成或临时内容。

> 说明：意见反馈使用公开的 Formspree 表单地址（`js/app.js` 顶部 `FEEDBACK_ENDPOINT`，当前为 `https://formspree.io/f/mkjbpqvy`）；收件邮箱由 Formspree 账号管理，**不写入源码或压缩包**。迁到新环境/新作者时，请换成自己的 Formspree 表单地址，否则访客反馈会发到原表单所有者邮箱。压缩包内没有真实邮箱、GitHub token 或任何私钥。
>
> 打赏弹窗使用的微信赞赏码是 **公开给访客扫码的图片**（`assets/wechat-reward.png`，已裁去外层昵称/引导语），会随项目一起打包；它不是密钥。若你要把压缩包公开分发而不想包含赞赏码，可在分发前替换成占位图片（缺失时会显示「待作者配置」占位）。

---

## 3. 依赖与外部工具

| 用途 | 要求 | 说明 |
| --- | --- | --- |
| 运行站点 | 任意现代浏览器 + 静态文件服务器 | 无运行时依赖 |
| 本地启动（推荐） | **Node.js 18+** | `scripts/serve.mjs`，零第三方包 |
| 本地启动（备选） | Python 3 | `python -m http.server` |
| 单元测试 | Node.js 18+ | `node tests/run-all.js`，无第三方包 |
| 浏览器 E2E / 截图 | Node.js 18+ + Chrome / Chromium | 非默认 Chrome 路径用 `SKYLOG_CHROME` 指定 |
| 发布 GitHub Pages | Node.js 18+ + GitHub 发布授权 | `GITHUB_TOKEN` 仅发布时使用 |

> 开发和打包验证使用的 Node 版本为 **v24.22.3**；`scripts/serve.mjs`、`tests/run-all.js` 面向 Node 18+。  
> 没有 `package-lock.json`、没有需要安装的 npm 包；`package.json` 只保存版本号与脚本入口。

---

## 4. 启动说明

### 4.1 最快启动（Node，零依赖）

在解压后的项目根目录（`skylog/`）执行：

```powershell
node scripts/serve.mjs
```

然后打开：<http://127.0.0.1:4173/>

- 带示例数据：<http://127.0.0.1:4173/?demo=1>
- 换端口：`node scripts/serve.mjs --port 4174`（或设置环境变量 `PORT=4174`）
- 局域网访问：`node scripts/serve.mjs --host 0.0.0.0`（默认只监听 `127.0.0.1`）
- 如果 `node` 不在 PATH 中，用安装的 Node 可执行文件完整路径运行同一脚本。

当前打包环境里 Node 不在系统 PATH（位于 DSH runtime 内），所以验证时使用了完整路径；普通 Node 18+ 环境直接 `node ...` 即可。`package.json` 也提供 `npm start`，效果等价。

### 4.2 Python 备选

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

### 4.3 注意

- 不要长期用 `file://` 直接打开 `index.html`；部分浏览器对 `file://` 的 localStorage 持久化行为不同，建议通过 HTTP 访问。
- 本项目没有构建步骤；修改 `js/` / `css/` / `index.html` 后刷新页面即可生效。
- 本地服务不会对外网开放（默认 127.0.0.1）；需要分享时才使用静态托管或隧道（隧道工具不在包内）。

### 4.4 测试与截图

```powershell
# 单元测试（Node 18+，66 项）
node tests/run-all.js

# 浏览器 E2E（需要 Chrome；命令见 README 的“验证”章节）
# 例如，先启动本地服务到 4173，再运行：
node scripts/capture.mjs --url "http://127.0.0.1:4173/index.html" --out preview/_e2e.png --width 1440 --height 1000 --dpr 1 --profile preview/_e2e-profile --eval-file tests/e2e.in-page.js

# 重新生成预览图（全部命令在 README / package.json）
npm run capture:desktop
```

E2E 覆盖：实时 24H、连续 168H、任意 24H/168H、类型拆分、重叠/顺序校验、月历悬停日摘要与当天详情（含跨午夜/未来计划）、统一区间信息条、百度统计接入与本地/测试排除、反馈直发（mock fetch）、导航、刷新持久化、第三行合规提醒与打赏弹窗等；当前共 **66 项单元 + 352 项 E2E = 418 项**（针对 1.6.4）。

---

## 5. 配置与环境变量

### 5.1 运行站点需要什么？

**不需要任何环境变量。** 纯静态页面没有服务端读取配置，启动后即可使用。

### 5.2 可选环境变量

模板见根目录 [`.env.example`](.env.example)。注意：这是一个**说明模板**，本项目不会自动加载 `.env`；请在 PowerShell / 终端里设置对应环境变量。

| 变量 | 何时需要 | 说明 |
| --- | --- | --- |
| `GITHUB_TOKEN` | 仅发布/更新 GitHub Pages | GitHub classic PAT，勾选 `repo`（或 GitHub OAuth 登录后临时获取）；**不要写入文件或提交**；脚本不会打印 token |
| `SKYLOG_CHROME` | 仅截图 / E2E | Chrome/Chromium 可执行文件路径；不设置时自动探测 |
| `PORT` | 可选，本地 Node 服务 | 默认 `4173`；也可用 `--port` |
| `HOST` | 可选，本地 Node 服务 | 默认 `127.0.0.1`；也可用 `--host` |

PowerShell 临时设置示例：

```powershell
$env:GITHUB_TOKEN = "ghp_..."   # 只放在当前终端；发布后马上关闭终端或移除变量
node scripts/publish-github.mjs --repo hangji-skylog
Remove-Item Env:GITHUB_TOKEN
```

```powershell
$env:SKYLOG_CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node scripts/capture.mjs --url "http://127.0.0.1:4173/index.html?demo=1" --out preview/desktop.png
```

### 5.3 反馈直发表单（不是操作系统环境变量）

- **当前表单地址**：`js/app.js` 顶部 `FEEDBACK_ENDPOINT = 'https://formspree.io/f/mkjbpqvy'`。表单 ID 是公开地址（不是密钥）；收件邮箱由 Formspree 账号管理，不写入源码、页面或压缩包。
- **配置覆盖**：也可用 `#feedbackForm[data-feedback-endpoint]` 或 `window.SKYLOG_FEEDBACK_ENDPOINT` 临时覆盖；优先级为全局变量 → 表单 data 属性 → `FEEDBACK_ENDPOINT`。
- **迁移到新作者**：在 Formspree 注册并新建表单 → 把 `FEEDBACK_ENDPOINT` 换成自己的 `https://formspree.io/f/xxxxxxxx`；否则访客反馈会继续发到原表单。E2E 用 mock fetch，不依赖真实表单地址；预览图成功状态也用 mock。
- **QQ 邮箱收不到 Formspree 邮件时**：检查垃圾邮件；仍收不到可按 Formspree 文档打开 `https://formspree.io/unblock/<注册邮箱>` 解除自动退信屏蔽，再到 Account → Linked Emails 对 PENDING 邮箱点重发；如仍收不到，换能收信的邮箱或 GitHub 登录，否则反馈通知也会漏。页面失败时会保留内容并提示重试，不会打开邮件应用。
- **当前提交方式**：提交到 `https://formspree.io/f/mkjbpqvy`（JSON）；返回 2xx 且 `ok` 不为 false 时显示「已发送」，否则保留输入并提示失败。无本地副本、无 mailto 后备。
- 在线版本（<https://twim16.github.io/hangji-skylog/>）使用发布时的实际配置。

### 5.4 打赏二维码（不是密钥）

- 打赏入口在页脚最底部；弹窗使用 `assets/wechat-reward.png`（当前为裁剪后的微信赞赏码，528×528，去掉了外层昵称/引导语）。
- 这是公开收款二维码，直接放在静态页面里即可；不需要微信支付 API、商户号或任何后端密钥。访客选金额后扫码，在微信中确认/输入对应金额。
- 更换赞赏码：在微信重新保存赞赏码 → 裁成正方形二维码区域 → 覆盖 `assets/wechat-reward.png` → 重新运行 `npm run capture:reward` 并检查 `tests/e2e-v5.in-page.js`。
- 若图片缺失，页面会自动切到「微信赞赏码 · 待作者配置」的占位状态；不会报错或影响其他功能。

### 5.5 访问统计（百度统计）

- 线上页面在 `<head>` 的 `#baidu-tongji` 加载百度统计：站点 ID `00725af34482014e3c2e28360eb4e95b`，脚本地址 `https://hm.baidu.com/hm.js?...`。ID 是公开的前端标识，不是密钥；收件/账号信息不在代码中。
- 统计只记录页面访问（PV/UV、来源、设备、粗略地域等）；**不读取 `localStorage` 飞行记录，也不读取反馈内容**。页脚有「访问统计：百度统计」。
- 查看数据：百度统计后台 → 趋势分析 → 流量趋势 / 实时访客，以及来源分析、访客分析；数据可能有延迟；广告拦截/爬虫/禁用 JS 会导致偏小。
- 本地预览（localhost / 127.0.0.1）、`file://`、`?noanalytics=1` 不加载统计脚本；自动化测试也使用这些排除条件，避免把测试访问计入线上。
- 更换站点/作者：在百度统计新建站点，替换 `index.html` 中 `#baidu-tongji` 里的 `hm.js?` ID；同时更新 README 隐私说明与 `tests/e2e-v8.in-page.js` 中的期望 ID。

### 5.6 不需要打包的东西

- `tools/` 内的 `serveo_key`、隧道二进制、临时下载器：不包含，不要在迁移时复制；
- 发布 token、真实 `.env`、浏览器登录态：不包含；
- `deploy-state.json`：不包含；需要更新线上时，阅读第 7 节重新发布即可。

---

## 6. 本地数据与备份（无数据库）

项目没有服务端数据库，也没有本地上传的数据目录。飞行记录与偏好只存在于**当前浏览器、当前网址（同源）的 localStorage**；意见反馈经 Formspree 直发，不保存在本机。线上页面通过百度统计记录页面访问（PV/UV、来源、设备、粗略地域等），统计脚本不读取 `localStorage` 中的飞行记录，也不读取反馈内容；页脚有「访问统计：百度统计」说明。本地预览、`file://`、`?noanalytics=1` 不加载统计脚本。

### 6.1 localStorage 键

| key | 内容 | 是否建议备份 |
| --- | --- | --- |
| `skylog.data.v1` | 飞行记录档案（Schema v2） | **必须** |
| `skylog.prefs.v2` | 7 天卡片查看方式 | 可选 |
| `skylog.demo.v1` | 示例模式内存存储 | 不需要（刷新重置） |

> v1.5 及以前版本会把反馈副本存到 `skylog.feedback.v1`；v1.6 起不再读取或写入该键，旧副本也不会随备份脚本导出。如需清理，可在 DevTools 中删除该键或清除站点数据。

### 6.2 一键备份（Console）

在站点页面按 F12 打开 DevTools → Console，粘贴并回车：

```js
(() => {
  const keys = ['skylog.data.v1', 'skylog.prefs.v2'];
  const dump = { exportedAt: new Date().toISOString(), origin: location.origin, values: {} };
  keys.forEach((key) => { dump.values[key] = localStorage.getItem(key); });
  const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'skylog-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
})();
```

下载的 JSON 文件就是你的本地档案备份；请放到安全位置。

### 6.3 一键恢复（Console）

在**同一站点源**（例如都是 `https://twim16.github.io`，或都是 `http://127.0.0.1:4173`）打开站点，按 F12 → Console：

```js
(() => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = async () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const backup = JSON.parse(await file.text());
    Object.entries(backup.values || {}).forEach(([key, value]) => {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
    location.reload();
  };
  input.click();
})();
```

恢复后页面会自动刷新。也可以手动在 **Application → Local Storage** 里逐项粘贴对应值，效果相同。

### 6.4 同源限制（重要）

- 备份只能恢复到**相同 origin**（协议 + 域名 + 端口一致）的站点。`http://127.0.0.1:4173` 与 `https://twim16.github.io` 是不同源，不能直接互通。
- 换电脑/换浏览器/换站点域名时，应先在新站点打开旧备份并恢复，再使用。
- 线上固定地址：<https://twim16.github.io/hangji-skylog/>；请在**这个地址**里恢复长期数据，不要在临时链接里录入重要记录。
- 清除浏览器站点数据、使用无痕模式或无痕窗口，都会让本地数据不可用/丢失。
- 项目 zip **不包含**浏览器 localStorage 数据；它只包含源码、静态资源与文档。

### 6.5 本地上传的数据

本项目没有上传接口、上传目录或服务端图片；不需要备份上传文件。预览图是仓库内的静态素材，随项目打包。

---

## 7. 部署现状与更新

### 7.1 当前状态

- 网站**已经部署**到 GitHub Pages（固定 HTTPS 地址）：<https://twim16.github.io/hangji-skylog/>。
- 线上版本对应 1.6.4（2026-12-24 发布）；GitHub Pages 构建状态为 built，线上 E2E 77 + 38 + 96 + 68 + 28 + 16 + 11 + 12 + 6 = 352 项、单元 66 项全部通过。
- 本地预览不是常驻服务；需要时用第 4 节的命令启动，默认 <http://127.0.0.1:4173/>。
- 本次迁移压缩包不包含 `deploy-state.json` 和 GitHub 令牌；它用于另一台机器/另一个目录恢复源码。

### 7.2 更新线上（需要 GitHub 授权）

1. 在经授权的终端设置 `GITHUB_TOKEN`（classic PAT，`repo` scope；或使用 GitHub CLI 登录授权后获取临时 token）；
2. 在项目根目录执行：

   ```powershell
   $env:GITHUB_TOKEN = "ghp_..."   # 只放在当前终端
   node scripts/publish-github.mjs --repo hangji-skylog
   Remove-Item Env:GITHUB_TOKEN
   ```

3. 脚本会更新已有仓库的 `main` 分支并等待 Pages 构建；更新后访问地址不变。
4. 不要在 `js/app.js` 或任何文件里写入 token，也不要把 `.env` 提交到仓库。

> 发布脚本会排除 `tools/`、`deploy-state.json`、`preview/_*`、`*.log` 和临时文件。第一次对空仓库发布会自动创建一个初始提交（GitHub 空仓库的 git data API 报 409 的处理已内置）。

---

## 8. 压缩包校验

压缩包内附带 `PACKAGE_MANIFEST.sha256`，记录包内文件（不含 manifest 自身）的相对路径、大小与 SHA-256。解压后可以：

```powershell
# 在解压目录（含 skylog/ 的目录）查看清单
Get-Content .\skylog\PACKAGE_MANIFEST.sha256

# 用 Node 校验每个文件的 SHA-256（脚本思路见 PACKAGING_REPORT.md）
node -e "const fs=require('fs'),path=require('path'),crypto=require('crypto'); const root='skylog'; const lines=fs.readFileSync(path.join(root,'PACKAGE_MANIFEST.sha256'),'utf8').trim().split(/\r?\n/); let bad=0; for(const l of lines){ if(!l.trim()||l.startsWith('#'))continue; const m=l.match(/^([0-9a-f]{64})\s+\*?(.+)$/); if(!m){bad++;continue;} const h=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,m[2]))).digest('hex'); if(h!==m[1]){bad++; console.log('MISMATCH',m[2]);} } console.log(bad?('FAIL '+bad):'OK '+lines.length+' files'); process.exitCode=bad?1:0;"
```

本次打包的完整校验记录（解压数量、哈希、单元/E2E 结果、密钥扫描）见外部的 `PACKAGING_REPORT.md`。

---

## 9. 常见问题

**Q：解压后直接双击 `index.html` 可以吗？**  
可以打开页面，但为了 localStorage 持久化和 E2E/预览一致，建议用 `node scripts/serve.mjs` 或 `python -m http.server` 通过 HTTP 访问。

**Q：为什么压缩包里没有数据库/迁移文件？**  
因为项目没有服务端数据库；数据在浏览器 localStorage，见第 6 节和 `db/README.md`。

**Q：意见反馈怎么直接发到我的邮箱？需要配置什么？**  
项目通过 Formspree 公开表单转发：访客点「提交反馈」→ 发送到 `FEEDBACK_ENDPOINT` → Formspree 发邮件给表单账号邮箱。收件邮箱不进入源码/压缩包，也不需要 SMTP 密码或 API Key；迁移后换成自己的 Formspree 表单地址即可。QQ 邮箱收不到验证/通知时，见第 5.3 节的处理。

**Q：为什么 `npm install` 没东西可装？**  
项目没有运行时 npm 依赖，也没有构建步骤；测试和脚本只用 Node 内置模块。Chrome 是 E2E/截图的外部工具。

**Q：为什么我微信/手机上打开的旧临时链接里记录不见了？**  
记录按域名保存在浏览器中；旧临时隧道地址与固定 GitHub Pages 地址不同源，不会自动带过来。请使用固定地址，并按第 6 节备份/恢复。
