# 门特慢病跨院重复用药提醒卡生成器

## 项目简介

当门特/慢病患者跨院开药时，自动检测重复用药风险，生成「用药重叠提醒卡」，打印给患者或推送至互联网医院小程序。解决患者不知情重复用药的安全隐患，辅助医保办进行患者沟通。

**核心价值**：
- 减少患者因跨院就诊导致的重复用药风险
- 辅助医保办、药房进行患者用药安全沟通
- 提供可打印的提醒卡，便于患者携带和查阅
- 支持 API 集成，可与互联网医院、HIS 系统对接

## 功能特性

### 重复用药检测
- **ATC 分类检测**：基于 WHO ATC 药品分类编码，检测同一患者在不同医院开具的同类药品
- **多级 ATC 匹配**：支持 ATC 1-5 级分类匹配，默认使用 ATC 4 级（药理作用相同）
- **时间窗口分析**：支持自定义时间窗口（默认 30 天），检测窗口内的重复用药风险

### 风险评估
- **三级风险等级**：高风险（同类药品重复/禁忌联用）、中风险（同 ATC 4 级药品重复）、低风险（同 ATC 3 级药品重复）
- **智能建议生成**：根据风险等级自动生成患者可读的建议文本
- **跨院标识**：自动识别跨院开药情况，在提醒卡中突出显示

### 多格式输出
- **PDF 提醒卡**：格式化的可打印提醒卡，包含患者信息、重复用药详情、建议和免责声明
- **TXT 文本格式**：适合终端查看和复制粘贴
- **JSON 格式**：便于系统集成和二次开发

### CLI 命令行工具
- `detect`：检测重复用药，支持批量处理
- `generate`：为指定患者生成提醒卡
- `batch`：批量生成所有患者的提醒卡
- `search`：搜索药品 ATC 分类信息
- `stats`：统计处方数据概况

### Web API 服务
- RESTful API 接口，支持系统集成
- 健康检查接口，支持 Kubernetes/Docker 健康探针
- 支持跨域请求（CORS）
- 请求日志记录

## 技术栈

- **运行时**：Node.js 18+
- **语言**：TypeScript 6.0
- **PDF 生成**：pdfkit
- **Web 框架**：Express 5.x
- **CLI 框架**：commander
- **测试框架**：Jest

## 安装

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0
- Docker（可选，用于容器化部署）

### 安装步骤

```bash
# 进入项目目录
cd chronic-disease-medication-reminder

# 安装依赖
npm install

# 构建项目
npm run build
```

### Docker 部署（推荐）

```bash
# 使用 Docker Compose 快速部署
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

详细 Docker 部署说明请参阅 [docs/docker.md](docs/docker.md)。

### 验证安装

```bash
# 查看 CLI 帮助
node dist/cli/index.js --help

# 运行测试
npm test
```

## 使用方法

### CLI 工具

#### 检测重复用药

```bash
# 基本用法：检测并输出文本格式结果
node dist/cli/index.js detect -i data/sample-prescriptions.json -o ./output

# 指定输出格式为 PDF
node dist/cli/index.js detect -i data/sample-prescriptions.json -o ./output -f pdf

# 指定时间窗口为 60 天
node dist/cli/index.js detect -i data/sample-prescriptions.json -t 60

# 指定 ATC 匹配层级为 3 级（更宽松的匹配）
node dist/cli/index.js detect -i data/sample-prescriptions.json -a 3

# 显示详细输出
node dist/cli/index.js detect -i data/sample-prescriptions.json --verbose
```

#### 生成提醒卡

```bash
# 为指定患者生成 PDF 提醒卡
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 -o ./output/reminder-P001.pdf

# 生成 TXT 格式提醒卡
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 -f txt

# 使用自定义模板
node dist/cli/index.js generate -i data/sample-prescriptions.json -p P001 --template templates/custom-template.txt
```

#### 批量生成提醒卡

```bash
# 批量生成所有患者的 TXT 提醒卡
node dist/cli/index.js batch -i data/sample-prescriptions.json -o ./output -f txt

# 批量生成 PDF 提醒卡
node dist/cli/index.js batch -i data/sample-prescriptions.json -o ./output -f pdf
```

#### 搜索药品 ATC 分类

```bash
# 按药品名称搜索
node dist/cli/index.js search -k 氨氯地平

# 按关键词搜索，限制返回数量
node dist/cli/index.js search -k 钙通道 -l 20
```

#### 统计处方数据

```bash
# 显示处方数据统计
node dist/cli/index.js stats -i data/sample-prescriptions.json
```

### Web API

#### 启动 API 服务

```bash
# 启动服务（默认端口 3000）
npm run api

# 开发模式启动（支持热重载）
npm run api:dev
```

#### API 接口示例

```bash
# 健康检查
curl http://localhost:3000/health

# 检测重复用药
curl -X POST http://localhost:3000/api/detect \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# 批量检测（含统计信息）
curl -X POST http://localhost:3000/api/detect/batch \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# 生成提醒卡
curl -X POST http://localhost:3000/api/reminder/generate \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# 搜索药品
curl "http://localhost:3000/api/drugs/search?name=氨氯地平"

# 获取药品列表
curl "http://localhost:3000/api/drugs?page=1&limit=20"
```

详细 API 文档请参阅 [docs/api.md](docs/api.md)。

## 项目结构

```
chronic-disease-medication-reminder/
├── src/
│   ├── types/          # 类型定义
│   │   └── index.ts    # 核心数据类型
│   ├── loaders/        # 数据加载器
│   │   ├── atcLoader.ts          # ATC 分类数据加载
│   │   └── prescriptionLoader.ts # 处方数据加载
│   ├── detector/       # 检测引擎
│   │   ├── duplicateDetector.ts  # 重复用药检测
│   │   ├── riskAssessor.ts       # 风险评估
│   │   └── suggestionGenerator.ts # 建议生成
│   ├── generator/      # 提醒卡生成器
│   │   ├── reminderCardGenerator.ts # 提醒卡内容生成
│   │   └── templateEngine.ts        # 模板引擎
│   ├── export/         # 输出模块
│   │   ├── pdfExporter.ts   # PDF 导出
│   │   └── printExporter.ts # 文本导出
│   ├── push/           # 推送服务
│   │   └── pushService.ts    # 小程序推送（Mock）
│   ├── cli/            # CLI 工具
│   │   ├── index.ts    # CLI 入口
│   │   └── formatter.ts # 输出格式化
│   ├── api/            # Web API
│   │   ├── server.ts   # 服务器配置
│   │   └── routes/     # 路由模块
│   └── utils/          # 工具函数
├── data/               # 示例数据
│   ├── sample-prescriptions.json # 示例处方数据
│   └── drug-atc-codes.json       # 药品 ATC 分类
├── templates/          # 模板文件
│   └── reminder-card-template.txt
├── tests/              # 测试文件
│   ├── detector/       # 检测引擎测试
│   ├── generator/      # 生成器测试
│   ├── loaders/        # 加载器测试
│   └── integration/    # 集成测试
└── docs/               # 文档
    └── api.md          # API 文档
```

## 配置

### 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `TIME_WINDOW_DAYS` | 检测时间窗口（天数） | 30 |
| `ATC_MATCH_LEVEL` | ATC 匹配层级（1-5） | 4 |
| `RISK_THRESHOLD_HIGH` | 高风险阈值 | 3 |
| `RISK_THRESHOLD_MEDIUM` | 中风险阈值 | 2 |
| `OUTPUT_FORMAT` | 默认输出格式 | txt |
| `API_PORT` | API 服务端口 | 3000 |
| `API_HOST` | API 服务主机 | 0.0.0.0 |

### 配置文件

支持通过 `config/default.json` 配置文件进行配置（详见 Task 30）。

## 数据格式

### 处方数据格式（JSON）

```json
[
  {
    "patientId": "P001",
    "patientName": "张三",
    "drugName": "氨氯地平片",
    "atcCode": "C08CA01",
    "hospitalName": "市人民医院",
    "prescriptionDate": "2024-01-15",
    "quantity": 30,
    "dosage": "5mg qd",
    "department": "心内科",
    "doctorName": "李医生"
  }
]
```

### 处方数据格式（CSV）

```csv
患者ID,患者姓名,药品名称,ATC编码,医院名称,开药日期,数量
P001,张三,氨氯地平片,C08CA01,市人民医院,2024-01-15,30
```

## 适用场景

- **医保办**：患者用药咨询、跨院用药提醒
- **互联网医院**：用药提醒推送、患者教育
- **医院药房**：发药审核、用药安全提示
- **慢病管理**：随访用药核查、用药指导
- **区域卫生平台**：跨院用药数据整合分析

## 常见问题

### Q: 如何添加新的药品 ATC 分类？

A: 编辑 `data/drug-atc-codes.json` 文件，按照现有格式添加新的药品记录。ATC 编码可参考 [WHO ATC 分类系统](https://www.whocc.no/atc_ddd_index/)。

### Q: 如何自定义提醒卡模板？

A: 编辑 `templates/reminder-card-template.txt` 文件，使用 `{{变量名}}` 语法插入动态内容。支持的变量包括：`patientName`、`reminderDate`、`duplicateItems`、`suggestion`、`disclaimer` 等。

### Q: 如何调整风险等级判定标准？

A: 通过 API 请求的 `config` 参数或 CLI 的 `--time-window`、`--atc-level` 参数调整。高风险阈值可通过 `highRiskThreshold` 配置。

### Q: PDF 输出中文显示为方框怎么办？

A: 需要配置中文字体。在 PDF 导出配置中指定 `fontPath` 参数，指向支持中文的字体文件（如思源黑体）。

### Q: 如何集成到现有系统？

A: 提供两种集成方式：
1. **CLI 集成**：通过命令行调用，解析输出结果
2. **API 集成**：启动 API 服务，通过 HTTP 请求调用

### Q: 检测结果准确吗？

A: 本工具基于 ATC 分类进行检测，存在一定局限性：
- 同一 ATC 编码的药品可能存在剂型、规格差异
- 部分药品可能存在合理的联合用药情况
- 检测结果仅供参考，需结合临床实际判断

## 注意事项

1. **仅供参考**：本工具检测结果仅供参考，不替代医生专业判断
2. **数据安全**：处方数据包含敏感信息，请注意数据保护和隐私合规
3. **测试验证**：建议在正式使用前进行充分测试
4. **免责声明**：提醒卡中包含免责声明，使用前请确认符合机构要求

## 开发

### 运行测试

```bash
# 运行所有测试
npm test

# 运行特定测试文件
npm test -- --testPathPatterns="duplicateDetector"

# 生成测试覆盖率报告
npm run test:coverage
```

### 代码检查

```bash
# 运行 lint 检查
npm run lint
```

## License

MIT License

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
