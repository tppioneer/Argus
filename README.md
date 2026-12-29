# Argus 实机验证场景

本分支 `validation-scenarios` 单独维护 Windows 客户端的手工与 Computer Use 验收资料。它有独立的 Git 历史，目录中包含操作说明、合成输入、空白记录表和选用的本地诊断工具。无需编译，不向 main 合并。

## 本地使用

在产品仓库外的目录执行一次，后续可进入新目录执行 `git pull --ff-only`。

```powershell
git clone --single-branch --branch validation-scenarios --depth 1 https://github.com/tppioneer/Argus.git Argus-Validation
```

也可以[只下载本分支 ZIP](https://github.com/tppioneer/Argus/archive/refs/heads/validation-scenarios.zip)。请让本地 Agent 在下载或解压后的目录工作。

### 直接发给本地 Agent

```text
请读取当前目录的 RUN.md，按默认套件用 Computer Use 在本机操作 Argus。先核对版本、真实模式和测试项目，再按顺序执行。只把指定 inputs 文件的正文发送给 Bot，禁止通过后台接口或改库完成测试。遇到登录、权限或项目不明确时停下告诉我。完成后给我逐项结论、截图路径和首个未通过步骤。
```

可以在提示末尾指定「测试项目为……」。使用已登录的真实模型会消耗额度。只选择无敏感资料的测试项目，单独留出一段不被其他人操作的时间。不要把本验收资料目录或产品开发目录选作测试项目。

## 场景索引

| 状态 | 场景 | 用途 |
| --- | --- | --- |
| 默认 | [BOT-01 至 BOT-04](scenarios/bot/0.6.0.130/README.md) | 单项委派、五选三、独立执行、后台唤醒和汇总溯源 |
| 选做 | [BOT-05 至 BOT-07](scenarios/bot/0.6.0.130/README.md) | 按钮对照、执行中追问、定稿后重启恢复 |
| 待实机复核 | [AGY-82](planned/AGY-82/README.md) | Windows .183 起，Antigravity 普通会话中断时手动导出脱敏回执 |
| 暂不执行 | [READ-01](planned/READ-01.md) | 后续版本的只读代码检索与证据验证 |
| 每轮填写 | [验收记录](templates/report.md) | 时间线、会话绑定、证据和结论 |

Bot 默认套件基线为 [Windows 0.6.0.130](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.130) · [产品提交 ed2fab7](https://github.com/tppioneer/Argus/commit/ed2fab7da3d5ac5f8c56937991c5916e782892af) · [设计与受控演练记录](https://github.com/tppioneer/Argus/blob/v0.6.0.130/docs/121-bot-mcp-delivery.md)。本地在线模型的结果必须另行记录。

## 后续维护

按 `scenarios/<模块>/<四段版本>/` 增加套件，保留旧版复测路径。每个套件标明适用版本、输入、通过证据、是否默认执行和依赖。新增规划先放 planned，随对应产品版本验收后再转入正式套件。不要提交个人运行记录、截图或凭据。
