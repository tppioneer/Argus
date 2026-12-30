# 装扮规范 v2 与雪景重做设计

- **向后兼容的声明式规范 v2**：沿用零脚本沙箱、ZIP + JSON + 静态 PNG 限制和体积/像素上限。`frontend/src/client/sceneManifest.ts` 与 `frontend/src/ui/scenes.ts` 同时解析 `schemaVersion: 1` 与 `2` 并归一化为统一运行时模型。`v2` 扩展 `layers` 的七向锚点、`flipX`、`opacity`、`blendMode`、`pivot`、声明式常驻微动效（`sway / pulse / float`），以及可组合的 `effects[]`（`snow / particles / ground / ambient / flyby`）与统一 `z` 轴排序，支持自定义贴图粒子与低频天际划过彩蛋。
- **层叠隔离不遮挡正文**：`.scene-preview` 与 `.conversation:has(> .argus-scene)` 建立 `isolation: isolate`，`.argus-scene` 固定为 `z-index: -1` 且 `pointer-events: none`，并在非高对比度模式下为 Agent 回复及阅读区内容块保持背景色遮挡，确保圣诞老人雪橇与整层画布始终严格处于用户气泡、Agent 文字框、输入框与悬浮轮盘之下。
- **渲染质量与浅色模式修复**：取消 32ms 节流改为平滑 `dt` 驱动（保留隐藏、最小化、离开页面与减少动画自动停帧）。预渲染六角结晶、柔和散景与微尘多态雪花并加入缓慢自转；在两侧留白叠加受限透明度的冷雾氛围底衬，使浅色模式恢复通透纯白雪花；内侧羽化过渡放宽至 56px；移除积雪 2px 硬描边与像素噪点，以双层柔和渐变与统一 `z` 层次消除树底穿帮；树枝摇摆按指针速度连续调制。
- **内置装扮与素材重做**：将 `ScenePicker` 内硬编码的内置装扮抽离为 `BUILTIN_SCENES` 清单；重做内置 `christmas.zip`（非对称极简北欧松树、暖金呼吸灯效、顶角松枝星饰与低频 `santa-sleigh` 划过彩蛋）；保留 `minimal.zip` 验证 `v1` 兼容。用户导入包迁出 `localStorage` 留作后续独立工单。
