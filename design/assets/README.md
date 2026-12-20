# Argus Windows 素材

| 位置 | 使用方法 |
| --- | --- |
| `brand/Argus.svg` | 应用标志。标题栏和开发页使用前端同源副本 |
| `brand/Argus.ico` | Windows 程序图标。构建脚本嵌入资源，并回读检查 |
| `brand/Argus-*.png` | 16、24、32、48、64、128、256、512 和 1024 像素 |
| `brand/argusBot.svg` | Bot 助手图形 |
| `icons` | 从锁定版本的 LobeHub 包中提取的 9 个 SVG，用于模型和 Agent 识别 |
| `fonts` | Inter 与 Noto Sans SC 可变字体。各自的 `index.css` 包含对应字形分片的声明，保留同目录的 `files` |
| [licenses](licenses) | 22 份前端运行依赖的许可及署名，包含 [refractor](licenses/refractor.txt) 语法高亮和相关依赖 |

开发代码使用 npm 锁定的字体与图标依赖，在构建时打入桌面包，运行时无需向字体服务发请求。常规操作图标由 `lucide-react` 提供，参考 [设计规范](../DESIGN.md) 的尺寸和线宽。品牌标志仅用于识别对应服务。

## 核对与分发

在 `frontend` 执行 `npm run assets:check`，核对 143 份设计资源（121 份字体、图标与品牌资源，22 份许可）和一份单独的[分发声明](../../frontend/public/THIRD-PARTY-NOTICES.txt)。桌面构建通过 Vite 将声明放入应用资源。离线交互原型把同一份声明保留在 HTML 的 `third-party-notices` 模板中，复制单文件时也会带上许可。

升级依赖或修改品牌 SVG 后，运行 `npm run assets` 更新资源和分发声明，再执行 `node scripts/portable.mjs` 更新便携原型。脚本按锁文件读取前端直接和间接运行依赖，排除开发工具和 `@types` 声明包。LobeHub 图标包未附独立许可文件，脚本会核对[本地署名](licenses/lobehub.txt)中的版本、主页和 MIT 许可信息。升级该包时须先核对上游许可。另行检查品牌 PNG 和 ICO 是否需要同步更新。
