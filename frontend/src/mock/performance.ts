import type { Message, PerformanceReply } from '../contracts/argus.js'
import { statistics } from '../client/performance.js'

const explanation = [
  '## 为什么这次优化有效？\n首屏封面是页面上最大的可见元素。过去，浏览器要等布局完成才会请求它，页面上就会多一段空白。\n',
  '1. **更早请求。** 在首屏图上使用 `loading="eager"`，浏览器发现图片时就能发起请求。\n2. **优先下载。** `fetchPriority="high"` 提示浏览器优先处理这张图。\n3. **选择合适的尺寸。** 用 `srcSet` 提供两种宽度，减少小屏设备下载的数据量。\n> 只给首屏主图提高优先级。下方的卡片图片继续按需加载，避免争抢带宽。',
]
const fragment = `<img
  src="/images/hero-1440.webp"
  srcSet="/images/hero-800.webp 800w, /images/hero-1440.webp 1440w"
  sizes="100vw"
  width={1440} height={640}
  loading="eager"
  fetchPriority="high"
  alt="落日下的群山和湖面"
/>`
export function performanceSample(
  text: string,
): { reply: string[]; attachments: Pick<Message, 'rich' | 'sources'> } | undefined {
  if (/为什么这次优化有效|解释首屏优化|首屏优化原理/.test(text))
    return { reply: explanation, attachments: { rich: { kind: 'explanation' } } }
  if (!/优化首页加载|优化首屏加载|对比首屏|首屏性能|首屏加载流程图|首屏加载图表/.test(text)) return
  const runs: PerformanceReply['runs'] = [
    [3.44, 2.02],
    [3.12, 1.75],
    [3.2, 1.84],
    [3.53, 1.95],
    [3.07, 1.64],
    [3.29, 1.88],
    [3.16, 1.81],
  ]
  const { before, after, drop } = statistics(runs)
  const path = 'src/home/Hero.tsx'
  const rich: PerformanceReply = {
    kind: 'performance',
    image: 'orbit-v1',
    small: 'hero-800.webp',
    large: 'hero-1440.webp',
    runs,
    summary:
      '首屏最大的可见元素是封面图。对照资源请求时间和渲染时间，确认瓶颈在图片请求启动过晚。优先加载首图，保留其余图片的懒加载。',
    seconds: 8,
    tools: [
      {
        name: '读取文件',
        target: path,
        source: 0,
        seconds: 0.2,
        args: 'read ' + path,
        output: '定位到首屏封面图片。',
      },
      {
        name: '编辑文件',
        target: 'Hero.tsx',
        source: 0,
        seconds: 0.4,
        args: 'edit ' + path,
        output: '更新图片尺寸、加载时机和请求优先级。',
      },
      {
        name: '运行命令',
        target: 'pnpm test:perf',
        seconds: 38.6,
        args: 'pnpm test:perf --page / --runs 7 --cold',
        output:
          '场景    首页 · 冷缓存 · 同一设备与网络\n优化前  LCP ' +
          before +
          ' s （中位数）\n优化后  LCP ' +
          after +
          ' s （中位数）\n退出码  0',
      },
      {
        name: '截取页面',
        target: 'home.svg',
        seconds: 1.3,
        args: 'capture / --size 1440x640',
        output: '首屏封面 · home.svg · 1440 × 640',
      },
    ],
  }
  return {
    reply: [
      '模拟优化将首屏封面图改为优先加载，其他图片仍按需加载。\n',
      runs.length +
        ' 次冷启动测试中，LCP 中位数从 **' +
        before +
        ' 秒** 降至 **' +
        after +
        ' 秒**，缩短了 **' +
        drop +
        '%**。',
    ],
    attachments: { rich, sources: [{ path, text: fragment }] },
  }
}
