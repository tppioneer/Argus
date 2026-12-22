# Q34 · 跟随便携版发布的 Windows 现场验收包

## 目标

R12-A 与 R12-B 需要真实 Windows 设备。两项现已由产品负责人[手动确认通过](15-acceptance.md#当前验收结论)。Q14 离线工具的程序和校验值固定在 0.6.0.13，无法覆盖此后的设置、对话及工作台变化。本次复用已发布的 0.6.0.32 便携程序和声明，保持安装包、程序文件和数据库不变。原 [Q14 交付](37-device-check.md)留作历史记录。

## 设计

- Windows 打包脚本在生成便携 ZIP 后调用独立的现场工具打包脚本。也可以单独针对 build/packages 下本次构建的便携 ZIP 生成工具包。核对原 ZIP 校验文件，在独立目录解包，只收录 Argus.exe、两份声明、验收脚本、测量源码、说明和版本清单。新包与便携包并列，单独发布 SHA-256。
- 脚本启动前核对 EXE 的 SHA-256 与 Windows 文件版本。记录客户端版本和便携 ZIP 的 SHA-256，便于区分不同批次。测量沿用 Q14 的单独临时用户目录、只读计数和原生窗口测量。人工测试与 CI 启动仍分别记为 operator 与 ci-startup。测试不会更改输入法、桌面缩放或采集其他窗口。
- 提示明确区分候选确认动作与发送，记录回车确认候选的实际观察结果。场景提示随当前设置和工作台调整。仅在有人操作时记录实体体验，不把 CI 数据算作真人操作。
- 验证交付包内每一个源文件与本次仓库内容一致。Windows CI 验证解压后的程序、许可和脚本，运行独立测试进程，核对版本及空白数据库。运行正常主流程，保留原生启动结果和单独的 WebView2 宿主测量。

## 下载与复验

从 [GitHub Releases](https://github.com/tppioneer/Argus/releases) 选择相应版本的 Argus-Device-Check.zip 和 SHA256SUMS.txt。

[.76 现场包归档](https://github.com/tppioneer/Argus/raw/release-archive/releases/Argus-Device-Check.zip) · [校验值](https://github.com/tppioneer/Argus/raw/release-archive/releases/Argus-Device-Check.zip.sha256) · [操作说明](../scripts/windows/device/README.txt) · [日常安装与便携版](21-windows-release.md)

在 Windows 测试账户中核对 SHA-256，解压到独立目录，退出其他 Argus 窗口。在解压目录按本机允许的方式使用 64 位 Windows PowerShell 5.1 运行 `./Check-Argus.ps1`。脚本只调整自己启动的测试窗口，按提示操作模拟项目。操作期间不改变系统缩放，不连接真实 Agent。仅保留经核对的 result.json 和脱敏样例局部图，不提交数据库、日志或整个临时目录。

- R12-A 单独记录回车是否确实选中中文候选及是否使用实体键盘长按回车。确认候选后会话与用户消息均为 0，最终发送为一条两行消息，排队为 0。空格或数字选词不能替代回车确认的证据。
- R12-B 复核项目、会话、待处理、审批。100% 测量 1000 × 600、1280 × 720、1340 × 836，125% 和 150% 各测 1340 × 836。逐项记录实际 DPI、内容尺寸、鼠标命中和模拟标识，人工记录跨屏结果。具体字段沿用 [Q14 记录定义](37-device-check.md)。

## 打包

在模块根目录用 PowerShell 7 运行 `./scripts/windows/package.ps1` 会一起准备便携 ZIP 和现场 ZIP。已有便携 ZIP 时使用 `./scripts/windows/package-device.ps1`，只核对时加 `-VerifyOnly`。版本从已打包程序的 Windows 产品版本资源读取。工具包只有 9 个文件，不依赖安装版。

以下校验值对应 [Q34 的历史现场包](https://github.com/tppioneer/Argus/raw/680981aed0f2267c6aae66aa4d5bd3d6a8c92537/releases/Argus-Device-Check.zip)。当前包请使用同一 Release 内的 SHA256SUMS.txt。

| Q34 交付 | SHA-256 |
| --- | --- |
| 0.6.0.32 便携 ZIP | `ed4de4bf11dc907ce09bfecf466ce68c41d02b75611c3f5a615a85cd83da7617` |
| 工具包与便携版共用的 EXE | `108952b61cd629ae55992aefdc7bd3b4a80904b64cb361a6dbd5e0bf1aea6308` |
| 0.6.0.32 现场 ZIP | `d84e89dac597cfaf53c7b6600ce27caf8e81e21fa3ef78c2338de5a4d09f00d3` |

## 本地核对

PowerShell 7 从已发布的 0.6.0.32 便携 ZIP 生成现场包，独立运行只读复核。主程序与声明、5 份脚本和说明、清单均匹配。解压完整性和两种客户端 ZIP 的原始校验值均通过。脚本语法、两份 C# 编译、32 项前端主流程、13 个事件回放、Go 主流程、go vet 和 39 项冻结参考核对通过。

## Windows 首次复核与调整

[e47b07c 的原生记录](https://github.com/tppioneer/Argus/actions/runs/50754755575/artifacts/17417533799)已核对，ZIP SHA-256 为 `ff128df49daa2f0e51ae576bd12977aae25aa46327b74c3028c21fd8febb0ede`。现场包在一次性 Windows 运行器打开 0.6.0.32，EXE 与便携 ZIP 哈希匹配。隔离数据库为空。初始可用桌面只有 1024 × 720，1000 × 600 符合，另两个尺寸无法容纳。后续 WebView2 验收宿主使用已有的临时分辨率调整流程，12 项均符合。

为让实际便携程序也能在相同桌面上测量，调整执行顺序。CI 先校验并解压现场包，再由现有桌面验收脚本在准备好操作区后依次启动独立便携程序和验收宿主。仍然只在 GitHub 一次性托管桌面临时调整分辨率，原有 finally 恢复逻辑保持不变。测试包自身不更改系统设置。

## Windows 复核结果

[c42216d 的原生验收步骤](https://github.com/tppioneer/Argus/actions/runs/50755644457)通过。[归档](https://github.com/tppioneer/Argus/actions/runs/50755644457/artifacts/17418915260)下载后复核 SHA-256 为 `e2834edcdfebfa4a5d5ba44af6ea6b095ff9f6b80dc4f5e0f5e735ba9dd6674e`。仓库记录统一为 UTF-8 和两空格缩进。

| 程序 | 证据 |
| --- | --- |
| [前一次初始桌面](evidence/q34-windows/initial-startup.json) | 1024 × 720 可用区域。仅 1000 × 600 满足要求。 |
| [现场包内的 0.6.0.32 程序](evidence/q34-windows/startup.json) | 1440 × 852 可用区域，96 DPI。1340 × 836、1280 × 720、1000 × 600 均与实测相符。主程序和便携 ZIP 的哈希匹配。独立数据库初始会话、用户消息与排队数均为 0。 |
| [Windows WebView2 验收宿主](evidence/q34-windows/native.json) | 项目、会话、待处理、审批在上述 3 个尺寸共 12 组实测，均为 96 DPI。CDP 合成输入后得到 1 条两行消息，无排队。 |

WebView2 验收宿主的 1000 × 600 截图覆盖[项目](evidence/q34-windows/project-1000x600-100.png)、[会话](evidence/q34-windows/conversation-1000x600-100.png)、[待处理](evidence/q34-windows/inbox-1000x600-100.png)、[审批](evidence/q34-windows/approval-1000x600-100.png)。

本次是 CI 启动与窗口测量，未操作真人交互提示。运行器只有一台显示器和 0409 英语输入语言。本轮 CI 未覆盖微软拼音、实体键盘、系统 125% 和 150% 缩放及跨屏移动。
