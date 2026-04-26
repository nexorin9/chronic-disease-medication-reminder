/**
 * 推送服务模块测试
 */

import { PushService, createPushService, pushReminderCard } from '../../src/push/pushService';
import { ReminderCard, RiskLevel } from '../../src/types';
import * as fs from 'fs';

// Mock fs module
jest.mock('fs', () => ({
  existsSync: jest.fn().mockReturnValue(true),
  mkdirSync: jest.fn(),
  appendFileSync: jest.fn(),
  readFileSync: jest.fn().mockReturnValue('')
}));

/**
 * 创建测试提醒卡
 */
function createTestReminderCard(): ReminderCard {
  return {
    patientName: '张三',
    patientId: 'P001',
    reminderDate: '2024-01-20',
    timeWindowDays: 30,
    duplicateItems: [
      {
        drugName: '氨氯地平片',
        hospitalName: '市人民医院',
        prescriptionDate: '2024-01-15',
        riskLevel: RiskLevel.HIGH,
        riskDescription: '同ATC4级药品重复'
      }
    ],
    overallRiskLevel: RiskLevel.HIGH,
    suggestion: '建议立即咨询医生，携带所有药品和处方记录。',
    disclaimer: '本提醒卡仅供参考，不构成医疗建议。',
    detectionSource: '门特慢病跨院重复用药提醒系统'
  };
}

describe('推送服务模块', () => {
  let pushService: PushService;

  beforeEach(() => {
    jest.clearAllMocks();
    pushService = new PushService({ mockDelay: 0 });
  });

  describe('PushService 构造函数', () => {
    it('应该使用默认配置创建实例', () => {
      const service = new PushService();

      const config = service.getConfig();
      expect(config.appId).toBe('mock_app_id');
      expect(config.appSecret).toBe('mock_app_secret');
      expect(config.templateId).toBe('mock_template_id');
    });

    it('应该支持自定义配置', () => {
      const service = new PushService({
        pushConfig: {
          appId: 'custom_app_id',
          appSecret: 'custom_secret',
          templateId: 'custom_template'
        }
      });

      const config = service.getConfig();
      expect(config.appId).toBe('custom_app_id');
      expect(config.appSecret).toBe('custom_secret');
      expect(config.templateId).toBe('custom_template');
    });

    it('应该支持自定义日志目录', () => {
      const service = new PushService({
        logDir: '/custom/log/dir'
      });

      // 服务应该正常创建
      expect(service).toBeDefined();
    });

    it('应该支持禁用日志', () => {
      const service = new PushService({
        enableLog: false
      });

      expect(service).toBeDefined();
    });

    it('应该支持自定义模拟延迟', () => {
      const service = new PushService({
        mockDelay: 500
      });

      expect(service).toBeDefined();
    });
  });

  describe('pushReminderCard', () => {
    it('应该成功推送提醒卡', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id_123';

      // Mock 随机数使推送成功
      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, openId);

      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();
      expect(result.pushTime).toBeDefined();

      Math.random = originalRandom;
    });

    it('应该处理推送失败（模拟）', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id_123';

      // Mock 随机数使推送失败
      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.05);

      const result = await pushService.pushReminderCard(card, openId);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();

      Math.random = originalRandom;
    });

    it('应该生成唯一的消息ID', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id_123';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result1 = await pushService.pushReminderCard(card, openId);
      const result2 = await pushService.pushReminderCard(card, openId);

      expect(result1.messageId).not.toBe(result2.messageId);

      Math.random = originalRandom;
    });

    it('应该记录推送日志', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id_123';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      await pushService.pushReminderCard(card, openId);

      expect(fs.appendFileSync).toHaveBeenCalled();

      Math.random = originalRandom;
    });

    it('应该处理高风险提醒卡', async () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.HIGH;

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理中风险提醒卡', async () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.MEDIUM;

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理低风险提醒卡', async () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.LOW;

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理多个重复用药项', async () => {
      const card = createTestReminderCard();
      card.duplicateItems = [
        ...createTestReminderCard().duplicateItems,
        {
          drugName: '硝苯地平片',
          hospitalName: '县人民医院',
          prescriptionDate: '2024-01-18',
          riskLevel: RiskLevel.HIGH,
          riskDescription: '同ATC4级药品重复'
        },
        {
          drugName: '二甲双胍片',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.MEDIUM,
          riskDescription: '同ATC3级药品重复'
        }
      ];

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理超长建议文本', async () => {
      const card = createTestReminderCard();
      card.suggestion = '这是一个非常长的建议文本，用于测试文本截断功能。'.repeat(10);

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });
  });

  describe('pushReminderCards', () => {
    it('应该批量推送多个提醒卡', async () => {
      const cards = [
        createTestReminderCard(),
        { ...createTestReminderCard(), patientId: 'P002', patientName: '李四' }
      ];
      const openIds = ['open_id_1', 'open_id_2'];

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const results = await pushService.pushReminderCards(cards, openIds);

      expect(results.length).toBe(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该在数量不匹配时抛出错误', async () => {
      const cards = [createTestReminderCard()];
      const openIds = ['open_id_1', 'open_id_2'];

      await expect(pushService.pushReminderCards(cards, openIds)).rejects.toThrow('提醒卡数量与OpenID数量不匹配');
    });

    it('应该处理空数组', async () => {
      const cards: ReminderCard[] = [];
      const openIds: string[] = [];

      const results = await pushService.pushReminderCards(cards, openIds);

      expect(results.length).toBe(0);
    });
  });

  describe('pushDetectionSummary', () => {
    it('应该成功推送检测结果摘要', async () => {
      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushDetectionSummary(
        '张三',
        'high',
        2,
        'test_open_id'
      );

      expect(result.success).toBe(true);
      expect(result.messageId).toBeDefined();

      Math.random = originalRandom;
    });

    it('应该处理不同风险等级', async () => {
      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const highResult = await pushService.pushDetectionSummary('张三', 'high', 2, 'open_id');
      const mediumResult = await pushService.pushDetectionSummary('李四', 'medium', 1, 'open_id');
      const lowResult = await pushService.pushDetectionSummary('王五', 'low', 1, 'open_id');

      expect(highResult.success).toBe(true);
      expect(mediumResult.success).toBe(true);
      expect(lowResult.success).toBe(true);

      Math.random = originalRandom;
    });
  });

  describe('getConfig', () => {
    it('应该返回当前配置', () => {
      const config = pushService.getConfig();

      expect(config).toBeDefined();
      expect(config.appId).toBe('mock_app_id');
    });
  });

  describe('updateConfig', () => {
    it('应该更新配置', () => {
      pushService.updateConfig({
        appId: 'new_app_id',
        templateId: 'new_template_id'
      });

      const config = pushService.getConfig();
      expect(config.appId).toBe('new_app_id');
      expect(config.templateId).toBe('new_template_id');
      // 未更新的配置应保持不变
      expect(config.appSecret).toBe('mock_app_secret');
    });
  });

  describe('getPushLogs', () => {
    it('应该返回推送日志', () => {
      const mockLogs = [
        JSON.stringify({ timestamp: '2024-01-20T10:00:00Z', openId: 'test', success: true }),
        JSON.stringify({ timestamp: '2024-01-20T10:01:00Z', openId: 'test2', success: false })
      ].join('\n');

      (fs.readFileSync as jest.Mock).mockReturnValue(mockLogs);
      (fs.existsSync as jest.Mock).mockReturnValue(true);

      const logs = pushService.getPushLogs('2024-01-20');

      expect(logs.length).toBe(2);
    });

    it('应该在日志文件不存在时返回空数组', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const logs = pushService.getPushLogs('2024-01-20');

      expect(logs.length).toBe(0);
    });
  });

  describe('getPushStats', () => {
    it('应该返回推送统计', () => {
      const mockLogs = [
        JSON.stringify({ timestamp: '2024-01-20T10:00:00Z', openId: 'test', success: true }),
        JSON.stringify({ timestamp: '2024-01-20T10:01:00Z', openId: 'test2', success: true }),
        JSON.stringify({ timestamp: '2024-01-20T10:02:00Z', openId: 'test3', success: false })
      ].join('\n');

      (fs.readFileSync as jest.Mock).mockReturnValue(mockLogs);
      (fs.existsSync as jest.Mock).mockReturnValue(true);

      const stats = pushService.getPushStats('2024-01-20');

      expect(stats.total).toBe(3);
      expect(stats.success).toBe(2);
      expect(stats.failed).toBe(1);
      expect(stats.successRate).toBeCloseTo(66.67, 1);
    });

    it('应该在无日志时返回零统计', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      const stats = pushService.getPushStats('2024-01-20');

      expect(stats.total).toBe(0);
      expect(stats.success).toBe(0);
      expect(stats.failed).toBe(0);
      expect(stats.successRate).toBe(0);
    });
  });

  describe('createPushService', () => {
    it('应该创建推送服务实例', () => {
      const service = createPushService();

      expect(service).toBeInstanceOf(PushService);
    });

    it('应该支持自定义配置创建实例', () => {
      const service = createPushService({
        pushConfig: {
          appId: 'custom_id',
          appSecret: 'custom_secret',
          templateId: 'custom_template'
        }
      });

      const config = service.getConfig();
      expect(config.appId).toBe('custom_id');
    });
  });

  describe('pushReminderCard 快捷函数', () => {
    it('应该使用快捷函数推送提醒卡', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushReminderCard(card, openId);

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该支持自定义配置', async () => {
      const card = createTestReminderCard();
      const openId = 'test_open_id';
      const config = {
        appId: 'custom_app',
        appSecret: 'custom_secret',
        templateId: 'custom_template'
      };

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushReminderCard(card, openId, config);

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });
  });

  describe('边界条件', () => {
    it('应该处理空患者姓名', async () => {
      const card = createTestReminderCard();
      card.patientName = '';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理空重复用药项', async () => {
      const card = createTestReminderCard();
      card.duplicateItems = [];

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理超长患者姓名', async () => {
      const card = createTestReminderCard();
      card.patientName = '这是一个非常非常非常非常非常长的患者姓名测试';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });

    it('应该处理特殊字符', async () => {
      const card = createTestReminderCard();
      card.patientName = '张三（测试）';
      card.duplicateItems[0].drugName = '氨氯地平片【5mg】';

      const originalRandom = Math.random;
      Math.random = jest.fn().mockReturnValue(0.5);

      const result = await pushService.pushReminderCard(card, 'open_id');

      expect(result.success).toBe(true);

      Math.random = originalRandom;
    });
  });
});