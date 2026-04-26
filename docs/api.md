# API 文档

门特慢病跨院重复用药提醒卡生成器 API 文档

## 目录

- [概述](#概述)
- [基础信息](#基础信息)
- [认证](#认证)
- [通用响应格式](#通用响应格式)
- [错误码](#错误码)
- [接口列表](#接口列表)
  - [健康检查](#健康检查)
  - [检测接口](#检测接口)
  - [提醒卡接口](#提醒卡接口)
  - [药品查询接口](#药品查询接口)

---

## 概述

本 API 提供门特慢病跨院重复用药检测和提醒卡生成功能。主要功能包括：

- 基于ATC分类的重复用药检测
- 用药重叠提醒卡生成（支持JSON、文本、PDF格式）
- 药品ATC分类查询

## 基础信息

- **基础URL**: `http://localhost:3000`
- **API版本**: v1.0.0
- **内容类型**: `application/json`
- **字符编码**: UTF-8

## 认证

API 支持两种认证方式：**API Key 认证** 和 **IP 白名单**。默认情况下认证未启用。

### 启用认证

通过配置文件或环境变量启用认证：

```json
// config/default.json
{
  "api": {
    "auth": {
      "enabled": true,
      "apiKeys": ["sk_your_api_key_here"],
      "ipWhitelist": ["127.0.0.1", "192.168.1.0/24"],
      "skipHealthCheck": true,
      "skipOptions": true,
      "apiKeyHeader": "X-API-Key"
    }
  }
}
```

### API Key 认证

在请求头中添加 `X-API-Key`：

```bash
curl -X POST http://localhost:3000/api/detect \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk_your_api_key_here" \
  -d '{"prescriptions": [...]}'
```

### IP 白名单

配置 IP 白名单后，来自白名单 IP 的请求无需 API Key：

```json
{
  "ipWhitelist": ["127.0.0.1", "192.168.1.0/24", "10.0.0.*"]
}
```

支持的格式：
- 精确 IP：`192.168.1.100`
- CIDR 表示法：`192.168.1.0/24`（支持 /24 和 /16）
- 通配符：`10.0.0.*`

### 生成 API Key

使用内置函数生成安全的 API Key：

```typescript
import { generateApiKey } from './src/api';

const apiKey = generateApiKey('sk'); // sk_a1b2c3d4e5f6...
```

### 认证失败响应

未授权访问时返回：

```json
{
  "success": false,
  "error": "UNAUTHORIZED",
  "message": "未授权访问",
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

HTTP 状态码：`401 Unauthorized`

### 认证统计

可通过认证模块获取认证统计信息：

```typescript
import { getAuthStats } from './src/api';

const stats = getAuthStats();
console.log(stats);
// {
//   totalRequests: 100,
//   authenticatedRequests: 95,
//   failedRequests: 5,
//   apiKeyUsage: Map { 'sk_xxx' => 50, 'sk_yyy' => 45 },
//   ipUsage: Map { '127.0.0.1' => 30, '192.168.1.100' => 70 },
//   lastReset: Date
// }
```

## 通用响应格式

所有接口返回统一的JSON格式：

```json
{
  "success": true,
  "data": { ... },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

错误响应：

```json
{
  "success": false,
  "error": "错误描述",
  "errorCode": "ERROR_CODE",
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

## 错误码

| 错误码 | 说明 | HTTP状态码 |
|--------|------|------------|
| `UNAUTHORIZED` | 未授权访问（API Key 无效或 IP 不在白名单） | 401 |
| `VALIDATION_ERROR` | 请求参数验证失败 | 400 |
| `MISSING_KEYWORD` | 缺少搜索关键词 | 400 |
| `INVALID_ATC_CODE` | ATC编码格式无效 | 400 |
| `DRUG_NOT_FOUND` | 药品未找到 | 404 |
| `CARD_NOT_FOUND` | 提醒卡不存在或已过期 | 404 |
| `INTERNAL_ERROR` | 服务器内部错误 | 500 |

---

## 接口列表

### 健康检查

#### GET /health

检查服务健康状态。

**请求示例**:

```bash
curl http://localhost:3000/health
```

**响应示例**:

```json
{
  "status": "ok",
  "timestamp": "2024-01-20T10:30:00.000Z",
  "uptime": 3600.5,
  "version": "1.0.0"
}
```

#### GET /api

获取API基本信息和端点列表。

**请求示例**:

```bash
curl http://localhost:3000/api
```

**响应示例**:

```json
{
  "name": "门特慢病跨院重复用药提醒卡生成器 API",
  "version": "1.0.0",
  "description": "当门特/慢病患者跨院开药时，自动检测重复用药风险，生成用药重叠提醒卡",
  "endpoints": {
    "detect": "POST /api/detect - 检测重复用药",
    "detectBatch": "POST /api/detect/batch - 批量检测（含统计信息）",
    "detectStats": "GET /api/detect/stats - 获取检测能力说明",
    "reminder": "POST /api/reminder/generate - 生成提醒卡",
    "reminderPdf": "GET /api/reminder/pdf/:id - 获取提醒卡PDF",
    "drugs": "GET /api/drugs - 获取药品列表",
    "drugByAtc": "GET /api/drugs/:atcCode - 按ATC编码查询药品",
    "drugSearch": "GET /api/drugs/search - 按名称搜索药品"
  }
}
```

---

### 检测接口

#### POST /api/detect

检测重复用药。

**请求体**:

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| prescriptions | array | 是 | 处方数据数组 |
| config | object | 否 | 检测配置 |

**处方数据字段**:

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| patientId | string | 是 | 患者ID |
| patientName | string | 是 | 患者姓名 |
| drugName | string | 是 | 药品名称 |
| atcCode | string | 否 | ATC编码 |
| hospitalName | string | 是 | 医院名称 |
| prescriptionDate | string | 是 | 开药日期（YYYY-MM-DD） |
| quantity | number | 否 | 数量 |
| dosage | string | 否 | 用法用量 |
| department | string | 否 | 科室 |
| doctorName | string | 否 | 医生姓名 |

**检测配置字段**:

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| timeWindowDays | number | 30 | 时间窗口（天数） |
| atcMatchLevel | number | 4 | ATC匹配级别（1-5） |
| includeLowRisk | boolean | true | 是否包含低风险项 |
| highRiskThreshold | number | 3 | 高风险阈值 |
| mediumRiskThreshold | number | 2 | 中风险阈值 |

**请求示例**:

```bash
curl -X POST http://localhost:3000/api/detect \
  -H "Content-Type: application/json" \
  -d '{
    "prescriptions": [
      {
        "patientId": "P001",
        "patientName": "张三",
        "drugName": "氨氯地平片",
        "atcCode": "C08CA01",
        "hospitalName": "市人民医院",
        "prescriptionDate": "2024-01-15",
        "quantity": 30
      },
      {
        "patientId": "P001",
        "patientName": "张三",
        "drugName": "硝苯地平缓释片",
        "atcCode": "C08CA05",
        "hospitalName": "区中心医院",
        "prescriptionDate": "2024-01-20",
        "quantity": 28
      }
    ],
    "config": {
      "timeWindowDays": 30,
      "atcMatchLevel": 4
    }
  }'
```

**响应示例**:

```json
{
  "success": true,
  "data": [
    {
      "patientId": "P001",
      "patientName": "张三",
      "detectionTime": "2024-01-20T10:30:00.000Z",
      "timeWindowDays": 30,
      "duplicateItems": [
        {
          "drugName1": "氨氯地平片",
          "drugName2": "硝苯地平缓释片",
          "atcCode1": "C08CA01",
          "atcCode2": "C08CA05",
          "atcLevel4": "二氢吡啶衍生物",
          "hospital1": "市人民医院",
          "hospital2": "区中心医院",
          "date1": "2024-01-15",
          "date2": "2024-01-20",
          "riskLevel": "medium",
          "riskDescription": "同ATC 4级药品重复，跨院开药"
        }
      ],
      "overallRiskLevel": "medium",
      "suggestion": "建议下次就诊时告知医生您正在服用的所有药品..."
    }
  ],
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

**响应头**:

| 头字段 | 说明 |
|--------|------|
| X-Processing-Time-Ms | 处理时间（毫秒） |
| X-Total-Prescriptions | 处方总数 |
| X-Results-Count | 检测结果数量 |

---

#### POST /api/detect/batch

批量检测，返回详细统计信息。

**请求示例**:

```bash
curl -X POST http://localhost:3000/api/detect/batch \
  -H "Content-Type: application/json" \
  -d '{
    "prescriptions": [...]
  }'
```

**响应示例**:

```json
{
  "success": true,
  "data": [...],
  "timestamp": "2024-01-20T10:30:00.000Z",
  "statistics": {
    "totalPatients": 10,
    "totalHospitals": 5,
    "totalPrescriptions": 32,
    "resultsCount": 9,
    "riskDistribution": {
      "high": 2,
      "medium": 5,
      "low": 2
    }
  }
}
```

---

#### GET /api/detect/stats

获取检测能力说明。

**请求示例**:

```bash
curl http://localhost:3000/api/detect/stats
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "capabilities": {
      "maxPrescriptions": 10000,
      "supportedFormats": ["json", "csv"],
      "defaultTimeWindow": 30,
      "supportedAtcLevels": [1, 2, 3, 4, 5]
    },
    "defaultConfig": {
      "timeWindowDays": 30,
      "atcMatchLevel": 4,
      "includeLowRisk": true,
      "highRiskThreshold": 3,
      "mediumRiskThreshold": 2
    }
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

### 提醒卡接口

#### POST /api/reminder/generate

生成提醒卡。

**请求体**:

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| prescriptions | array | 是 | 处方数据数组（格式同检测接口） |
| config | object | 否 | 检测配置 |
| cardConfig | object | 否 | 提醒卡配置 |

**提醒卡配置字段**:

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| detectionSource | string | "重复用药检测系统" | 检测机构名称 |
| customDisclaimer | string | 默认免责声明 | 自定义免责声明 |
| includeDetailedSuggestion | boolean | true | 是否包含详细建议 |

**请求示例**:

```bash
curl -X POST http://localhost:3000/api/reminder/generate \
  -H "Content-Type: application/json" \
  -d '{
    "prescriptions": [
      {
        "patientId": "P001",
        "patientName": "张三",
        "drugName": "氨氯地平片",
        "atcCode": "C08CA01",
        "hospitalName": "市人民医院",
        "prescriptionDate": "2024-01-15",
        "quantity": 30
      },
      {
        "patientId": "P001",
        "patientName": "张三",
        "drugName": "硝苯地平缓释片",
        "atcCode": "C08CA05",
        "hospitalName": "区中心医院",
        "prescriptionDate": "2024-01-20",
        "quantity": 28
      }
    ],
    "config": {
      "timeWindowDays": 30
    },
    "cardConfig": {
      "detectionSource": "XX医院医保办"
    }
  }'
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "cardId": "reminder-abc123-xyz789",
    "cards": [
      {
        "patientName": "张三",
        "patientId": "P001",
        "reminderDate": "2024-01-20",
        "timeWindowDays": 30,
        "duplicateItems": [
          {
            "drugName": "氨氯地平片 / 硝苯地平缓释片",
            "atcCode": "C08CA01 / C08CA05",
            "atcLevel4": "二氢吡啶衍生物",
            "hospitals": "市人民医院、区中心医院",
            "dates": "2024-01-15、2024-01-20",
            "riskLevel": "medium",
            "riskDescription": "同ATC 4级药品重复，跨院开药"
          }
        ],
        "overallRiskLevel": "medium",
        "suggestion": "建议下次就诊时告知医生您正在服用的所有药品...",
        "disclaimer": "本提醒卡仅供参考，不构成医疗建议..."
      }
    ],
    "summaries": [
      "张三：检测到 1 项重复用药，风险等级：中风险，涉及 2 家医院"
    ],
    "statistics": {
      "totalPatients": 1,
      "totalCards": 1,
      "riskDistribution": {
        "high": 0,
        "medium": 1,
        "low": 0
      }
    }
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### POST /api/reminder/generate-text

生成文本格式的提醒卡。

**请求示例**:

```bash
curl -X POST http://localhost:3000/api/reminder/generate-text \
  -H "Content-Type: application/json" \
  -d '{
    "prescriptions": [...]
  }'
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "text": "╔════════════════════════════════════════════════════════════╗\n║              用药重叠提醒卡                                  ║\n╠════════════════════════════════════════════════════════════╣\n║ 患者姓名：张三                                              ║\n║ 检测日期：2024-01-20                                        ║\n║ 检测时间窗口：30 天                                         ║\n╠════════════════════════════════════════════════════════════╣\n║ 【重复用药详情】                                            ║\n║ ...                                                         ║\n╚════════════════════════════════════════════════════════════╝",
    "cardsCount": 1
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### GET /api/reminder/pdf/:id

获取提醒卡PDF文件。

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| id | string | 提醒卡ID（由generate接口返回） |

**查询参数**:

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| download | boolean | false | 是否下载（true下载，false在线预览） |

**请求示例**:

```bash
# 在线预览
curl http://localhost:3000/api/reminder/pdf/reminder-abc123-xyz789 \
  -H "Accept: application/pdf" \
  -o reminder-card.pdf

# 下载文件
curl "http://localhost:3000/api/reminder/pdf/reminder-abc123-xyz789?download=true" \
  -o reminder-card.pdf
```

**响应**:

- Content-Type: `application/pdf`
- Content-Disposition: `inline` 或 `attachment`

**注意**: 提醒卡缓存有效期为1小时，过期后需重新生成。

---

#### GET /api/reminder/:id

获取提醒卡详情（JSON格式）。

**请求示例**:

```bash
curl http://localhost:3000/api/reminder/reminder-abc123-xyz789
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "card": {
      "patientName": "张三",
      "patientId": "P001",
      "reminderDate": "2024-01-20",
      "timeWindowDays": 30,
      "duplicateItems": [...],
      "overallRiskLevel": "medium",
      "suggestion": "...",
      "disclaimer": "..."
    },
    "createdAt": "2024-01-20T10:30:00.000Z",
    "expiresAt": "2024-01-20T11:30:00.000Z"
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### GET /api/reminder/stats

获取提醒卡服务统计信息。

**请求示例**:

```bash
curl http://localhost:3000/api/reminder/stats
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "cachedCards": 5,
    "capabilities": {
      "maxPrescriptions": 10000,
      "supportedFormats": ["json", "text", "pdf"],
      "defaultTimeWindow": 30,
      "pdfSupport": true
    }
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

### 药品查询接口

#### GET /api/drugs

获取药品列表（支持分页和过滤）。

**查询参数**:

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| page | number | 1 | 页码 |
| limit | number | 20 | 每页数量（最大100） |
| atcPrefix | string | - | ATC分类前缀过滤 |
| category | string | - | 药理分类过滤 |

**请求示例**:

```bash
# 获取第一页
curl "http://localhost:3000/api/drugs?page=1&limit=20"

# 按ATC前缀过滤（心血管系统）
curl "http://localhost:3000/api/drugs?atcPrefix=C"

# 按药理分类过滤
curl "http://localhost:3000/api/drugs?category=钙通道阻滞剂"
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "drugs": [
      {
        "atcCode": "C08CA01",
        "drugName": "氨氯地平",
        "atcLevel1": "心血管系统",
        "atcLevel2": "钙通道阻滞剂",
        "atcLevel3": "选择性钙通道阻滞剂",
        "atcLevel4": "二氢吡啶衍生物",
        "atcLevel5": "氨氯地平",
        "pharmacologicalCategory": "钙通道阻滞剂"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 64,
      "totalPages": 4
    }
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### GET /api/drugs/:atcCode

按ATC编码获取药品详情。

**路径参数**:

| 参数 | 类型 | 说明 |
|------|------|------|
| atcCode | string | ATC编码（如C08CA01） |

**请求示例**:

```bash
curl http://localhost:3000/api/drugs/C08CA01
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "atcCode": "C08CA01",
    "drugName": "氨氯地平",
    "atcLevel1": "心血管系统",
    "atcLevel2": "钙通道阻滞剂",
    "atcLevel3": "选择性钙通道阻滞剂",
    "atcLevel4": "二氢吡啶衍生物",
    "atcLevel5": "氨氯地平",
    "pharmacologicalCategory": "钙通道阻滞剂",
    "atcLevels": [
      { "level": 1, "code": "C", "name": "心血管系统" },
      { "level": 2, "code": "C08", "name": "钙通道阻滞剂" },
      { "level": 3, "code": "C08C", "name": "选择性钙通道阻滞剂" },
      { "level": 4, "code": "C08CA", "name": "二氢吡啶衍生物" },
      { "level": 5, "code": "C08CA01", "name": "氨氯地平" }
    ]
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### GET /api/drugs/search

按药品名称或ATC编码搜索。

**查询参数**:

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| name | string | 是 | 搜索关键词 |
| limit | number | 否 | 返回结果数量限制（默认10，最大50） |

**请求示例**:

```bash
# 按药品名称搜索
curl "http://localhost:3000/api/drugs/search?name=氨氯地平"

# 按ATC编码搜索
curl "http://localhost:3000/api/drugs/search?name=C08CA&limit=10"
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "keyword": "氨氯地平",
    "drugs": [
      {
        "atcCode": "C08CA01",
        "drugName": "氨氯地平",
        "atcLevel1": "心血管系统",
        "atcLevel2": "钙通道阻滞剂",
        "atcLevel3": "选择性钙通道阻滞剂",
        "atcLevel4": "二氢吡啶衍生物",
        "atcLevel5": "氨氯地平",
        "pharmacologicalCategory": "钙通道阻滞剂"
      }
    ],
    "count": 1
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

#### GET /api/drugs/stats/overview

获取药品数据库统计信息。

**请求示例**:

```bash
curl http://localhost:3000/api/drugs/stats/overview
```

**响应示例**:

```json
{
  "success": true,
  "data": {
    "totalDrugs": 64,
    "atc1Categories": [
      { "code": "C", "name": "心血管系统", "count": 25 },
      { "code": "A", "name": "消化道和代谢", "count": 18 },
      { "code": "B", "name": "血液系统", "count": 8 },
      { "code": "R", "name": "呼吸系统", "count": 8 },
      { "code": "N", "name": "神经系统", "count": 5 }
    ],
    "topPharmacologicalCategories": [
      { "name": "钙通道阻滞剂", "count": 10 },
      { "name": "ACE抑制剂", "count": 8 },
      { "name": "β受体阻滞剂", "count": 7 }
    ]
  },
  "timestamp": "2024-01-20T10:30:00.000Z"
}
```

---

## 使用示例

### 完整工作流示例

1. **检测重复用药**:

```bash
# 使用示例数据检测
curl -X POST http://localhost:3000/api/detect \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json
```

2. **生成提醒卡**:

```bash
# 生成JSON格式提醒卡
curl -X POST http://localhost:3000/api/reminder/generate \
  -H "Content-Type: application/json" \
  -d @data/sample-prescriptions.json

# 保存返回的cardId，如: reminder-abc123-xyz789
```

3. **下载PDF**:

```bash
# 下载提醒卡PDF
curl "http://localhost:3000/api/reminder/pdf/reminder-abc123-xyz789?download=true" \
  -o reminder-card.pdf
```

### JavaScript/TypeScript 调用示例

```typescript
import axios from 'axios';

const API_BASE = 'http://localhost:3000';

// 检测重复用药
async function detectDuplicates(prescriptions: Prescription[]) {
  const response = await axios.post(`${API_BASE}/api/detect`, {
    prescriptions,
    config: {
      timeWindowDays: 30,
      atcMatchLevel: 4
    }
  });
  return response.data;
}

// 生成提醒卡
async function generateReminderCard(prescriptions: Prescription[]) {
  const response = await axios.post(`${API_BASE}/api/reminder/generate`, {
    prescriptions,
    cardConfig: {
      detectionSource: 'XX医院医保办'
    }
  });
  return response.data;
}

// 下载PDF
async function downloadPdf(cardId: string) {
  const response = await axios.get(
    `${API_BASE}/api/reminder/pdf/${cardId}?download=true`,
    { responseType: 'arraybuffer' }
  );
  return response.data;
}
```

---

## 注意事项

1. **时间窗口**: 默认检测30天内的重复用药，可通过`timeWindowDays`参数调整
2. **ATC匹配级别**: 默认使用ATC 4级分类检测，级别越低检测越宽松
3. **PDF缓存**: 提醒卡PDF缓存有效期为1小时，过期需重新生成
4. **数据量限制**: 单次请求最多支持10000条处方数据
5. **并发限制**: 建议控制并发请求数量，避免服务器过载

---

## 更新日志

### v1.0.0 (2024-01-20)

- 初始版本发布
- 支持重复用药检测
- 支持提醒卡生成（JSON/文本/PDF）
- 支持药品ATC分类查询
