# Windows x64 安装与恢复

请从 [GitHub Releases](https://github.com/tppioneer/Argus/releases) 下载。自 [0.6.0.76 体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.76) 起，Assets 直接提供安装程序 EXE、免安装 ZIP、现场验收 ZIP 和 SHA256SUMS.txt。使用 `Get-FileHash .\Argus-Setup-Windows-x64.exe -Algorithm SHA256` 与同版清单核对。[历史归档](https://github.com/tppioneer/Argus/tree/release-archive/releases)保留旧安装 ZIP、校验文件和截图指南。下方每个旧包的校验值仅适用于对应归档。详见 [REL-01](104-github-releases.md)。

0.6.0.76 的 Mock 数据库保持版本 3，独立 Codex 会话库使用版本 10。Windows 10/11 x64 需要 WebView2 Runtime。便携版和安装版均未签名。安装器不联网、不自动启动、不申请管理员权限。用户应核对来源和 SHA-256，遵循所在组织的软件策略。

## 截至 GA-02 的历史版本

V0.5 的 #3 至 #8 对应 0.6.0.58 至 .63。V0.6 至 V0.9 对应 .64 至 .71。V0.9.1 的 #9、#10、#11 依次对应 .72、.73、.74。GA-01 的 .75 包含以上全部修复。[GA-02 的 .76](103-profile-upgrade.md) 统一安装版与便携版的升级和备份流程，推荐使用 .76。各期归档保留原始构建和校验值，供定位版本使用。

- **升级顺序**　如需单独验证 V0.9.1，请先安装 .74 再升级 .75。首次打开 .75 时会在用户目录的 `.argus/db` 中备份原有的 v9 会话库，并迁移到 v10。旧客户端无法直接使用 v10 库。并排核对请使用独立的 Windows 用户。
- **验证入口**　打开 Bot 任务后，Node 项目的命令批准卡提供“相关测试与基线对照”。按测试名称片段运行，选中至少两个同一提交的候选任务做集成。工作台的“搜索”可用单号找回原会话。详见 [V0.9.1 验证](101-scoped-verification.md) 和 [GA-01 验证](102-live-catalog.md)。
- .64 至 .68 在没有第二个可用执行者的 Windows 环境不显示交接摘要。对应会话作业失败，.69 恢复预览后已通过[两版 Codex 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50855998562)。
- .70 的常规会话检查通过，新增 Windows 混合工作树检查未通过。详见 [.71 修订与证据](98-native-checkout.md)。

## 安装和升级

先退出所有 Argus 窗口。安装到当前用户的 %LOCALAPPDATA%\Programs\Argus（LIC-01 之前为 Argus Mock），从开始菜单启动。再次安装时沿用同一个应用标识和已安装的目录，已有安装不会迁移。卸载只移除应用和快捷方式。便携版解压到独立目录后启动，使用同一份用户数据，两种版本请勿同时打开。

应用在 %USERPROFILE%\.argus 下维护 db 和 log。正常安装和卸载都不操作该目录。升级前如需自存备份，关掉所有窗口后复制整个 db 目录到受保护的位置。数据库含对话、路径和本地提示词，请勿上传。

## 数据迁移与恢复

真实会话使用单独的 codex.db。0.6.0.41 与 0.6.0.42 使用 v5。0.6.0.43 起依次增加项目 Bot、批次修订、分配和本机偏好，0.6.0.50 至 .74 使用 v9，.75 和 .76 使用 v10。升级旧的真实库前保留同目录 codex-v版本-随机标识.db 副本。不要将真实库与下述 Mock 库互换。详情见[实际表结构](07-storage.md)。

从 0.6.0.9 开始，首次打开版本 1 或 2 时，先在 db 内用 SQLite VACUUM INTO 生成独立的 argus-v1-*.db 或 argus-v2-*.db 快照，包含已提交的 WAL 数据，再以事务升级到版本 3。新建和已是版本 3 的库跳过备份。旧版客户端无法打开版本 3，切勿用旧程序回写。备份失败则停止升级，迁移事务失败回滚，不清空原库。备份与数据库受相同的用户目录权限保护。M02 之前已经完成的升级无法补生成旧版备份。

### 同一用户的安装版与便携版

安装版覆盖安装，便携版解压到新目录后启动新版 Argus.exe。两种方式都先完全退出旧程序。共用 Windows 用户目录下的资料，复制程序目录不会复制会话。更换程序、卸载安装版或移除解压目录无需清空资料。只有需要升级数据库结构时才会生成快照，日常使用和替换同结构的程序不会反复备份。

### 从升级前快照恢复

建议优先使用新版继续工作。恢复会回到快照时间点，之后的数据不会自动合并。

1. 关闭所有 Argus 客户端。先将 `%USERPROFILE%\.argus\db` 整个目录另存到安全位置，核对副本后将原目录改名保留。新建空的 db 目录。
2. 若有关闭程序后保存的完整备份，可原样复制该完整目录。只需还原一个数据库时，从刚才保留的完整目录复制其他未受影响的文件，跳过待还原库及其同名 -wal、-shm、-journal 文件。
3. 在新目录中，选择迁移前的 `codex-v9-*.db` 副本另存为 `codex.db` 以恢复本机会话。恢复模拟工作区时只将 `argus-v1-*.db` 或 `argus-v2-*.db` 副本另存为 `argus.db`。不要互换两个库，不要使用 .partial 文件，也不要拼接不同时间的数据库和日志。
4. 用新版程序启动，核对原项目、会话及单号对应的记录。保留原始备份直到核对完成。数据库快照不恢复 Git 仓库内容、工作树、第三方登录凭据或外部文件。


## 验证设计

- Go 主流程用临时目录生成含项目、会话、消息、偏好的 schema 1 库。核对迁移后的记录和独立备份，从备份恢复到另一临时目录后再读取。
- Windows CI 用固定的 M01 便携包作为旧版程序，套用同一安装模板，在临时目录安装、启动、退出，再写入模拟会话和偏好并覆盖升级到当前编译的生产宿主。另在全新目录恢复 v2 快照。核对完整检查点，卸载后检查两份用户数据仍在。另用验收宿主演练 WebView2 工作台与持久化。只走正常流程。
- 在 Windows 上使用 PowerShell 7 运行 scripts/windows/build.ps1，然后使用 Inno Setup 6 和 scripts/windows/installer.ps1 打包。标准安装向导为英文。输出在 build/installer，保留主程序及两份第三方声明。未做代码签名、应用商店分发和自动更新。

## GA-02 · 0.6.0.76 历史归档

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.76/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.76/Argus-Setup-Windows-x64.zip.sha256) 来自 [31ef477 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50935407462/artifacts/17494798287)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](103-profile-upgrade.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `34b4314ab97b1819eede56520d06a636b26ef2b77ca380b3afa6ab3e942a2551` |
| 压缩包内安装程序 | `5ef2389ac50e635933716566cde23d3f32e0c684952c66dd00ca3c70873810c8` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/31ef477f8d08eade2344b95fbde779a4bc3e31e8/releases/Argus-Windows-x64.zip) | `6a4f0e409b3b70e458c8d74417b3b5c831ade2507a40dfb2f185443d3b6b2cf3` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/31ef477f8d08eade2344b95fbde779a4bc3e31e8/releases/Argus-Device-Check.zip) | `b8554d191e0e108c828a791850d4aec516cd4c83e89eb8b5fdc99d71b6037d34` |

## GA-01 · 0.6.0.75 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.75/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.75/Argus-Setup-Windows-x64.zip.sha256) 来自 [b13d1cc 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50868232080/artifacts/17466887690)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](102-live-catalog.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `7a2077fc9d10cd782be3d85d65b4003daaac12f23444ec141aee7c48fdcd8c69` |
| 压缩包内安装程序 | `f7d304b6967d011b9e6c16474b2ba4f9608c1a8cf0022f8af01feeb26de1dbad` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/b13d1cc948b27e4c8ad82327dcebab0d7981eea3/releases/Argus-Windows-x64.zip) | `821c0a68579f445d496c1d19d454c94f47c7bfe4589a5655de51b5c206338d00` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/b13d1cc948b27e4c8ad82327dcebab0d7981eea3/releases/Argus-Device-Check.zip) | `f2c8b6dc89d41848574d0d9dd4cd968fb6b05d52ff2d2affb2a03c35d2a8ed8b` |

## ISSUE-11 · 0.6.0.74 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.74/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.74/Argus-Setup-Windows-x64.zip.sha256) 来自 [114d69c 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50867322327/artifacts/17467411490)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](101-scoped-verification.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `57ee90e2e3ec14a3c02e0b5c62feae7299b92aa5273c81b87a16699c1762b868` |
| 压缩包内安装程序 | `98f3c853505753d8683a8e02a9c3d9190439b302507564b7b758cfb40daad3a7` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/114d69c669a7677cf34bdc94dac0ae5eaad4bda8/releases/Argus-Windows-x64.zip) | `e41d2102d8482aa4a86dd5d2d3ea7f361444a6f0a4ae584dbfc8ea809900f12d` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/114d69c669a7677cf34bdc94dac0ae5eaad4bda8/releases/Argus-Device-Check.zip) | `1f4cac752ee9005d7cd6571259b319c136d803424ab1e3f414b9f2ca2f4c3966` |

## ISSUE-10 · 0.6.0.73 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.73/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.73/Argus-Setup-Windows-x64.zip.sha256) 来自 [58a0c49 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50866169744/artifacts/17466597709)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](100-task-markdown.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `3c9dde9d8a698619e2b273ff53553b37b5f224a1d8f8769f9a9154201d0d0d76` |
| 压缩包内安装程序 | `9542d0345a0b5397e6449c0d4bbb90261d325c9550e2ceb6300bc099e04b0672` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/58a0c4925727b671e670ae2f3129e2de16b2109b/releases/Argus-Windows-x64.zip) | `a04cb865d4f1000541767dac2ea71277b90dd000b5dcca135173aa8abff3b16c` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/58a0c4925727b671e670ae2f3129e2de16b2109b/releases/Argus-Device-Check.zip) | `6fd36bbdfdf03841b1a94b9db74697349eff038cd91976e40016ed67bd87f383` |

## ISSUE-09 · 0.6.0.72 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.72/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.72/Argus-Setup-Windows-x64.zip.sha256) 来自 [36aca7f 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50865713461/artifacts/17466975119)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](99-live-report.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `812d15fca454466b847ccb16925d50eaf2a356667eea76ce239087b8579aa329` |
| 压缩包内安装程序 | `93f9b4a38f7e54c309c490326383af7ae465b86a921e1e96233fc5db40df04b8` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/36aca7f73d55e37693717be7034d63dc764e5713/releases/Argus-Windows-x64.zip) | `aed9a6748063641cb875d1ff23da673904450b1b0161a55357b1481df113b2be` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/36aca7f73d55e37693717be7034d63dc764e5713/releases/Argus-Device-Check.zip) | `9b887de3d6a68b6120836913cfd83b49cb7d032c58a0106902cb5f8ddea9f117` |

## AG-10.1 · 0.6.0.71 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.71/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.71/Argus-Setup-Windows-x64.zip.sha256) 来自 [17f97c9 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50859708627/artifacts/17464135362)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](98-native-checkout.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `caade142fba4bbf9ae509439345721f7a2ae8a204d9c7f614fab2c3a0b0e87aa` |
| 压缩包内安装程序 | `82b407e9ca86e181946322f41db61f6c47d1c3691cfdfd401e5721dc95d11068` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/17f97c96c16665716674618f3938074c20fbd380/releases/Argus-Windows-x64.zip) | `65180be3ddaf37142c1c686eb8c5c4012531b840d9e5473b6d9d554d16954be7` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/17f97c96c16665716674618f3938074c20fbd380/releases/Argus-Device-Check.zip) | `ce2e1a4c4d3ad39093a75c6809cb5aa3e8d05d9ecb2691a83280a3058db153ec` |

## AG-10 · 0.6.0.70 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.70/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.70/Argus-Setup-Windows-x64.zip.sha256) 来自 [e76e6ae 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50858077257/artifacts/17462077600)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](97-mixed-execution.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `a053a3d8742c93d705e0a4069d009ef0aba4e3ef0af9816d2aa59584d78cf2b1` |
| 压缩包内安装程序 | `69d64d452ba93061bcb4522294fa5b988e8b34db644df32852c352bafc7c2fba` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/e76e6aef65aad07202ce8eb35b455c4ff518869f/releases/Argus-Windows-x64.zip) | `2901bd0865d85325254d8539aa1f1fc24ef92a0940729b78583dc96c7b62bd84` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/e76e6aef65aad07202ce8eb35b455c4ff518869f/releases/Argus-Device-Check.zip) | `5d38f22cc9470964ceb71ed7c799ed42a196972f890ccebe1859d43c3942fd70` |

## AG-09 · 0.6.0.69 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.69/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.69/Argus-Setup-Windows-x64.zip.sha256) 来自 [772bc4c 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50855998562/artifacts/17462132035)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](96-agent-proposals.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `829bda8c183e888a6e57178b8fc5d37aa2cf4c995b4421c60520cf068a368fe1` |
| 压缩包内安装程序 | `846bfd188890d7f0c507e8b35d261c9525e758b84051acc2687c31920cf9dbd3` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/772bc4ce5acd2488f51ba36e43504fa01aa58423/releases/Argus-Windows-x64.zip) | `1bc9bc58fc27c80d1fb075c782a114da4588dca8f23a1e288e8c739e8adfba77` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/772bc4ce5acd2488f51ba36e43504fa01aa58423/releases/Argus-Device-Check.zip) | `8bcebd0d641f7f9eaedfadde5343bfc7a4094a1fc3435397f607b227f010ef0b` |

## AG-08 · 0.6.0.68 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.68/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.68/Argus-Setup-Windows-x64.zip.sha256) 来自 [32b6648 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50855221529/artifacts/17462250453)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](95-zcode-stdio.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `3e0e01413ccca0ab6336ab12eeaaad46af0d0bf469a1f9d6838622274ea1e5e8` |
| 压缩包内安装程序 | `c7f960e8b33cceb62b2fb4c64eab0eaaba77ba86938faab31caf9be2c1b2d479` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/32b6648ca80583fafa5fc06385ef3aa8b3cf1047/releases/Argus-Windows-x64.zip) | `12fab5532591b03293d1ce02ec1f50c97695f0f946903bd6eeee8c28fe889281` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/32b6648ca80583fafa5fc06385ef3aa8b3cf1047/releases/Argus-Device-Check.zip) | `7bc9c7c9843a27ebe75c5827f96a959a90fe83b6abbe0a33cb5912324d739f75` |

## AG-07 · 0.6.0.67 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.67/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.67/Argus-Setup-Windows-x64.zip.sha256) 来自 [6188d7b 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50854624701/artifacts/17459928811)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](94-antigravity-acp.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `ffe8d1c5045f3e9eb8d3e64b0520e935926edc6875ca636263e6b699185a2432` |
| 压缩包内安装程序 | `351957a19ef6f7f356c23a4866905939b15ff6a7300ad47f825c99730885f0ec` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/6188d7b951383a9e8002107096ae9a941fe50067/releases/Argus-Windows-x64.zip) | `aa5dee2ac662db6507d9a8d71990b8403858e17e7bf63260fc17c616477157fa` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/6188d7b951383a9e8002107096ae9a941fe50067/releases/Argus-Device-Check.zip) | `cf11ef3d1d8cf67c737a9f154d246273b8bb275a141eb2f02db10b8f69399e19` |

## AG-06 · 0.6.0.66 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.66/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.66/Argus-Setup-Windows-x64.zip.sha256) 来自 [917eb88 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50853804866/artifacts/17459389519)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](93-dsh-session.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `f4e2d2cd2cc17bf1b57a4ecedfecc662b5d24960d8ded7676bc448c75489e298` |
| 压缩包内安装程序 | `638d61ce97ff4c13a032ac0bbbcf9fab1a867b6aeaa8feb3382e831900f5620c` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/917eb88d5cbc635dfaf487cd5f60b6cd28bf0231/releases/Argus-Windows-x64.zip) | `09e00a24ca0b23f03ddd2789cb860a468352dd034e2b88cfb718c3291a400cd3` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/917eb88d5cbc635dfaf487cd5f60b6cd28bf0231/releases/Argus-Device-Check.zip) | `50c658f89da342e48b027072b88f0dea23d20cd84323e81418d88ad232086325` |

## AG-05 · 0.6.0.65 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.65/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.65/Argus-Setup-Windows-x64.zip.sha256) 来自 [fc57e4d 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50853100349/artifacts/17461325518)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](92-opencode-acp.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `c105e7a1f66858482d2b97e65a9eda168e5067ee35d811c44a957ecdbe328723` |
| 压缩包内安装程序 | `50081fc76c5f2531a5e94df573cedd65309a729aead96c3d9180d04fe420b024` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/fc57e4d7c3e5a8cc6ddd9cd9ea31db1336c569a5/releases/Argus-Windows-x64.zip) | `17a6fc850ca2f9d2cd0ba88d93c7072c0664a40816a2084322e9e21f7f725461` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/fc57e4d7c3e5a8cc6ddd9cd9ea31db1336c569a5/releases/Argus-Device-Check.zip) | `6211518bfae1cc0181da32cc0a73e2c119328ccf2a0d789789aa9ba3a0e1f1c1` |

## AG-04 · 0.6.0.64 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.64/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.64/Argus-Setup-Windows-x64.zip.sha256) 来自 [43559ea 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50852277291/artifacts/17460946386)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](91-agent-programs.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `94cf28a092aa60e8a3de2c816335678dc5fbec2148adf10826d92a2c547aa95a` |
| 压缩包内安装程序 | `575c2ea5250957512903fb157024515e6554eb0a16fe9e45d447ac774aeae958` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/43559ea706654e8c5147d723dc0a428f0a7abd1c/releases/Argus-Windows-x64.zip) | `bedb4e1172c1fb1f5fcd7632e7ce970966c9dbee21751cb74d18c6ac054e78de` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/43559ea706654e8c5147d723dc0a428f0a7abd1c/releases/Argus-Device-Check.zip) | `20dc7e2b0f5fd902e4391afcd2cee3e34d21893e6a7a37a43accb5df5c9fb0d4` |

## ISSUE-08 · 0.6.0.63 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.63/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.63/Argus-Setup-Windows-x64.zip.sha256) 来自 [6126f70 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50851752360/artifacts/17460890113)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](90-dispatch-card.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `6428ad8d7ffc58013cf27c38bf7bff1059e27112b77ce3252614543d158a9dd8` |
| 压缩包内安装程序 | `f886c8122f26b8e44352280c332723cb93fc019893d9ff9323b13b3392b87528` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/6126f70aa388cf8cb873e41eb178f77e53b5dc5e/releases/Argus-Windows-x64.zip) | `34e3c60aaecb1dcfcd718d66f87b7f5821c2b4782fcfab4d1e5e86cd61fbb68a` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/6126f70aa388cf8cb873e41eb178f77e53b5dc5e/releases/Argus-Device-Check.zip) | `70e133d33b699b6b825ec7fbdc20512cffec14aff303a0874e31523e09839771` |

## ISSUE-06 · 0.6.0.62 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.62/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.62/Argus-Setup-Windows-x64.zip.sha256) 来自 [0d270b9 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50851426396/artifacts/17460141002)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](89-bot-navigation.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `9b4173aae8095cec619510f838b913dd4c5cb9e760c7c80ed9ff0d6e4a110329` |
| 压缩包内安装程序 | `e694bcebc7ce8b512cb71f11f2e98f28407ec638e0897821aa02dce7476f92a3` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/0d270b96842c8d364ef190ce97f30054396ad7d0/releases/Argus-Windows-x64.zip) | `95579874db9c1c300419214b1a27edf8938ac9a6224a9fa550a8710798c00731` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/0d270b96842c8d364ef190ce97f30054396ad7d0/releases/Argus-Device-Check.zip) | `91f30dd9c9ad1fa0e8b52c347b3cbc9bead763a1026f846b883b17b90bfbaebc` |

## ISSUE-07 · 0.6.0.61 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.61/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.61/Argus-Setup-Windows-x64.zip.sha256) 来自 [0715264 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50851202173/artifacts/17460685148)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](88-delivery-titles.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `6d3f484871f4842b524c860d10d7d87e6c5cae6755be0e58cba01094b901d6e2` |
| 压缩包内安装程序 | `a7ddce07ad6ef7fd465b6c7af9efa04c31250c6990c11091f174fe26a6f49d06` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/07152648fa43eca2e4a05d55ada3eb90e7342437/releases/Argus-Windows-x64.zip) | `278de007b0fe6680be0ace14fbac07783d87b7b2510e78cb16d94eb846ac4e2c` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/07152648fa43eca2e4a05d55ada3eb90e7342437/releases/Argus-Device-Check.zip) | `17c709146ec3ce2707a25c16d617b41b4fc90e371f2c1d125d88f8c80f976acb` |

## ISSUE-03 · 0.6.0.60 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.60/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.60/Argus-Setup-Windows-x64.zip.sha256) 来自 [64353e8 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50850982447/artifacts/17458874545)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](87-delivery-progress.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `703d202b336825151e298be71037086e51c39a4a631f3d5046459e2253802bda` |
| 压缩包内安装程序 | `a66a493739ebdfe1019566a16adee44f541044612a927e04ac225549ea408ca7` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/64353e8060686119ceb2b02f62d887b6a40ec65e/releases/Argus-Windows-x64.zip) | `1890c05152be98bb87814276245bfbae6ea45149acd0a864a4f2570e422e1105` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/64353e8060686119ceb2b02f62d887b6a40ec65e/releases/Argus-Device-Check.zip) | `94f12f23869e115cf616216f9543ca81f1edf70f7a5bfe5ee89d4daac3161beb` |

## ISSUE-04 · 0.6.0.59 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.59/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.59/Argus-Setup-Windows-x64.zip.sha256) 来自 [766002b 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50850759872/artifacts/17458957286)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](86-reuse-commit.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `7b058d5499c455178829d5118bf7372ec5ee09ec4ad3e4c603b1fcfe721b8028` |
| 压缩包内安装程序 | `cc644760c3a7658d63928e4f253e13fff233053fa597604543359426f0aa0203` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/766002bb4be7c2971e537c8d3c800560772f38ee/releases/Argus-Windows-x64.zip) | `6c439f3a67eb56f9d814d284757e707a64d9872872522024227d4c2dc68b7805` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/766002bb4be7c2971e537c8d3c800560772f38ee/releases/Argus-Device-Check.zip) | `ea6fd4163563b3cc8d0ed83407a0383745cd546767ba4fc55311ac96cd434381` |

## ISSUE-05 · 0.6.0.58 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.58/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.58/Argus-Setup-Windows-x64.zip.sha256) 来自 [110634b 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50850528442/artifacts/17458289144)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](85-verification-sources.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `f86075a96e9c2d03533ebfb5b732f854198b4e94eae6c1c54efef7c9fbd92fe0` |
| 压缩包内安装程序 | `8dfee5a8ab17da6e0621cfb96476384f903edd6232b3bfe16019c1eb0fc3c997` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/110634b4e0d1819416572b3da3e514da2705b1cc/releases/Argus-Windows-x64.zip) | `46a4101821d5ad3483ecd9143ccafa769341611b1ceb143f4988454245fc3c1d` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/110634b4e0d1819416572b3da3e514da2705b1cc/releases/Argus-Device-Check.zip) | `076b7bc210635ac3c7928b068119712ec7f5ba9569bc55245a50d10617f3d7c2` |

## ISSUE-02 · 0.6.0.57 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.57/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.57/Argus-Setup-Windows-x64.zip.sha256) 来自 [44473fd 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50845420887/artifacts/17456547371)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](84-mock-task-actions.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `aac93cc5c87e620b13a30d47a18cd60833f14c7084043dc878520d19f0b1f698` |
| 压缩包内安装程序 | `c613065f6b4bf70ccc2f67319aa6f50c2b8404dff70bb32a207f49b2139a88c4` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/44473fd57a8da85a1e12d275ba32bba4ab4c05d7/releases/Argus-Windows-x64.zip) | `9a2841c6bad62d77bad44d0ab7d88d6ce32895597a8b6b52101816b34bf27a8c` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/44473fd57a8da85a1e12d275ba32bba4ab4c05d7/releases/Argus-Device-Check.zip) | `fee93b5d776415cee6ed89b258fd9e5374c93690b2bb6adb99b248f6c37d3e7b` |

## V0.5-交付核对 · 0.6.0.56 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.56/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.56/Argus-Setup-Windows-x64.zip.sha256) 来自 [321ca68 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50840200060/artifacts/17454043684)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](83-delivery-scope.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `8dfd5cfe72b3789332bf12ae0b9bb984b6f809fe507352b547d50c69fa046f92` |
| 压缩包内安装程序 | `688a6d8f1ddefa885e0d61727d574d32abcbc9a6e096a95a230038867ea151b3` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/321ca68e76c1857185a5cff0630399aab83c7ff3/releases/Argus-Windows-x64.zip) | `143f47fca4bbc5e3837e013fd53a9e5fb9c10aa2a9afba3d21e21c4a89ba1505` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/321ca68e76c1857185a5cff0630399aab83c7ff3/releases/Argus-Device-Check.zip) | `7b0dff8b2e0db9ae81e2bd06a3881fd78e24cbf290cb81e2c00f59b4cdb0df23` |

## V0.5-复验 · 0.6.0.55 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.55/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.55/Argus-Setup-Windows-x64.zip.sha256) 来自 [e8f2a00 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50839602288/artifacts/17454778350)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](82-task-integration.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `d9a7df748ee0af90b90ce029cdc90af7c064f8dcc61e445476ddac3204c178a0` |
| 压缩包内安装程序 | `eaa54ac3748c448639a6717d08904eec529eaa7d054c56914e40a3b82143fe67` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/e8f2a0000508d9c75724975888faa28bebb4a5ea/releases/Argus-Windows-x64.zip) | `4168180982287d4ec432433a26c049732b2093cadb1df2b1e6f08bda15676bf9` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/e8f2a0000508d9c75724975888faa28bebb4a5ea/releases/Argus-Device-Check.zip) | `71d81857d3e3b89fb18f0103ce303b676f4a322b3f455812946bf53c4cc1ac8e` |

## GIT-02 · 0.6.0.54 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.54/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.54/Argus-Setup-Windows-x64.zip.sha256) 来自 [a8ea45d 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50838325102/artifacts/17454817463)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](81-git-delivery.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `62a318ee544a8738334ceb03792e58400b66b3e151cb07f83e27c0823054b46a` |
| 压缩包内安装程序 | `170a96d62bc877dd7cd6109c4b0597da13adb8e2bb7cb3f1ddb00c62e982f56a` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/a8ea45d8e52bce90a5a3b39d21cd1087f23ee038/releases/Argus-Windows-x64.zip) | `6f1dc51dbcbe6d02e0bb070fe91d6b9e75cb5c7d4f6152f7b411693828c09fcd` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/a8ea45d8e52bce90a5a3b39d21cd1087f23ee038/releases/Argus-Device-Check.zip) | `83b459367b47291d0695a89b5da485a48c842e3ddffa2b46501f4d8e1791eba6` |

## GIT-01 · 0.6.0.53 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.53/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.53/Argus-Setup-Windows-x64.zip.sha256) 来自 [5419d9b 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50837491203/artifacts/17452289526)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](80-conversation-files.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `e89489782b7e32c74d1af051901e0468d907141a2f334326d926ef8a7aa81e02` |
| 压缩包内安装程序 | `fb86395c45a7f1b3b301a19bc97c776858e170df28e89860a7f0aaee58d8199e` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/5419d9b63f4f1b13912050456b5143e309ebef69/releases/Argus-Windows-x64.zip) | `47aaa79e033342b047eb72fadce8cb83c385e9dcf2521b28a7016bedfb3b64b8` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/5419d9b63f4f1b13912050456b5143e309ebef69/releases/Argus-Device-Check.zip) | `77b62e9f149dc78fa1c465f29752e7ddf254578092043b715caaa932df980cf8` |

## AG-03 · 0.6.0.52 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.52/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.52/Argus-Setup-Windows-x64.zip.sha256) 来自 [890b65d 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50836926189/artifacts/17452754930)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](79-archive-recovery.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `23488dd64e5760c5b3d706d1cfdf06e67a2866f821a441a0cb8eeaba10cfa9cf` |
| 压缩包内安装程序 | `da025d259b472800e7b6dd6d7e45609d2158cd8c32433f140281077705c39e4f` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/890b65d9384eba28a770b6f8e2acba3141386097/releases/Argus-Windows-x64.zip) | `7450e4299dc6e7b96440078aae7e565022f8b0bd6d74d30707953c8a5264a583` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/890b65d9384eba28a770b6f8e2acba3141386097/releases/Argus-Device-Check.zip) | `649371706ef08eacb1eea6a7d2b1caab84ef79dd23b648e84186caf3b409c916` |

## AG-02 · 0.6.0.51 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.51/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.51/Argus-Setup-Windows-x64.zip.sha256) 来自 [265a278 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50836469518/artifacts/17453607458)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](78-agent-handoff.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `9675798e835309d1e2e3ba7b5074ccc1997a5e64b8cf6889f5337e350fcb3a5f` |
| 压缩包内安装程序 | `1204cf6370e6e047130eb33479595bdf760cef4aa028f1391534f4ea94a69705` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/265a2781fb739fd2662ea2e501dec0ae4bb6c919/releases/Argus-Windows-x64.zip) | `ca88ad7c4924b41e7ff9ff763e1fcf8bc959bf4fc0f420cd960fb1f7316d2840` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/265a2781fb739fd2662ea2e501dec0ae4bb6c919/releases/Argus-Device-Check.zip) | `9f21a422aec77bbeb88808a25919e58de5643e590b1e34890e5b7e76f08fe1b4` |

## AG-01 · 0.6.0.50 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.50/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.50/Argus-Setup-Windows-x64.zip.sha256) 来自 [d69dfa1 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50836118592/artifacts/17453590606)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](77-agent-history.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `ede0f42f1195e66dca5f54cabca99d85741fa22b1601fd1460836870059e6691` |
| 压缩包内安装程序 | `5c70201e3cb1ecb9817b1b32e1b0737889d05eb6bab01d598e4152a66d606b2d` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/d69dfa1992bb501398714d36fad0e5779fbcb2c0/releases/Argus-Windows-x64.zip) | `7508275f3667d8ef41ccafa5d94dc0bc7d2cb49c6a07267b5f126eb5916fdc08` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/d69dfa1992bb501398714d36fad0e5779fbcb2c0/releases/Argus-Device-Check.zip) | `975c73f3776fe8ec0b82412f3e8bcc5695efa8e6f48ebb815d953badf9eb2b7c` |

## SCH-03 · 0.6.0.49 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.49/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.49/Argus-Setup-Windows-x64.zip.sha256) 来自 [f0e165a 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50835908766/artifacts/17452129121)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](76-focus-decisions.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `2311c7e84c03938c67b5f4394f499e4c8a85365bbef2150ea249a331b78563af` |
| 压缩包内安装程序 | `ddfea8099f843ee8abcc49bc2b54d0c655876b63af6b9693a16b4ecaa591e625` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/f0e165ad92996ff3abb318ff3f53a42d9996d594/releases/Argus-Windows-x64.zip) | `1d6cc64bf177e69580490f5c2a088c84095e466536a648b2f0ab5a398a2154c0` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/f0e165ad92996ff3abb318ff3f53a42d9996d594/releases/Argus-Device-Check.zip) | `7500b80a2924bb450ded569b1c455bd0b8b6dfea8af1b9295f52f963fe822cd4` |

## SCH-01 · 0.6.0.47 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.47/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.47/Argus-Setup-Windows-x64.zip.sha256) 来自 [799cf69 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50834367580/artifacts/17450639306)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](74-model-scheduling.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `c6ee9eb14797c95e9f6868c58fc3c8b42b0c0295a02492d7b543d0f2fb91b390` |
| 压缩包内安装程序 | `e011a6a99ff070d380890d43a62e1f4cf140d72cfddccf3142d06cbe7f09019b` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/799cf69a93fa966dfe8c672699cb468435ed42d4/releases/Argus-Windows-x64.zip) | `d1a3e14771a465b8707865c097509e8dfdceab57794cb496c87cc29a76adec47` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/799cf69a93fa966dfe8c672699cb468435ed42d4/releases/Argus-Device-Check.zip) | `da124cf559252615b7bdb586935d365391eff168debaf0cee5629ba5b10a39d0` |

## BOT-04 · 0.6.0.46 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.46/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.46/Argus-Setup-Windows-x64.zip.sha256) 来自 [fdc8b09 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50833539414/artifacts/17450453818)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](73-task-decisions.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `92c899712d39ca47dd192262ed361a18aed219216686bf53f50029558d8aa0bb` |
| 压缩包内安装程序 | `1e47422bdd09e30c446c95eaf7a95ec9fc5ebe6e434caafde5e5b3b09ed267c6` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/fdc8b0986c5dbebb6fe6f0d3b6257e08b38a4f40/releases/Argus-Windows-x64.zip) | `6bc05f20da1bdcb8a42b72243bfa2d16d3bbd2b80460657b2de4edeb50e30fa5` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/fdc8b0986c5dbebb6fe6f0d3b6257e08b38a4f40/releases/Argus-Device-Check.zip) | `4cdaf0d080d536b65530267534477e82e8b25ad1eec316b3a43103a10182dc74` |

## BOT-03 · 0.6.0.45 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.45/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.45/Argus-Setup-Windows-x64.zip.sha256) 来自 [7501dcf 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50833166761/artifacts/17451686735)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](72-bot-dispatch.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `b6ce7afa629d063a0668198fc0a4b9c6c587db69115ddb27db1d7abda0c0ff58` |
| 压缩包内安装程序 | `8d76c329ba6203e9a074e6380e6c4197270d66c989e416423121e6865c249bd7` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/7501dcfc771f85c2932337e01fe5d050bced36ab/releases/Argus-Windows-x64.zip) | `8ba7d45a0f66440ab7c155cbf5b5d37327cac806079b6c075d35c07fba0bb1b7` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/7501dcfc771f85c2932337e01fe5d050bced36ab/releases/Argus-Device-Check.zip) | `d706f949484647fcce94d012aca4f12b1df34b9258c6b69033d58995555aea06` |

## BOT-02 · 0.6.0.44 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.44/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.44/Argus-Setup-Windows-x64.zip.sha256) 来自 [e510d81 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50832523110/artifacts/17451856269)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](71-bot-planning.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `ef35fd85917f7c82476116d91c6fc01d236d5d40725188a31d8d45c062aceac8` |
| 压缩包内安装程序 | `944d6b087c5e0b9bced5e86cc6fddc6b7c72f0a992e79097b0c8cddeea8a7eee` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/e510d813854e17939d0c253c513640746fbb5f49/releases/Argus-Windows-x64.zip) | `9a44701daed6ac32cf275a8d83b4f197f3d7486b8f0d2b9e6cccd75540e95cfa` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/e510d813854e17939d0c253c513640746fbb5f49/releases/Argus-Device-Check.zip) | `14efb0315bc0299692eebf0a1d76efb5912207ee9e55a1d0c0e281a8c48a4a69` |

## BOT-01 · 0.6.0.43 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.43/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.43/Argus-Setup-Windows-x64.zip.sha256) 来自 [89cf219 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50832007274/artifacts/17450996963)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](70-project-bots.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `99d745b40b745b5dc72887524adf2bbc343c0c4b1a18f7a98da950d40df2063f` |
| 压缩包内安装程序 | `b296f3637d0e9c117ac50f02eb2d1536687e3ea3ebb040c0fc453eeb9e10103b` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/89cf2190736fddac180dccef47099d091e4e258b/releases/Argus-Windows-x64.zip) | `63e8e474d65c8640c6503db3759fcb451d1c3a8b3cf9e79376efdf7df9c2c7a5` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/89cf2190736fddac180dccef47099d091e4e258b/releases/Argus-Device-Check.zip) | `bc4247503755d19b415acabd7ee37c952f9c91911274ccc74012e3e35999c467` |

## MOCK-UI · 0.6.0.42 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Setup-Windows-x64.zip.sha256) 来自 [0526443 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50821212770/artifacts/17446199631)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](69-mock-ui.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `e9b57b2d19b20eb1b75f7e2f4bc92c3dfb50742769117d133d35cbf2d8cda1dc` |
| 压缩包内安装程序 | `1e5ab3ef933d5876e5969092b56b1977348c0332adc882e1239b911d4176197c` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/0526443ca99561e9e274e1e014c1d3350abea3a0/releases/Argus-Windows-x64.zip) | `6d4696c0a10399ce6eb630f9b3781f4f0ad9dc95b3d4db59704056d0c936642c` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/0526443ca99561e9e274e1e014c1d3350abea3a0/releases/Argus-Device-Check.zip) | `772afb2727d554c067429e5d518fbdcde584f593d6dcaf0bdc3d5bf128e2cb0b` |

## LIVE-08 · 0.6.0.41 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.41/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.41/Argus-Setup-Windows-x64.zip.sha256) 来自 [f0bdd5a 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50819312379/artifacts/17446285580)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](68-execution-receipts.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `e540d60097820a1d7cc39e81b06159ec9f13815626590329d580dfbc76d9e38e` |
| 压缩包内安装程序 | `079d806139689aba865f808f6eeb86e941ecde8392b47aea54b3342cf2558a5a` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/f0bdd5aaea75f1292d303587d71ebadf7bf6132e/releases/Argus-Windows-x64.zip) | `7844239ecfb81237bf1827327fbacfaf0ed0fc5c8bd3b821a88d190b1edc3491` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/f0bdd5aaea75f1292d303587d71ebadf7bf6132e/releases/Argus-Device-Check.zip) | `ae3b78147d889dcf62c3e3ab8b7e20eaa679130cd76afe1982e8585158c076ae` |

## LIVE-07 · 0.6.0.40 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.40/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.40/Argus-Setup-Windows-x64.zip.sha256) 来自 [8ace38c 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50817786710/artifacts/17445660680)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](67-controlled-edits.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `61c4774a670aa4a38ca31732c25bb6132d50a34c0fa9faa3ea178886d67527e5` |
| 压缩包内安装程序 | `1a48f05c36aef7b91fb310e3cd866c422eed57032e543bdb98aad06951b04500` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/8ace38c9c5e0c2a9465794474203349b13d950a6/releases/Argus-Windows-x64.zip) | `0b5ced83ff7c39ef433e2b8fae043cfdf45cf02c58f68f99e4da4069c6afab01` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/8ace38c9c5e0c2a9465794474203349b13d950a6/releases/Argus-Device-Check.zip) | `92affc96b51bfe71dd24a68c90341fef2b87c33d2746b36387d4cb4d2f0a4bc4` |

## LIVE-06 · 0.6.0.39 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.39/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.39/Argus-Setup-Windows-x64.zip.sha256) 来自 [f3d3749 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50816230038/artifacts/17443948018)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](66-live-decisions.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `b99afc8d2768aa308d75ee4ae7d0c165b1d33dd086f656f86a087d4551355886` |
| 压缩包内安装程序 | `da14d23a95d4268aba19a8d40bca9792da4613b149b93369dfe02e6429c1eada` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/f3d37490920bc680b16dc50a6e06eaeae0d9926e/releases/Argus-Windows-x64.zip) | `47a969e4565c7d9b7930699bf1fc3cb838fe4410bfe5ecdd1669931c047adc91` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/f3d37490920bc680b16dc50a6e06eaeae0d9926e/releases/Argus-Device-Check.zip) | `0812710318886d5af8d12f53cd8a30967bb958d92b7079021ad47ae8f942b014` |

## LIVE-05 · 0.6.0.38 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.38/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.38/Argus-Setup-Windows-x64.zip.sha256) 来自 [e4a17a1 的 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/50814946899/artifacts/17443529250)。解压后运行 Argus-Setup-Windows-x64.exe。详见[设计与实测记录](65-live-workbench.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `9c54b8b88314becb7e866ef99652e5dcf68281f74a9d6d3ae4ba0bafe5842628` |
| 压缩包内安装程序 | `8d64be786df6d7393a45e3cfd90b3eb7c7eb4d8adedbe5f18382fdc961aa08df` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/e4a17a19625bf55a12d6465185eb297b1d176b6c/releases/Argus-Windows-x64.zip) | `3214cef20d01c6d37280f3b3b700410ae42e64df76682eeefcc360554469e41b` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/e4a17a19625bf55a12d6465185eb297b1d176b6c/releases/Argus-Device-Check.zip) | `dbb4cefd4535fdd1bbe70ef31d42524c8cd5a1b0a2cd3981163669477985fd73` |

## R04 · 0.6.0.37 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.37/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.37/Argus-Setup-Windows-x64.zip.sha256) 来自 [2af408c 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50798036518/artifacts/17435064685)。解压运行 Argus-Setup-Windows-x64.exe。安装目录与应用标识沿用旧版。Argus 使用已安装的本机 CLI，不随安装器分发或替换模型程序。详见[复制安装提示词](62-install-prompt.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `625cb130a14939987cf5684393c985e25fe23949324eeba327c616d9cd49b9d4` |
| 压缩包内安装程序 | `4b99f664d5434e1a0bf6f23c575335b6901fbd1fda7a87e2bdfbe945c9f651e6` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/2af408c4975a66be6d6b130cd00a4b63d30755e4/releases/Argus-Windows-x64.zip) | `5b994f2e5d0f47354b2108aa8c84cfda5bde8760cea4ea4b534531e0fbe31718` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/2af408c4975a66be6d6b130cd00a4b63d30755e4/releases/Argus-Device-Check.zip) | `98f2c5d5254ba8c4f90342ba57e215d8c8c7fa41c7d147470a1642ce35b5b3f3` |

## R03 · 0.6.0.36 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.36/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.36/Argus-Setup-Windows-x64.zip.sha256) 来自 [64a8602 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50795510133/artifacts/17435985501)。解压运行 Argus-Setup-Windows-x64.exe。安装目录与应用标识沿用旧版。Argus 使用已安装的本机 CLI，不随安装器分发或替换模型程序。详见[只读会话与本机 MCP](61-codex-mcp-isolation.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `30c49bbd94c54fbf904ba0788f1b2f11f73cf7725006944ad944b8bf53449298` |
| 压缩包内安装程序 | `ff6b48dd5f53fa48e62e35f1e404b09080059766024da9c7dfb7e7ee841d5ee5` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/64a86028f877fa5d7c20947459286e8a9eaabecf/releases/Argus-Windows-x64.zip) | `7de6bcd2cbff4245f67242e680f5878f4fadd428d415df0db5c7412293104825` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/64a86028f877fa5d7c20947459286e8a9eaabecf/releases/Argus-Device-Check.zip) | `e0ddee2a3d1bf9728be1fe6e664d39f64971bea81617833df28ba667daa264bf` |

## R02 · 0.6.0.35 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.35/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.35/Argus-Setup-Windows-x64.zip.sha256) 来自 [762eeb2 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50787497618/artifacts/17432480551)。解压运行 Argus-Setup-Windows-x64.exe。安装目录与应用标识沿用旧版。Argus 使用已安装的本机 CLI，不随安装器分发或替换模型程序。详见[本机 Agent 能力](60-agent-capabilities.md)。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `4a6cfa401a5af850944514eae80dd737b52bf6a617894bf463f05b4fbc414b18` |
| 压缩包内安装程序 | `d099607bac7b12952d429421b46e2fb6cc3050db3ee3118acf4eafdb7278da7e` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/762eeb2b10cd0fa4474b5deb899f6d657ba0a226/releases/Argus-Windows-x64.zip) | `aca86b65d7dfff2e37ff1a5df961be2a43aa155e66dfde72c3a6ebd3d7e6df21` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/762eeb2b10cd0fa4474b5deb899f6d657ba0a226/releases/Argus-Device-Check.zip) | `800262e0ae068e8855ba2ba6760ba3228efeaf41f5c64f783bd61b7d1b143639` |

## R01 · 0.6.0.34 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.34/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.34/Argus-Setup-Windows-x64.zip.sha256) 来自 [bed77db 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50771363629/artifacts/17423389590)。解压运行 Argus-Setup-Windows-x64.exe。沿用原安装标识与默认目录，开始菜单名称为 Argus。该历史版本使用 [Codex CLI 0.179.0](59-codex-live.md)。后续版本按[本机能力](60-agent-capabilities.md)检测。升级测试使用旧版 Mock 数据。真实对话的原线程恢复单独核对。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `9c0a729596abcbeb90dbd9cddf7092c8357bcc4579d07a57140a88dbb9fafe35` |
| 压缩包内安装程序 | `d4c20800627c46d1625c3cd78f9833bd6da7e952c207d84d8ea7650e5f971396` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/bed77dbb15447659c6132bd95a286504319959a0/releases/Argus-Windows-x64.zip) | `3d013573c34fdac52a9767d3cab5d10c53faed17e8054c17c72eca6de2c996f7` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/bed77dbb15447659c6132bd95a286504319959a0/releases/Argus-Device-Check.zip) | `404aba0fb858425dd2d40c575d335cdc6cdd3643617cde2afb715d7d5b46da6e` |

## Q35 · 0.6.0.33 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.33/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.33/Argus-Setup-Windows-x64.zip.sha256) 对应 [a8ba310 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50759377226/artifacts/17419677071)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。[启动与恢复](58-startup-recovery.md)的正常迁移和备份恢复已验证，提示未做故障注入。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `bfd27ca9b14961e9b1be5cea7e1d4b6ddde34b4cf769e592b86d7dfb8d3bd3ed` |
| 压缩包内安装程序 | `6141c63dabb874f256738a170b2e1ed32e224d355850a0d2353e4b77bed7b800` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/a8ba310c901f15d1c29dd38ff5bf62d8d42b4bb4/releases/Argus-Windows-x64.zip) | `1f97c963000a3a9ea0954c0096bfdcb9921172285113e6263147d8b9109ac51a` |
| [现场 ZIP](https://github.com/tppioneer/Argus/raw/a8ba310c901f15d1c29dd38ff5bf62d8d42b4bb4/releases/Argus-Device-Check.zip) | `3037e5cddcc1a17de3574eb72517c61f90fdf91380d6f61e9ed6f23b86745a09` |

## Q33 · 0.6.0.32 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.32/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.32/Argus-Setup-Windows-x64.zip.sha256) 对应 [6f088e0 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50750182819/artifacts/17416273245)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。本次核对[带数据升级与快照恢复](56-upgrade-profile.md)。[现场验收包](57-device-release.md)跟随便携版更新，历史 Q14 包保留。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `80bfd9fdf5c00a24eccb4b092bf2ed0cdfdcd475c230eb44bf57c85eccec8cc2` |
| 压缩包内安装程序 | `0015dcefcdc7f492b6351b3bfb9d85e0688a3af7e745e67fa3412233b3ad7054` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/6f088e019f6a2c8298b6f2bf8337495be45451de/releases/Argus-Windows-x64.zip) | `ed4de4bf11dc907ce09bfecf466ce68c41d02b75611c3f5a615a85cd83da7617` |

## Q32 · 0.6.0.31 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.31/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.31/Argus-Setup-Windows-x64.zip.sha256) 对应 [536b54d 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50747693625/artifacts/17414983777)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[会话整理与跨项目移动](55-session-menu.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `85bef8671e47a42c1f490a7ba7cf4d8914f034aae9349370d61fe7dee4d2e148` |
| 压缩包内安装程序 | `ebeca8d4235df70ac6a6c2cc68aa97f83833161e409b4da079ca753cff494684` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/536b54d87cde86116b00e1e6af93a18d8ffd5ad6/releases/Argus-Windows-x64.zip) | `f36f2dba511cd6fb277b9c026060acf7fb6a227b74728aa34969cb2bde3a14bb` |

## Q31 · 0.6.0.30 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.30/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.30/Argus-Setup-Windows-x64.zip.sha256) 对应 [4c88f2f 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50744683638/artifacts/17414043163)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[多项目管理与跨项目全文检索](54-project-catalog.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `9783f430ba9d0ebbe0428d538a1a3cfc1065b178b3f58760fecaaa10feb782bf` |
| 压缩包内安装程序 | `c33e50fc52efcb7c6d8be87d48c66e46c16f94aebb256ab382c203600b850169` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/4c88f2f7b8939713a08805998c540e6fb314521c/releases/Argus-Windows-x64.zip) | `f8dec5ff6672d1f69f7137b54745249178a86fa244a904f3f9c9d645985cd5d5` |

## Q30 · 0.6.0.29 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.29/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.29/Argus-Setup-Windows-x64.zip.sha256) 对应 [f746618 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50741819451/artifacts/17413445193)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[统一设置中心与跨页保存](53-settings-center.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `7ad237207ec5d67992acf86091b2c3c5ab46f31b3c10098f63290b677aff98f9` |
| 压缩包内安装程序 | `44a85b9e37434af3534d94f2626bd35d7b2e337642ac92b41a31b259e9e759a9` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/f7466185a31607b9ae569d2923d2daacb1e63e4f/releases/Argus-Windows-x64.zip) | `d8470fd36714b5212c845f438030c6d77636be98ab64994b87de648b90b29d6c` |

## Q29 · 0.6.0.28 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.28/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.28/Argus-Setup-Windows-x64.zip.sha256) 对应 [c2985f9 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50736755565/artifacts/17410682011)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[聊天富文本与同一回复内的四种视图](52-rich-results.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `38df44fe2086c357ccb70485279ae3a1101f14b91865c1e2d0ff5b7c7889e569` |
| 压缩包内安装程序 | `19be5db911082b6543738cd722d555216c225cd247a6f30cb3723a2c964ced01` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/c2985f95cbe4c5c0a061a65a97a03ef65fa9b897/releases/Argus-Windows-x64.zip) | `c8b43e83c29a4e0827d570980fe015ee2bc272db5999cb51f1f42ce76779628b` |

## Q28 · 0.6.0.27 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.27/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.27/Argus-Setup-Windows-x64.zip.sha256) 对应 [8bb9e7a 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50732243813/artifacts/17407979356)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[聊天链接与默认打开方式](51-chat-links.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `84dde54a4d0a6db286af1ccf63f46d3d356869e8f3fe361108d76245bd9bb443` |
| 压缩包内安装程序 | `4445d7021d0044383e07ab670114b2320ed9ccbf44f8ce9428ea34cbc5dac768` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/8bb9e7a6f7b3d8adf611e0bc96a836271f456599/releases/Argus-Windows-x64.zip) | `ac5815b4a8f29bdaa1cef96ac483c8d4ead1f5b74ea660b69f2028373b50b8a5` |

## Q27 · 0.6.0.26 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.26/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.26/Argus-Setup-Windows-x64.zip.sha256) 对应 [28771bf 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50724896203/artifacts/17405991512)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[快捷提交配置、预览和当前会话回执](50-quick-submit.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `632794a4e078ea968be9a5ea41f13d8592cf6c7db4f174bbfda4111527f018b8` |
| 压缩包内安装程序 | `11f947ab47057fcf16829e166a572b6cfb9fc3457d62b4848d2289e52210be78` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/28771bf22fb18322d99a9f3c2510b18d035f1fe7/releases/Argus-Windows-x64.zip) | `cf88e3e3c953c42cb107dec1d05fae612372e70891b30aa1178c88117a8c33f5` |

## Q26 · 0.6.0.25 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.25/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.25/Argus-Setup-Windows-x64.zip.sha256) 对应 [981c447 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50721332449/artifacts/17404456457)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[在归档列表中直接查阅原对话与变更](49-archive-reader.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `6d9f6176f7404f3d4d365b430888e0d5c8686bdfc1d451c10d0cad0f03130a9e` |
| 压缩包内安装程序 | `16e5bc6b73effb336f8d7c75b2dde387361a8167ce92f624a3ae23100291f42c` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/981c447f6c2af95f07d098b1942ff9c3fad7cd67/releases/Argus-Windows-x64.zip) | `e85d415853cf33bd4d4ac7d64f8f6e8b554214668ddce88d307e35d2318d73ba` |

## Q25 · 0.6.0.24 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.24/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.24/Argus-Setup-Windows-x64.zip.sha256) 对应 [a644338 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50717732929/artifacts/17402558195)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[独立会话清理前的范围复核与恢复](48-cleanup-review.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `03015e4f9785df169402ccd5e9c014db333b8ba384ddb9ca1c1ee0fed2d55559` |
| 压缩包内安装程序 | `a58e6ba2d0b93d9a3d2292f27aadaca697899f5707828311dfbdee6a03c203a9` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/a644338576579a1580a56644d8e1a7f8d61e6529/releases/Argus-Windows-x64.zip) | `e13c9f291868f4778f168297e8bb78c59ded1352020819f7f3d9fdd8775436e2` |

## Q24 · 0.6.0.23 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.23/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.23/Argus-Setup-Windows-x64.zip.sha256) 对应 [2938628 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50714011475/artifacts/17402285093)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[套餐暂停时的草稿和跨 Agent 交接](47-plan-pause.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `2dd615b00fb06ff26c7c82cedd4d3b5b42833361497acb2821d29f4372a843cf` |
| 压缩包内安装程序 | `920be5945c44238ef6553a98d8ed11aaa5fb8a11b8fda6d05979a63c16c5341f` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/2938628f11fb5cba406cfeb6b8a637ff181a6c28/releases/Argus-Windows-x64.zip) | `a758221789f093e5df504f2784c789a53c5c06421ae7a7bae4acde6fc125cae2` |

## Q23 · 0.6.0.22 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.22/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.22/Argus-Setup-Windows-x64.zip.sha256) 对应 [274af1f 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50710390897/artifacts/17399464663)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[只读回看交接时的会话与变更](46-handoff-history.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `b9fd32aa0d950227ba77ff233e7d71bc3aa7bace0773c716af4d4e8d6b9bd912` |
| 压缩包内安装程序 | `c19bb193f0da1ff1051d462c297feb0d98a35834d449543ef6dd220e68043330` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/274af1f08d925d2034270cf92bc97f35e22ada7a/releases/Argus-Windows-x64.zip) | `b312226d4553a1f85b4517865235fd9f0c9d5a0b6065d22822e2d6bf68a2f904` |

## Q22 · 0.6.0.21 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.21/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.21/Argus-Setup-Windows-x64.zip.sha256) 对应 [8a9b222 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50707037561/artifacts/17398717141)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本支持[跨 Agent 交给新会话或已有会话继续](45-session-handoff.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `bd060d0be0b4e1f0f9093e1ba78fda8a45dc274bde406f1704e05836f73e722c` |
| 压缩包内安装程序 | `ba1eae9a9e9cee3e0d424f8e4d68210e47530cd8a1ed5ed0182165f33d9884e4` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/8a9b222015d433a141415fe2906b3b22ff694fbf/releases/Argus-Windows-x64.zip) | `c2a01e940e0551b7cd5ee948630cfeda872b3853f9930a5cd580f42d8ce7b2ac` |

## Q21 · 0.6.0.20 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.20/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.20/Argus-Setup-Windows-x64.zip.sha256) 对应 [fa1768e 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50703408133/artifacts/17396834053)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本提供[同一项目下独立会话的工作区隔离](44-session-worktree.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `6821561ef139086327cab278d0adbdac205faf1bd0ee57b71182c219465d7f88` |
| 压缩包内安装程序 | `71ebeda2f405c02ec68b41c8e7103e404d64f640dda5241143e2c75db783c7c9` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/fa1768e74cccb459bc39523c79864a3c34a1b3cc/releases/Argus-Windows-x64.zip) | `88b7343bac36701e6e303fc7398e4a41a45484091e983e1bd0492b1a859b5034` |

## Q20 · 0.6.0.19 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.19/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.19/Argus-Setup-Windows-x64.zip.sha256) 对应 [0fdb74d 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50700115249/artifacts/17395333787)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本提供[独立会话的轮询预览与名额释放](43-session-allocation.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `1cbc975a4b0d2ee25ce4ff180692618e44de185e856eaf40d8b54928885687e5` |
| 压缩包内安装程序 | `44bde74dbbb28570db7affee0860b42955acf44f154a3ec8da38bb3321a9b0a7` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/0fdb74db7312c940f2b0ed82858392b48115c07b/releases/Argus-Windows-x64.zip) | `047151f4f3f8bad49bf039f86e1d07da23f7953136e856e80a6aecee7c8ad944` |

## Q19 · 0.6.0.18 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.18/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.18/Argus-Setup-Windows-x64.zip.sha256) 对应 [4eb5fa9 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50697803451/artifacts/17394404774)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本提供[两个 Agent 的独立轮询池](42-agent-pools.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `2fb9ce357f312af2baaf6a0ba7baef370b3565c7c2d09262dd7e0cdc3c9cb6ba` |
| 压缩包内安装程序 | `7c2d005424eb9e7e9de4a9832c753a8e03bc9484830ba29c5e45b4b46c820ddc` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/31fc9086e5149ee1966e36d1425dad83fcad5b27/releases/Argus-Windows-x64.zip) | `56f051e9ad344c891797a6bc037c79f229049cf4999e5833d4b568c942aa17dc` |

## Q18 · 0.6.0.17 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.17/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.17/Argus-Setup-Windows-x64.zip.sha256) 对应 [789cd4f 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50694422364/artifacts/17393184744)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此版本新增[Bot 同批补选项目](41-bot-project.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `a5a59e3934d36b73e92fcb2a74670d418f30e7b9dfb1197fdd2077e65f0f8b91` |
| 压缩包内安装程序 | `7e536c29665414ecae93813a82c2ffb5461bcbd4185c7bfb78a87a4d70eaf177` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/789cd4f9a6ddf023b987fab74e6862ed5cccaa62/releases/Argus-Windows-x64.zip) | `b177d489e9cc2711f434f3a1d5ad91da45213352f6c629ac814cdd2295323a8e` |

## Q17 · 0.6.0.16 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.16/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.16/Argus-Setup-Windows-x64.zip.sha256) 对应 [9342077 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50691664135/artifacts/17392492138)。解压运行 Argus-Setup-Windows-x64.exe。已验证安装、升级和重开。此次更新了[外来报告的项目确认](40-external-reports.md)。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `287b05e67b04b9150f42337030c6c3ffd398111e55856890e49bb79debad776f` |
| 压缩包内安装程序 | `52d966e071027715cc8e550f9420acb07952c5fb4fffd8b382b16ff6b5036b01` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/9342077a67ab9ffec9d23dd5142af2066b71e9f1/releases/Argus-Windows-x64.zip) | `38a02a5114253419c43fca7b925a9df2b7747522702a15ff3610bfa57ea5e155` |

## Q16 · 0.6.0.15 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.15/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.15/Argus-Setup-Windows-x64.zip.sha256) 对应 [53175f2 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50689004916/artifacts/17391353917)。解压运行 Argus-Setup-Windows-x64.exe。安装、覆盖升级、重开、卸载保留数据及[批次结果与恢复](39-bot-results.md)通过。Q14 现场工具仍绑定 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `e221af62769bc464f9720f3b30381894c4e8ee0d15b56039f6f098f0548e122b` |
| 压缩包内安装程序 | `4b1aa0b2535754b42bb13785e2195fd75fdc757768f59f686fbb7d0bfe1524d6` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/53175f2215c3d3e44eb4b3896029a21a7ca5acb4/releases/Argus-Windows-x64.zip) | `c279165ef985cfbca21c3ca77746e1a9bf86d9a7fef2c0c2a8ce92d8fa1ba750` |

## Q15 · 0.6.0.14 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.14/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.14/Argus-Setup-Windows-x64.zip.sha256) 对应 [3a24a75 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50686065425/artifacts/17390476550)。解压后运行 Argus-Setup-Windows-x64.exe。安装、覆盖升级、重开和卸载保留数据均已验证。[多份报告选择与阅读](38-bot-reports.md)使用工作台快照。Q14 离线验收工具保留原来独立打包的 0.6.0.13。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `93e0db3b0396efaca37d1719f261066d5d7ccc40fbbe01658729b0c04deb44f1` |
| 压缩包内安装程序 | `14e421936c99b10fa1519a90455579eb808f8d3524d16c00d62adf79dc499972` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/3a24a754d5cc8a7deca5a458d801e1ce9a9aa868/releases/Argus-Windows-x64.zip) | `7810bb555d88b644e371ca8fdb08af156d0030708fcaf230dbf19e5d53cc6caf` |

## Q13 · 0.6.0.13 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.13/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.13/Argus-Setup-Windows-x64.zip.sha256) 对应 [30f03cb 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50680943314/artifacts/17388272637)。解压后运行 Argus-Setup-Windows-x64.exe。安装、覆盖升级、重开和卸载保留数据均已验证。[小窗口操作与实测](36-wheel-clearance.md)覆盖收起时的卡片间距和展开时的按钮位置。沿用数据库版本 3。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `4cfb9f4c54184ef30f7c713f90b259cad9e6904e3d23e12b3eaecc72ccac507d` |
| 压缩包内安装程序 | `f12260b9b97e4d92f03c48823cd1b2d7395d1eb74a2c7edb515e34b000a174d5` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/30f03cbb6c8f2960e5c5b9a0d431333a3d356852/releases/Argus-Windows-x64.zip) | `0327eb00fcc6f6d6e6e72279689423b7ebe1c953351ec6792650bc88bb0bcc22` |

## Q11 · 0.6.0.12 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.12/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.12/Argus-Setup-Windows-x64.zip.sha256) 对应 [5b28d3d 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50676311378/artifacts/17386795870)。解压运行 Argus-Setup-Windows-x64.exe。安装、覆盖升级、卸载保留数据及[补充要求后重开审批](34-proposal-revision.md)通过。沿用版本 3 数据库。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `716fc7ef46b08173b1428bbc3600eade6a146d5a5c4ed7680100c00706d8b87d` |
| 压缩包内安装程序 | `4aaf0237a9db46649e8362da9b1d0adc01a4c3292f99c21d82c3e4c6c53d0774` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/5b28d3d69f304436b7e60c137867ef006823d4ba/releases/Argus-Windows-x64.zip) | `3b57c7c0857907fc700df5384a7dc787fc871d6b1444fb96a73b3fc26bdc30ae` |

## Q10 · 0.6.0.11 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.11/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.11/Argus-Setup-Windows-x64.zip.sha256) 对应 [dcd3293 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50673943524/artifacts/17385084238)。解压后运行 Argus-Setup-Windows-x64.exe。安装、升级、卸载保留数据和[任务概览重开](33-bot-overview.md)通过。0.6.0.9 和 0.6.0.10 用户沿用现有数据库版本。任务活动只从本次升级后的新变化开始记录。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `2ef350512144ab373ff509217190f3923ed7b6f513cfa9eef01092d03bbf2638` |
| 压缩包内安装程序 | `a19f285d16608635839c04376c54dc3bb405a4772cbde33bb05b7bd80ac2aab7` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/dcd3293742f484c16cc09c06f7b6732866709c15/releases/Argus-Windows-x64.zip) | `96ad772694d99d588b9c5da6b6f3eb37cb24fc6289e3d1957c1f0f98bb5a1a52` |

## Q09 · 0.6.0.10 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.10/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.10/Argus-Setup-Windows-x64.zip.sha256) 对应 [d27c5ae 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50671351084/artifacts/17384391528)。安装、覆盖升级、卸载保留用户数据和[跨项目分发](32-bot-scope.md)通过。解压运行 Argus-Setup-Windows-x64.exe。已使用 0.6.0.9 的环境沿用数据库版本 3。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `fc67e8e440abd4aa46da94c15b953b8153f3d714ae99050bd9939325bead4fd2` |
| 压缩包内安装程序 | `08c9a852b5b8f5161c337e512204761e5cc74e69fcefca35ad04ee928cf95adb` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/d27c5aea96a46c9ab91948160e27a66326d1cc44/releases/Argus-Windows-x64.zip) | `642ca739d149c167b7505c2b10127185aa0826fadbd769ac65e60885f8bc4c2c` |

## Q08 · 0.6.0.9 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.9/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.9/Argus-Setup-Windows-x64.zip.sha256) 对应 [c06ced6 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50669508508/artifacts/17382933769)。解压运行 Argus-Setup-Windows-x64.exe。安装、覆盖升级、卸载保留数据和 [Windows 桌面演练](31-focus.md)通过。启动前请阅读上文的数据库升级说明。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `7189bfdec9e30d64fed7b052f0c26b53798ca8ca6df185b2ce3906787fb8d09a` |
| 压缩包内安装程序 | `ecbb1dca90dd4b2b70e074342f17a9889455fe73472557f581bd93b6e09ca0d8` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/c06ced67ce550b82c146029a8710d8c4a377c380/releases/Argus-Windows-x64.zip) | `a3282881deff722f1e4c08216df2aebc89dfcacfb260dda97238dfa9bbd6e7f6` |

## Q07 · 0.6.0.8 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.8/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.8/Argus-Setup-Windows-x64.zip.sha256) 对应 [07d3600 的 Windows 产物](https://github.com/tppioneer/Argus/actions/runs/50668038516/artifacts/17382438113)。安装、升级与原生操作均已通过。下载后解压，运行 Argus-Setup-Windows-x64.exe。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `2c42ed353ef8c7f1a2feca6b06fb2e1f64aaa83f910715f5f05896c5e5edf914` |
| 压缩包内安装程序 | `e4851974afed06905e510ca0de03b65964d561e11fabf4191389c6bf38d391ed` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/07d3600da7dab806e579252e825928298352dd4b/releases/Argus-Windows-x64.zip) | `ffa839d4a0b64cf2b45c9ec236471fb1653c8749e4c30082e30c60371c586cfe` |

## Q06 · 0.6.0.7 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.7/Argus-Setup-Windows-x64.zip) 与 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.7/Argus-Setup-Windows-x64.zip.sha256) 来自 [3261e3c 的安装器产物](https://github.com/tppioneer/Argus/actions/runs/50665321895/artifacts/17382306001)。安装、覆盖升级和卸载保留已通过。首次工作流在后续 WebView2 验收启动环节停止，修正验收脚本后整套复验通过，详情见[桌面验收记录](29-history-preview.md)。安装 ZIP 与产物摘要相符，解压后复核了内部安装程序的 SHA-256。启动 Argus-Setup-Windows-x64.exe 即可安装。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `ba94b19f68ce1359ee6d6f3cd4e45fb036f2cb4b81fc9cb5983471738a16cb5d` |
| 压缩包内安装程序 | `cd1cc5633ad0344ca473e882f7881f5c133a56dd6ad296ef731d9de765a8c5db` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/3261e3c5fe2d513764a5a8cd1653852ace641027/releases/Argus-Windows-x64.zip) | `f29829955f45083e8a79a12909f6c95e4b49db42a87e92727924244b7a98128f` |

## Q04 · 0.6.0.6 交付文件

[安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.6/Argus-Setup-Windows-x64.zip) 和 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.6/Argus-Setup-Windows-x64.zip.sha256) 对应 [44338fc 的 Windows 工作流](https://github.com/tppioneer/Argus/actions/runs/50663934902)。下载后解压，运行 Argus-Setup-Windows-x64.exe。安装器 ZIP 与 GitHub 产物摘要一致，内部 exe 已按附带摘要复核。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `0d8f35726c65b95fe5abe15a9c2a2a0d993e060e755e9337af1d134e81d5a5b6` |
| 压缩包内安装程序 | `ecbe0b2c4d27412a3be7cc186e8f0ff822ac88998b136893c5ecc5a3373f7c96` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/44338fc56c5a8f49661dd22a64d78b125c893684/releases/Argus-Windows-x64.zip) | `f4cd89d8e49ac06d49a586c7d7331edcb76b6dc5531816949f22e643b1c7e4fb` |

## M02 · 0.6.0.2 历史交付

[安装包 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.2/Argus-Setup-Windows-x64.zip) 与 [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.2/Argus-Setup-Windows-x64.zip.sha256) 来自 [63f8fef 的 Windows 工作流](https://github.com/tppioneer/Argus/actions/runs/50660104033) 产物 Argus-Windows-Setup。解压后双击 Argus-Setup-Windows-x64.exe。启动安装向导的引导程序是标准 Inno Setup 32 位程序，安装的 Argus.exe 是 Windows x64 GUI 程序。可用 PowerShell 的 Get-FileHash 校验。

| 文件 | SHA-256 |
| --- | --- |
| 安装 ZIP | `7c5a0c6fe7527f7941267bf0ef72087d89df722c4ef6960306363d9dbbd1b567` |
| 压缩包内安装程序 | `74bdf093318331f4ac7c19118d1ea39ced4e9f7a113ad232a4965625939119e5` |
| [便携 ZIP](https://github.com/tppioneer/Argus/raw/63f8fef2bec7793c96c19eb6f86d549440cab021/releases/Argus-Windows-x64.zip) | `48d69706320f10491dd28158bb8dc78ef46489fc8fdcf57ca4bcda01d20f3961` |

安装验证使用 78dc23a 中的 M01 便携版原程序和当前安装模板。用临时用户目录正常安装旧程序、启动和退出，升级到 M02 后再启动和退出，最后卸载。对比了两版程序及声明文件的哈希，并在覆盖升级和卸载前后分别比对同一临时数据库的哈希。SQLite 版本 1 到 2 的迁移与备份还原使用独立的 Go 主流程验证。
