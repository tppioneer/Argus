// The prototype stores references to local sample artifacts, never executable markup.
export const before = [3.44, 3.12, 3.2, 3.53, 3.07, 3.29, 3.16]
export const after = [2.02, 1.75, 1.84, 1.95, 1.64, 1.88, 1.81]
function median(sample: number[]) {
  return [...sample].sort((a, b) => a - b)[Math.floor(sample.length / 2)]
}
export const baseline = median(before)
export const result = median(after)
export const faster = ((1 - result / baseline) * 100).toFixed(1)
export const source = `<img
  src="/images/hero-1440.webp"
  srcSet="/images/hero-800.webp 800w, /images/hero-1440.webp 1440w"
  sizes="100vw"
  width={1440} height={640}
  loading="eager"
  fetchPriority="high"
  alt="落日下的群山和湖面"
/>`
export const diagram = `flowchart LR
  A[解析 HTML] --> B{选择图片}
  B -->|小屏示例| C[hero-800.webp]
  B -->|大屏示例| D[hero-1440.webp]
  C --> E[优先下载]
  D --> E
  E --> F[绘制首屏]`
export const summary = `我把首屏封面图改为优先加载，其他图片仍按需加载。\n7 次冷启动测试中，LCP 中位数从 **${baseline.toFixed(2)} 秒** 降至 **${result.toFixed(2)} 秒**，缩短了 **${faster}%**。`
export const request = '首页打开有点慢，帮我优化首屏加载，对比一下改动前后的效果。'
export const reasoning =
  '首屏最大的可见元素是封面图。对照资源请求时间和渲染时间，确认瓶颈在图片请求启动过晚。优先加载首屏图，保留其余图片的懒加载。'
export const calls = [
  {
    action: '读取文件',
    target: 'src/home/Hero.tsx',
    elapsed: '0.2 秒',
    input: 'read_file("src/home/Hero.tsx")',
    output: '首屏封面使用了 loading="lazy"，首屏外的卡片也使用了懒加载。',
  },
  {
    action: '编辑文件',
    target: 'Hero.tsx',
    elapsed: '0.4 秒',
    input: 'apply_patch("src/home/Hero.tsx")',
    output: '- loading="lazy"\n+ loading="eager"\n+ fetchPriority="high"',
  },
  {
    action: '运行命令',
    target: 'pnpm test:perf',
    elapsed: '38.6 秒',
    input: 'pnpm test:perf --page / --runs 7 --cold',
    output:
      '场景    首页 · 冷缓存 · 同一设备与网络\n优化前  LCP 3.20 s  (中位数)\n优化后  LCP 1.84 s  (中位数)\n退出码  0',
  },
  {
    action: '截取页面',
    target: 'home.svg',
    elapsed: '1.3 秒',
    input: 'capture("/", { width: 1440, height: 640 })',
    output: '首页首屏预览已保存为 home.svg，尺寸 1440 × 640。',
  },
] as const
export type View = 'chart' | 'code' | 'image' | 'flow'
export type Report = 'overview' | View

// Only the performance example uses this data. Unrelated conversations stay text-only.
export function followUp(text: string): { text: string; report?: Report } | undefined {
  if (/流程|mermaid|时序/i.test(text))
    return {
      report: 'flow',
      text: '浏览器依据视口、设备像素比和网络情况，从 `srcSet` 里选取一张合适的图片。两条分支表示不同设备的选择。',
    }
  if (/截图|界面预览|图片|看图(?!表)|图像/.test(text))
    return {
      report: 'image',
      text: '这是优化后的首页首屏。图片提前请求，原有的标题、按钮和封面构图保持不变。',
    }
  if (/代码|实现|片段|tsx|源码/i.test(text))
    return {
      report: 'code',
      text: '只改首页的封面图。在 `Hero.tsx` 中设置 `loading="eager"` 和 `fetchPriority="high"`，并保留响应式图片尺寸。',
    }
  if (/图表|折线|数据|对比|曲线/.test(text)) return { report: 'chart', text: summary }
  if (/原理|原因|解释|说明|为什么|总结|注意|文字|分析|风险|方案/.test(text))
    return {
      text: [
        '### 为什么这次优化有效？',
        '首屏封面是页面上最大的可见元素。过去，浏览器要等布局完成才会请求它，页面上就会多一段空白。',
        '1. **更早请求。** 在首屏图上使用 `loading="eager"`，浏览器发现图片时就能发起请求。',
        '2. **优先下载。** `fetchPriority="high"` 提示浏览器优先处理这张图。',
        '3. **选择合适的尺寸。** 用 `srcSet` 提供两种宽度，减少小屏设备下载的数据量。',
        '> 只给首屏主图提高优先级。下方的卡片图片继续按需加载，避免争抢带宽。',
      ].join('\n\n'),
    }
  if (/报告|完整|全部|首屏|加载|lcp/i.test(text)) return { report: 'overview', text: summary }
}
