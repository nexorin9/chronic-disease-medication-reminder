/**
 * 打印输出模块测试
 */

import {
  exportToPrint,
  exportMultipleToPrint,
  exportToBrief,
  exportToCsv
} from '../../src/export/printExporter';
import { ReminderCard, RiskLevel } from '../../src/types';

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
      },
      {
        drugName: '硝苯地平片',
        hospitalName: '县人民医院',
        prescriptionDate: '2024-01-18',
        riskLevel: RiskLevel.HIGH,
        riskDescription: '同ATC4级药品重复'
      }
    ],
    overallRiskLevel: RiskLevel.HIGH,
    suggestion: '建议立即咨询医生，携带所有药品和处方记录。',
    disclaimer: '本提醒卡仅供参考，不构成医疗建议。请咨询专业医生获取诊疗建议。',
    detectionSource: '门特慢病跨院重复用药提醒系统'
  };
}

describe('打印输出模块', () => {
  describe('exportToPrint', () => {
    it('应该成功导出可打印文本', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toBeDefined();
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });

    it('应该包含患者信息', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toContain(card.patientName);
      expect(result).toContain(card.patientId);
      expect(result).toContain(card.reminderDate);
    });

    it('应该包含风险等级', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toContain('高风险');
    });

    it('应该包含重复用药详情', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toContain('氨氯地平片');
      expect(result).toContain('硝苯地平片');
      expect(result).toContain('市人民医院');
      expect(result).toContain('县人民医院');
    });

    it('应该包含建议', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toContain(card.suggestion);
    });

    it('应该包含免责声明', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card);

      expect(result).toContain('免责声明');
    });

    it('应该支持禁用颜色输出', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card, { use_color: false });

      // 不应包含ANSI颜色码
      expect(result).not.toContain('\x1b[');
    });

    it('应该支持启用颜色输出', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card, { use_color: true });

      // 应包含ANSI颜色码
      expect(result).toContain('\x1b[');
    });

    it('应该支持自定义行宽度', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card, { line_width: 60 });

      expect(result).toBeDefined();
    });

    it('应该支持禁用边框', () => {
      const card = createTestReminderCard();
      const result = exportToPrint(card, { show_border: false });

      expect(result).not.toContain('===');
    });

    it('应该处理高风险提醒卡', () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.HIGH;

      const result = exportToPrint(card);

      expect(result).toContain('高风险');
    });

    it('应该处理中风险提醒卡', () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.MEDIUM;
      card.duplicateItems = [
        {
          drugName: '二甲双胍片',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.MEDIUM,
          riskDescription: '同ATC3级药品重复'
        }
      ];

      const result = exportToPrint(card);

      expect(result).toContain('中风险');
    });

    it('应该处理低风险提醒卡', () => {
      const card = createTestReminderCard();
      card.overallRiskLevel = RiskLevel.LOW;
      card.duplicateItems = [
        {
          drugName: '阿司匹林片',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.LOW,
          riskDescription: '同医院连续开药'
        }
      ];

      const result = exportToPrint(card);

      expect(result).toContain('低风险');
    });

    it('应该处理空重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [];

      const result = exportToPrint(card);

      expect(result).toContain('暂无重复用药记录');
    });

    it('应该处理多个重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [
        ...createTestReminderCard().duplicateItems,
        {
          drugName: '二甲双胍片',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.MEDIUM,
          riskDescription: '同ATC3级药品重复'
        },
        {
          drugName: '阿司匹林片',
          hospitalName: '县人民医院',
          prescriptionDate: '2024-01-18',
          riskLevel: RiskLevel.LOW,
          riskDescription: '同ATC2级药品重复'
        }
      ];

      const result = exportToPrint(card);

      expect(result).toContain('高风险项');
      expect(result).toContain('中风险项');
      expect(result).toContain('低风险项');
    });

    it('应该处理检测机构信息', () => {
      const card = createTestReminderCard();
      card.detectionSource = '自定义检测机构';

      const result = exportToPrint(card);

      expect(result).toContain('自定义检测机构');
    });

    it('应该处理无检测机构信息', () => {
      const card = createTestReminderCard();
      delete card.detectionSource;

      const result = exportToPrint(card);

      expect(result).toBeDefined();
    });
  });

  describe('exportMultipleToPrint', () => {
    it('应该批量导出多个提醒卡', () => {
      const cards = [
        createTestReminderCard(),
        { ...createTestReminderCard(), patientId: 'P002', patientName: '李四' }
      ];

      const results = exportMultipleToPrint(cards);

      expect(results.length).toBe(2);
      expect(results[0]).toContain('张三');
      expect(results[1]).toContain('李四');
    });

    it('应该处理空数组', () => {
      const cards: ReminderCard[] = [];

      const results = exportMultipleToPrint(cards);

      expect(results.length).toBe(0);
    });

    it('应该支持自定义配置批量导出', () => {
      const cards = [
        createTestReminderCard(),
        { ...createTestReminderCard(), patientId: 'P002', patientName: '李四' }
      ];

      const results = exportMultipleToPrint(cards, { use_color: false });

      expect(results.length).toBe(2);
      expect(results[0]).not.toContain('\x1b[');
    });

    it('应该在多个提醒卡之间添加分隔符', () => {
      const cards = [
        createTestReminderCard(),
        { ...createTestReminderCard(), patientId: 'P002', patientName: '李四' }
      ];

      const results = exportMultipleToPrint(cards);

      expect(results[0]).toContain('提醒卡 1/2');
      expect(results[1]).toContain('提醒卡 2/2');
    });
  });

  describe('exportToBrief', () => {
    it('应该导出简洁格式', () => {
      const card = createTestReminderCard();

      const result = exportToBrief(card);

      expect(result).toBeDefined();
      expect(result).toContain('张三');
      expect(result).toContain('高风险');
    });

    it('应该包含重复用药项数量', () => {
      const card = createTestReminderCard();

      const result = exportToBrief(card);

      expect(result).toContain('重复用药项');
      expect(result).toContain('2 项');
    });

    it('应该显示涉及药品', () => {
      const card = createTestReminderCard();

      const result = exportToBrief(card);

      expect(result).toContain('涉及药品');
      expect(result).toContain('氨氯地平片');
    });

    it('应该处理空重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [];

      const result = exportToBrief(card);

      expect(result).toContain('0 项');
    });

    it('应该处理超过3个药品时显示"等"', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [
        ...createTestReminderCard().duplicateItems,
        {
          drugName: '药品3',
          hospitalName: '医院3',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.MEDIUM,
          riskDescription: '风险说明'
        },
        {
          drugName: '药品4',
          hospitalName: '医院4',
          prescriptionDate: '2024-01-16',
          riskLevel: RiskLevel.LOW,
          riskDescription: '风险说明'
        }
      ];

      const result = exportToBrief(card);

      expect(result).toContain('等');
    });

    it('应该支持禁用颜色', () => {
      const card = createTestReminderCard();

      const result = exportToBrief(card, { use_color: false });

      expect(result).not.toContain('\x1b[');
    });

    it('应该支持启用颜色', () => {
      const card = createTestReminderCard();

      const result = exportToBrief(card, { use_color: true });

      expect(result).toContain('\x1b[');
    });
  });

  describe('exportToCsv', () => {
    it('应该导出CSV格式', () => {
      const card = createTestReminderCard();

      const result = exportToCsv(card);

      expect(result).toBeDefined();
      expect(result).toContain('患者姓名,患者编号,提醒日期,风险等级,药品名称,医院,日期,风险说明');
    });

    it('应该包含患者信息', () => {
      const card = createTestReminderCard();

      const result = exportToCsv(card);

      expect(result).toContain(card.patientName);
      expect(result).toContain(card.patientId);
      expect(result).toContain(card.reminderDate);
    });

    it('应该包含药品信息', () => {
      const card = createTestReminderCard();

      const result = exportToCsv(card);

      expect(result).toContain('氨氯地平片');
      expect(result).toContain('硝苯地平片');
      expect(result).toContain('市人民医院');
      expect(result).toContain('县人民医院');
    });

    it('应该包含风险等级', () => {
      const card = createTestReminderCard();

      const result = exportToCsv(card);

      expect(result).toContain('高风险');
    });

    it('应该处理空重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [];

      const result = exportToCsv(card);

      // 只有表头
      const lines = result.split('\n');
      expect(lines.length).toBe(1);
    });

    it('应该处理包含逗号的字段', () => {
      const card = createTestReminderCard();
      card.duplicateItems[0].riskDescription = '包含,逗号的,说明';

      const result = exportToCsv(card);

      // 逗号字段应该被引号包裹
      expect(result).toContain('"包含,逗号的,说明"');
    });

    it('应该处理多个重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = [
        ...createTestReminderCard().duplicateItems,
        {
          drugName: '二甲双胍片',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          riskLevel: RiskLevel.MEDIUM,
          riskDescription: '同ATC3级药品重复'
        }
      ];

      const result = exportToCsv(card);

      const lines = result.split('\n');
      // 表头 + 3条数据
      expect(lines.length).toBe(4);
    });
  });

  describe('边界条件', () => {
    it('应该处理超长患者姓名', () => {
      const card = createTestReminderCard();
      card.patientName = '这是一个非常非常非常非常非常长的患者姓名测试';

      const result = exportToPrint(card);

      expect(result).toContain(card.patientName);
    });

    it('应该处理超长药品名称', () => {
      const card = createTestReminderCard();
      card.duplicateItems[0].drugName = '这是一个非常非常非常非常非常长的药品名称测试';

      const result = exportToPrint(card);

      // 超长药品名称会被截断，检查部分内容
      expect(result).toContain('这是一个非常非常');
    });

    it('应该处理超长建议文本', () => {
      const card = createTestReminderCard();
      card.suggestion = '这是一个非常长的建议文本，用于测试文本换行功能是否正常工作。'.repeat(10);

      const result = exportToPrint(card);

      expect(result).toBeDefined();
    });

    it('应该处理超长风险说明', () => {
      const card = createTestReminderCard();
      card.duplicateItems[0].riskDescription = '这是一个非常长的风险说明文本，用于测试文本换行功能。'.repeat(5);

      const result = exportToPrint(card);

      expect(result).toBeDefined();
    });

    it('应该处理大量重复用药项', () => {
      const card = createTestReminderCard();
      card.duplicateItems = Array.from({ length: 20 }, (_, i) => ({
        drugName: `药品${i + 1}`,
        hospitalName: `医院${i + 1}`,
        prescriptionDate: '2024-01-15',
        riskLevel: i % 3 === 0 ? RiskLevel.HIGH : i % 3 === 1 ? RiskLevel.MEDIUM : RiskLevel.LOW,
        riskDescription: `风险说明${i + 1}`
      }));

      const result = exportToPrint(card);

      expect(result).toBeDefined();
    });

    it('应该处理特殊字符', () => {
      const card = createTestReminderCard();
      card.patientName = '张三（测试）';
      card.duplicateItems[0].drugName = '氨氯地平片【5mg】';

      const result = exportToPrint(card);

      expect(result).toContain('张三（测试）');
      expect(result).toContain('氨氯地平片【5mg】');
    });
  });

  describe('中文宽度计算', () => {
    it('应该正确处理中文字符宽度', () => {
      const card = createTestReminderCard();
      card.patientName = '张三测试';

      const result = exportToPrint(card);

      expect(result).toContain('张三测试');
    });

    it('应该正确处理混合中英文字符', () => {
      const card = createTestReminderCard();
      card.patientName = 'Zhang三Test测试';

      const result = exportToPrint(card);

      expect(result).toContain('Zhang三Test测试');
    });
  });
});