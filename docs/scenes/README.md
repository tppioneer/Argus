# 制作 Argus 会话装扮

在 **设置 → 常规 → 外观 → 主题装扮** 选择「圣诞雪景」。在预览区拨动一侧的树、扫过下沿，再点「完成」。选择「关闭」可停用，取消设置会放弃本次修改。「减少动态效果」和系统减少动画任一生效时只显示静态布景。装扮默认关闭，与明暗配色独立。

## 五分钟做一个自己的包

1. 下载 [最小示例](../../frontend/public/scenes/minimal.zip) 或 [完整圣诞雪景](../../frontend/public/scenes/christmas.zip)，展开到一个空目录。GitHub 文件页可点 Download raw file。
2. 在 UTF-8 编码的 `manifest.json` 中，把 `id` 改为 `winter-lab`，写入自己的名称和作者。内置的 `christmas` 不能覆盖。编辑器可关联 [JSON Schema](manifest.schema.json)，不要往清单中插入额外字段。
3. 用透明底静态 PNG 替换 `assets/tree.png` 和预览封面 `preview.png`。深色版可单独提供。把左侧图层的 `interaction` 设成 `"swing"`，试试把 `effects.speed` 调成 24。也可在 effects 中把 density 和 height 都设成 0，仅保留侧饰。
4. 在包含清单的目录打开 PowerShell，执行下面的命令。不要把外层文件夹一起压进去。
5. 点击「导入 ZIP」，在实际配色下检查预览，点「完成」。修改同一 ID 的包时先移除旧包，再导入新版。更改不满意可点「取消」。如果只想暂停，选「关闭」即可保留已导入包。

```powershell
Compress-Archive -Path manifest.json, preview.png, assets -DestinationPath ..\winter-lab.zip
```

## 规范 v1

ZIP 采用 Store 或 Deflate。根目录必须有清单及封面，可附最多 10 张素材。包 ≤ 1 MiB，解压合计 ≤ 3 MiB，清单 ≤ 16 KiB，单图 ≤ 1 MiB 且宽高各不超过 1536 像素，所有图片合计 ≤ 400 万像素。仅支持静态 PNG。文件名区分大小写。只使用包内声明的参数与图像，不执行脚本、读取工作区或请求远程素材。已导入包与启用状态保存在当前 WebView 配置中，导入列表编码后最多 250 万字符，清除该配置会移除本地副本，请保留 ZIP。

| 清单字段 | 约束 |
|---|---|
| schemaVersion | 必填，整数 1 |
| id | 1–32 个字符，小写英文字母开头，可含数字和短横线，不能与已有 ID 冲突 |
| name / author | 分别为 1–24、1–40 个字符，不含控制符 |
| version | 主题版本，三段数字，每段 1–3 位 |
| minClient / maxClient | 客户端四段版本，每段 1–3 位，兼容区间包含两端 |
| layers | 0–8 个图层，按 z 从低到高绘制，同层按声明顺序 |
| effects | 可选，省略时使用下表默认值 |

| 图层字段 | 说明 | 默认值 |
|---|---|---|
| anchor | left / right 靠两侧下方，background 居中，bottom 底部居中 | 必填 |
| light / dark | assets/ 下的 PNG，主文件名由 1–40 个英文字母、数字、下划线或短横线组成 | light 必填，dark 回退到 light |
| scale | 0.2–2，保留宽高比并限制在可用范围 | 1 |
| offsetX / offsetY | 各 −120 至 120 逻辑像素，右、下为正 | 0 |
| minWidth | 会话区最小宽度 0–3000，设置预览忽略这个限制 | 0 |
| z | 0–10 | 0 |
| interaction | none 或 swing，仅命中可见图像的非透明部分才摇摆 | none |

| effects 字段 | 范围 | 默认值 |
|---|---|---|
| density | 0–180，粒子数向上取整，也影响回积速度 | 90 |
| speed | 5–100 逻辑像素/秒，按雪花大小变化 | 35 |
| height | 0–60 逻辑像素，也受会话区高度限制 | 32 |
| radius | 扫雪半径 8–80 逻辑像素 | 32 |
| swing | 摆幅上限 0–15 度 | 8 |
| returnMs | 回弹时间 300–3000 毫秒 | 1200 |

画布固定在主会话。所有图层和雪都裁剪到阅读栏、输入区之外的留白内，居中素材应将主要图案放在两侧。窄窗口侧饰会缩小或隐藏。悬停只读取坐标，文字选择、链接、输入与滚动仍归原控件处理。
