## ADDED Requirements

### Requirement: 命令发现与进程启动
Argus SHALL 按命令来源和实际能力选择，探测与运行共用参数化启动器，保留原安装绑定。

#### Scenario: 选择本机安装
- **WHEN** 首次选择发现的 Agent
- **THEN** 验证所选入口并启动对应程序。

### Requirement: 公共模型发现
Argus SHALL 读取适配器报告并标明默认与受限能力，不依赖手填。

#### Scenario: 自动列出模型
- **WHEN** 打开已接入产品详情
- **THEN** 显示检测到的型号与当前启用状态。

### Requirement: 接入与目录还原
Argus SHALL 按原型三段导航和单产品详情展示，诊断仅在详情展开。

#### Scenario: 分组管理
- **WHEN** 搜索并添加模型后完成设置
- **THEN** 目录与产品详情同步，按产品合并通道。

### Requirement: 产品轮询与派发
Argus SHALL 按产品隔离参与项和游标，复用新会话与 Bot 的调度逻辑。

#### Scenario: 跨入口分配
- **WHEN** 自动分配下一次新任务
- **THEN** 先选占用最少的模型，同数轮转且保留旧会话绑定。
