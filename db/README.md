# 数据库 / 迁移 / 建表脚本说明

**本项目没有服务端数据库，也没有 ORM、SQL 建表或迁移脚本。**

航迹 SkyLog 是纯静态前端应用：

- 没有 Node / Python / PHP 后端服务；
- 没有 SQLite / PostgreSQL / MySQL / Supabase 等数据库；
- 没有用户上传文件或服务端图片存储；
- 飞行记录与界面偏好保存在**浏览器 `localStorage`**，按网址（同源）隔离；意见反馈通过 Formspree 直接发到作者邮箱，不在本机留副本。

因此，本项目没有需要执行的“数据库迁移 / 建表脚本”；数据迁移请使用浏览器数据备份/恢复流程，详见 [PORTABLE.md](../PORTABLE.md) 的“本地数据与备份”章节。

## 当前浏览器本地键

| key | 内容 | 说明 |
| --- | --- | --- |
| `skylog.data.v1` | 飞行记录档案（Schema v2，`{ version, records }`） | 核心用户数据；换设备/换域名前请备份 |
| `skylog.prefs.v2` | 最近 7 天查看方式（`calendar` / `rolling`） | 界面偏好，可选备份 |
| `skylog.demo.v1` | 示例模式内存存储 | 仅在 `?demo=1` 时使用，刷新重置，不需要备份 |

> v1.5 及以前版本会在 `skylog.feedback.v1` 保存反馈本机副本；v1.6 起不再读取或写入该键。旧副本如需清理，可在 DevTools 中删除该键或清除站点数据。

## 快速备份思路

1. 打开站点（例如 <https://twim16.github.io/hangji-skylog/>），按 F12 打开 DevTools；
2. 进入 **Application → Local Storage → 当前站点源**；
3. 复制 `skylog.data.v1` 等键的整段 JSON 值，保存到本地文件；
4. 恢复时在**同一站点源**下把值写回对应 key，刷新页面。

`PORTABLE.md` 里提供了可直接粘贴到 Console 的一键下载 / 恢复脚本，以及同源限制说明。
