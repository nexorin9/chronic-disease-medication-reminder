# 小程序推送服务配置说明

## 概述

本模块提供微信小程序订阅消息推送功能，当前为 **Mock 实现**，用于开发和测试阶段。在生产环境中，需要替换为真实的微信小程序 API 调用。

## 配置参数

### PushConfig 接口

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| appId | string | 是 | 小程序 AppID |
| appSecret | string | 是 | 小程序 AppSecret |
| templateId | string | 是 | 订阅消息模板 ID |
| pushUrl | string | 否 | 推送 API 地址（默认为微信官方地址） |

### PushServiceConfig 接口

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| pushConfig | PushConfig | 默认 Mock 配置 | 推送配置 |
| logDir | string | 'logs/push' | 日志目录 |
| enableLog | boolean | true | 是否启用日志 |
| mockDelay | number | 100 | 模拟网络延迟（毫秒） |

## 使用示例

### 基本使用

```typescript
import { createPushService } from './push';

// 创建推送服务
const pushService = createPushService({
  pushConfig: {
    appId: 'your_app_id',
    appSecret: 'your_app_secret',
    templateId: 'your_template_id'
  }
});

// 推送提醒卡
const result = await pushService.pushReminderCard(card, 'user_open_id');
if (result.success) {
  console.log('推送成功，消息ID:', result.messageId);
} else {
  console.log('推送失败:', result.error);
}
```

### 批量推送

```typescript
const results = await pushService.pushReminderCards(cards, openIds);
results.forEach((result, index) => {
  console.log(`第${index + 1}条推送: ${result.success ? '成功' : '失败'}`);
});
```

### 推送检测结果摘要

```typescript
const result = await pushService.pushDetectionSummary(
  '张三',      // 患者姓名
  'high',      // 风险等级
  3,           // 重复用药数量
  'user_open_id'
);
```

### 查看推送日志

```typescript
// 获取某日推送日志
const logs = pushService.getPushLogs('2026-04-26');
console.log('推送日志:', logs);

// 获取推送统计
const stats = pushService.getPushStats('2026-04-26');
console.log(`总计: ${stats.total}, 成功: ${stats.success}, 失败: ${stats.failed}, 成功率: ${stats.successRate}%`);
```

## Mock 实现说明

当前为 Mock 实现，具有以下特点：

1. **模拟网络延迟**：默认 100ms，可通过 `mockDelay` 配置
2. **模拟成功率**：90% 成功率，10% 模拟网络错误
3. **日志记录**：所有推送记录保存到日志文件
4. **消息 ID 生成**：生成格式为 `msg_{timestamp}_{序号}` 的模拟消息 ID

## 生产环境部署

在生产环境中，需要进行以下修改：

### 1. 获取 Access Token

```typescript
// 需要实现真实的 access_token 获取逻辑
async function getAccessToken(appId: string, appSecret: string): Promise<string> {
  const response = await fetch(
    `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appId}&secret=${appSecret}`
  );
  const data = await response.json();
  return data.access_token;
}
```

### 2. 发送订阅消息

```typescript
// 需要实现真实的订阅消息发送逻辑
async function sendSubscribeMessage(
  accessToken: string,
  message: object
): Promise<{ errcode: number; errmsg: string; msgid?: string }> {
  const response = await fetch(
    `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${accessToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message)
    }
  );
  return response.json();
}
```

### 3. 错误码处理

需要处理微信 API 返回的错误码：

| 错误码 | 说明 | 处理建议 |
|--------|------|----------|
| 40003 | 无效的 OpenID | 检查用户 OpenID 是否正确 |
| 43101 | 用户拒绝接收消息 | 提示用户重新订阅 |
| 47003 | 模板参数不准确 | 检查模板参数格式 |
| 41030 | 页面路径不存在 | 检查跳转页面路径 |

## 订阅消息模板配置

在小程序后台配置订阅消息模板，建议包含以下字段：

| 字段 | 内容示例 | 说明 |
|------|----------|------|
| thing1 | 患者姓名 | 如：张三 |
| thing2 | 风险等级 | 如：高风险 |
| thing3 | 药品列表 | 如：氨氯地平、硝苯地平等3种 |
| time4 | 检测时间 | 如：2026-04-26 |
| thing5 | 建议摘要 | 如：建议立即咨询医生... |

## 安全建议

1. **敏感信息保护**：appId 和 appSecret 应存储在环境变量或配置文件中，不要硬编码
2. **Access Token 缓存**：建议缓存 access_token，避免频繁请求
3. **日志脱敏**：生产环境日志中不应包含用户敏感信息
4. **频率限制**：注意微信订阅消息的发送频率限制

## 环境变量配置

建议通过环境变量配置敏感信息：

```bash
# .env 文件
WECHAT_APP_ID=your_app_id
WECHAT_APP_SECRET=your_app_secret
WECHAT_TEMPLATE_ID=your_template_id
```

```typescript
// 代码中读取环境变量
const pushService = createPushService({
  pushConfig: {
    appId: process.env.WECHAT_APP_ID || '',
    appSecret: process.env.WECHAT_APP_SECRET || '',
    templateId: process.env.WECHAT_TEMPLATE_ID || ''
  }
});
```
