## Why
FIX-20 通过产品名称判断原线程选模。DSH 固定为 Flash，ZCode 只接受当前模型。两款上游协议均已在 Linux 回环环境保留三轮上下文。

## What Changes
- AG-25 将发现、当前模型、切换声明和选择入口统一到安装及会话契约。
- AG-26 通过 DeepSeek Harness ACP 的模型选项恢复和切换。
- AG-27 通过 ZCode Protocol 1 的模型目录和会话设置切换，携带目标推理档位。

## Impact
涉及真实接入、模型目录、SQLite 会话 JSON、工作台和原生历史。沿用原有执行权限、轮询器与队列。三项合并发布一个 Windows 体验版。
