# 配置说明文档

## 配置文件位置

配置文件按以下优先级加载：

1. `config/local.json` - 本地配置（优先级最高）
2. `config/default.json` - 默认配置
3. 内置默认配置 - 当配置文件不存在时使用

## 配置文件格式

配置文件为 JSON 格式，包含以下配置项：

### 检测配置 (detection)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| timeWindowDays | number | 30 | 检测时间窗口（天数） |
| atcMatchLevel | number | 4 | ATC匹配级别（1-5） |
| includeLowRisk | boolean | true | 是否包含低风险项 |
| highRiskThreshold | number | 3 | 高风险阈值（重复次数） |
| mediumRiskThreshold | number | 2 | 中风险阈值（重复次数） |

### 输出配置 (output)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| defaultFormat | string | "pdf" | 默认输出格式（pdf/txt/json） |
| outputDir | string | "output" | 输出目录 |
| fileNamePattern | string | "reminder-{patientId}-{date}" | 文件名模式 |
| dateFormat | string | "YYYY-MM-DD" | 日期格式 |

### 提醒卡配置 (reminderCard)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| detectionSource | string | "门特慢病重复用药检测系统" | 检测机构名称 |
| disclaimer | string | "本提醒卡仅供参考..." | 免责声明文本 |
| showHospitalLogo | boolean | false | 是否显示医院Logo |
| showQrCode | boolean | false | 是否显示二维码 |

### API配置 (api)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| port | number | 3999 | API服务端口 |
| host | string | "0.0.0.0" | API服务主机 |
| cors.enabled | boolean | true | 是否启用CORS |
| cors.origins | string[] | ["*"] | 允许的来源 |
| cors.methods | string[] | ["GET", "POST", ...] | 允许的方法 |
| cors.allowedHeaders | string[] | ["Content-Type", ...] | 允许的头部 |
| bodyParser.jsonLimit | string | "10mb" | JSON请求体大小限制 |
| bodyParser.urlEncodedLimit | string | "10mb" | URL编码请求体大小限制 |
| logging.enabled | boolean | true | 是否启用API日志 |
| logging.format | string | "combined" | 日志格式 |

### 推送配置 (push)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| enabled | boolean | false | 是否启用推送 |
| provider | string | "wechat" | 推送提供商 |
| appId | string | "" | 应用ID |
| appSecret | string | "" | 应用密钥 |
| templateId | string | "" | 消息模板ID |
| pushUrl | string | "" | 推送URL |
| logDir | string | "logs/push" | 推送日志目录 |
| simulateDelay | boolean | true | 是否模拟延迟 |
| simulateSuccessRate | number | 0.9 | 模拟成功率 |

### 日志配置 (logging)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| level | string | "info" | 日志级别（debug/info/warn/error） |
| console | boolean | true | 是否输出到控制台 |
| file | boolean | false | 是否输出到文件 |
| filePath | string | "logs/app.log" | 日志文件路径 |
| maxFileSize | number | 10485760 | 最大文件大小（字节） |
| maxFiles | number | 5 | 最大文件数量 |

### 数据配置 (data)

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| prescriptionsPath | string | "data/sample-prescriptions.json" | 处方数据路径 |
| atcCodesPath | string | "data/drug-atc-codes.json" | ATC分类数据路径 |
| cacheEnabled | boolean | true | 是否启用缓存 |

## 环境变量覆盖

配置项可通过环境变量覆盖，环境变量名称与配置项对应：

### 检测配置

| 环境变量 | 对应配置项 |
|----------|------------|
| TIME_WINDOW_DAYS | detection.timeWindowDays |
| ATC_MATCH_LEVEL | detection.atcMatchLevel |
| INCLUDE_LOW_RISK | detection.includeLowRisk |
| HIGH_RISK_THRESHOLD | detection.highRiskThreshold |
| MEDIUM_RISK_THRESHOLD | detection.mediumRiskThreshold |

### 输出配置

| 环境变量 | 对应配置项 |
|----------|------------|
| OUTPUT_FORMAT | output.defaultFormat |
| OUTPUT_DIR | output.outputDir |

### API配置

| 环境变量 | 对应配置项 |
|----------|------------|
| API_PORT | api.port |
| API_HOST | api.host |

### 推送配置

| 环境变量 | 对应配置项 |
|----------|------------|
| PUSH_ENABLED | push.enabled |
| PUSH_APP_ID | push.appId |
| PUSH_APP_SECRET | push.appSecret |
| PUSH_TEMPLATE_ID | push.templateId |

### 日志配置

| 环境变量 | 对应配置项 |
|----------|------------|
| LOG_LEVEL | logging.level |
| LOG_FILE | logging.file |
| LOG_FILE_PATH | logging.filePath |

### 数据配置

| 环境变量 | 对应配置项 |
|----------|------------|
| PRESCRIPTIONS_PATH | data.prescriptionsPath |
| ATC_CODES_PATH | data.atcCodesPath |

## 使用示例

### 创建本地配置文件

```json
{
  "detection": {
    "timeWindowDays": 60,
    "highRiskThreshold": 4
  },
  "api": {
    "port": 8080
  },
  "push": {
    "enabled": true,
    "appId": "your-app-id",
    "appSecret": "your-app-secret"
  }
}
```

### 通过环境变量配置

```bash
# 设置检测时间窗口为60天
export TIME_WINDOW_DAYS=60

# 设置API端口
export API_PORT=8080

# 启用推送
export PUSH_ENABLED=true
export PUSH_APP_ID=your-app-id
export PUSH_APP_SECRET=your-app-secret
```

### 在代码中使用配置

```typescript
import { getConfig } from './config';

// 获取完整配置
const config = getConfig().getConfig();

// 获取检测配置
const detectionConfig = getConfig().getDetectionConfig();

// 获取API配置
const apiConfig = getConfig().getApiConfig();
```

## 配置优先级

配置加载优先级（从高到低）：

1. 环境变量
2. `config/local.json`
3. `config/default.json`
4. 内置默认配置

## 注意事项

1. **敏感信息**：appId、appSecret 等敏感信息建议通过环境变量配置，不要写入配置文件
2. **本地配置**：`config/local.json` 用于本地开发，不应提交到版本控制
3. **路径配置**：数据路径和输出路径相对于项目根目录
4. **配置验证**：配置加载时会自动验证数值范围和格式