# Argus Windows 素材

| 位置 | 使用方法 |
| --- | --- |
| `brand/Argus.svg` | 应用标志。标题栏和开发页使用前端同源副本 |
| `brand/Argus.ico` | Windows 程序图标。构建脚本嵌入资源，并回读检查 |
| `brand/Argus-*.png` | 16、24、32、48、64、128、256、512 和 1024 像素 |
| `brand/argusBot.svg` | Bot 助手图形 |
| `icons` | 从锁定版本的 LobeHub 包中提取的 9 个 SVG，用于模型和 Agent 识别 |
| `fonts` | Inter 与 Noto Sans SC 可变字体。各自的 `index.css` 包含对应字形分片的声明，保留同目录的 `files` |
| `licenses` | 字体、图标和前端运行依赖随附的许可及署名 |

开发代码使用 npm 锁定的字体与图标依赖，在构建时打入桌面包，运行时无需向字体服务发请求。常规操作图标由 `lucide-react` 提供，参考 [设计规范](../DESIGN.md) 的尺寸和线宽。品牌标志仅用于识别对应服务。

在 `frontend` 执行 `npm run assets:check` 可以逐个比较资源副本。升级依赖或修改前端品牌 SVG 后使用 `npm run assets` 更新副本，并检查 PNG、ICO 及许可证是否需要同步更新。
