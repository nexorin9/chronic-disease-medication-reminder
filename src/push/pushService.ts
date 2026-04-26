/**
 * 小程序推送服务（Mock实现）
 * 模拟微信小程序订阅消息推送接口
 */

import { ReminderCard, PushConfig, PushResult } from '../types';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 推送服务配置
 */
export interface PushServiceConfig {
  /** 推送配置 */
  pushConfig: PushConfig;
  /** 日志目录 */
  logDir?: string;
  /** 是否启用日志 */
  enableLog?: boolean;
  /** 模拟延迟（毫秒） */
  mockDelay?: number;
}

/**
 * 推送日志记录
 */
export interface PushLog {
  /** 推送时间 */
  timestamp: string;
  /** 用户OpenID */
  openId: string;
  /** 患者姓名 */
  patientName: string;
  /** 患者ID */
  patientId: string;
  /** 风险等级 */
  riskLevel: string;
  /** 是否成功 */
  success: boolean;
  /** 消息ID */
  messageId?: string;
  /** 错误信息 */
  error?: string;
}

/**
 * 默认推送配置
 */
const DEFAULT_PUSH_CONFIG: PushConfig = {
  appId: 'mock_app_id',
  appSecret: 'mock_app_secret',
  templateId: 'mock_template_id',
  pushUrl: 'https://api.weixin.qq.com/cgi-bin/message/subscribe/send'
};

/**
 * 推送服务类
 */
export class PushService {
  private config: PushServiceConfig;
  private logDir: string;
  private messageCounter: number = 0;

  constructor(config: Partial<PushServiceConfig> = {}) {
    this.config = {
      pushConfig: { ...DEFAULT_PUSH_CONFIG, ...config.pushConfig },
      logDir: config.logDir || 'logs/push',
      enableLog: config.enableLog !== false,
      mockDelay: config.mockDelay || 100
    };
    this.logDir = this.config.logDir!;
    this.ensureLogDir();
  }

  /**
   * 确保日志目录存在
   */
  private ensureLogDir(): void {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  /**
   * 生成模拟消息ID
   */
  private generateMessageId(): string {
    this.messageCounter++;
    const timestamp = Date.now();
    return `msg_${timestamp}_${this.messageCounter.toString().padStart(6, '0')}`;
  }

  /**
   * 模拟网络延迟
   */
  private async mockNetworkDelay(): Promise<void> {
    if (this.config.mockDelay && this.config.mockDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, this.config.mockDelay));
    }
  }

  /**
   * 构建推送消息内容
   */
  private buildPushMessage(card: ReminderCard, openId: string): object {
    const riskLabels: Record<string, string> = {
      high: '高风险',
      medium: '中风险',
      low: '低风险'
    };

    const drugSummary = card.duplicateItems
      .slice(0, 3)
      .map(item => item.drugName)
      .join('、');

    const moreCount = card.duplicateItems.length > 3 ? `等${card.duplicateItems.length}种` : '';

    return {
      touser: openId,
      template_id: this.config.pushConfig.templateId,
      page: '/pages/reminder/detail',
      data: {
        thing1: { value: card.patientName },
        thing2: { value: riskLabels[card.overallRiskLevel] || '未知风险' },
        thing3: { value: `${drugSummary}${moreCount}` },
        time4: { value: card.reminderDate },
        thing5: { value: card.suggestion.substring(0, 20) + '...' }
      },
      miniprogram_state: 'formal',
      lang: 'zh_CN'
    };
  }

  /**
   * 记录推送日志
   */
  private logPush(log: PushLog): void {
    if (!this.config.enableLog) return;

    const logFile = path.join(this.logDir, `push_${new Date().toISOString().split('T')[0]}.log`);
    const logLine = JSON.stringify(log) + '\n';
    fs.appendFileSync(logFile, logLine, 'utf-8');
  }

  /**
   * 推送提醒卡到小程序
   * @param card 提醒卡内容
   * @param openId 用户OpenID
   * @returns 推送结果
   */
  async pushReminderCard(card: ReminderCard, openId: string): Promise<PushResult> {
    const timestamp = new Date().toISOString();
    const messageId = this.generateMessageId();

    // 模拟网络延迟
    await this.mockNetworkDelay();

    // 构建推送消息
    const message = this.buildPushMessage(card, openId);

    // Mock实现：模拟推送成功（90%成功率）
    const isSuccess = Math.random() > 0.1;

    const log: PushLog = {
      timestamp,
      openId,
      patientName: card.patientName,
      patientId: card.patientId,
      riskLevel: card.overallRiskLevel,
      success: isSuccess,
      messageId: isSuccess ? messageId : undefined,
      error: isSuccess ? undefined : 'Mock: 推送失败（模拟网络错误）'
    };

    // 记录日志
    this.logPush(log);

    // 返回结果
    const result: PushResult = {
      success: isSuccess,
      messageId: isSuccess ? messageId : undefined,
      error: isSuccess ? undefined : 'Mock: 推送失败（模拟网络错误）',
      pushTime: timestamp
    };

    return result;
  }

  /**
   * 批量推送提醒卡
   * @param cards 提醒卡数组
   * @param openIds 用户OpenID数组（与cards一一对应）
   * @returns 推送结果数组
   */
  async pushReminderCards(
    cards: ReminderCard[],
    openIds: string[]
  ): Promise<PushResult[]> {
    if (cards.length !== openIds.length) {
      throw new Error('提醒卡数量与OpenID数量不匹配');
    }

    const results: PushResult[] = [];
    for (let i = 0; i < cards.length; i++) {
      const result = await this.pushReminderCard(cards[i], openIds[i]);
      results.push(result);
    }
    return results;
  }

  /**
   * 推送检测结果摘要
   * @param patientName 患者姓名
   * @param riskLevel 风险等级
   * @param duplicateCount 重复用药数量
   * @param openId 用户OpenID
   * @returns 推送结果
   */
  async pushDetectionSummary(
    patientName: string,
    riskLevel: string,
    duplicateCount: number,
    openId: string
  ): Promise<PushResult> {
    const timestamp = new Date().toISOString();
    const messageId = this.generateMessageId();

    await this.mockNetworkDelay();

    const riskLabels: Record<string, string> = {
      high: '高风险',
      medium: '中风险',
      low: '低风险'
    };

    const message = {
      touser: openId,
      template_id: this.config.pushConfig.templateId,
      data: {
        thing1: { value: patientName },
        thing2: { value: riskLabels[riskLevel] || '未知风险' },
        number3: { value: duplicateCount.toString() },
        time4: { value: new Date().toLocaleDateString('zh-CN') }
      }
    };

    // Mock实现：模拟推送成功
    const isSuccess = Math.random() > 0.1;

    const log: PushLog = {
      timestamp,
      openId,
      patientName,
      patientId: 'summary',
      riskLevel,
      success: isSuccess,
      messageId: isSuccess ? messageId : undefined,
      error: isSuccess ? undefined : 'Mock: 推送失败（模拟网络错误）'
    };

    this.logPush(log);

    return {
      success: isSuccess,
      messageId: isSuccess ? messageId : undefined,
      error: isSuccess ? undefined : 'Mock: 推送失败（模拟网络错误）',
      pushTime: timestamp
    };
  }

  /**
   * 获取推送配置
   */
  getConfig(): PushConfig {
    return { ...this.config.pushConfig };
  }

  /**
   * 更新推送配置
   */
  updateConfig(config: Partial<PushConfig>): void {
    this.config.pushConfig = { ...this.config.pushConfig, ...config };
  }

  /**
   * 获取推送日志
   * @param date 日期（YYYY-MM-DD格式）
   * @returns 日志记录数组
   */
  getPushLogs(date: string): PushLog[] {
    const logFile = path.join(this.logDir, `push_${date}.log`);
    if (!fs.existsSync(logFile)) {
      return [];
    }

    const content = fs.readFileSync(logFile, 'utf-8');
    return content
      .trim()
      .split('\n')
      .filter(line => line.trim())
      .map(line => JSON.parse(line));
  }

  /**
   * 获取推送统计
   * @param date 日期（YYYY-MM-DD格式）
   * @returns 统计信息
   */
  getPushStats(date: string): {
    total: number;
    success: number;
    failed: number;
    successRate: number;
  } {
    const logs = this.getPushLogs(date);
    const total = logs.length;
    const success = logs.filter(log => log.success).length;
    const failed = total - success;
    const successRate = total > 0 ? (success / total) * 100 : 0;

    return { total, success, failed, successRate };
  }
}

/**
 * 创建推送服务实例
 */
export function createPushService(config?: Partial<PushServiceConfig>): PushService {
  return new PushService(config);
}

/**
 * 快捷推送函数
 */
export async function pushReminderCard(
  card: ReminderCard,
  openId: string,
  config?: PushConfig
): Promise<PushResult> {
  const service = new PushService(config ? { pushConfig: config } : undefined);
  return service.pushReminderCard(card, openId);
}

// 默认导出
export default PushService;
