/**
 * 提醒卡生成器单元测试
 */

import {
  generateReminderCard,
  generateReminderCardFromResult,
  generateReminderCards,
  formatReminderCardAsText,
  formatReminderCardAsJson,
  validateReminderCard,
  getReminderCardSummary
} from '../../src/generator/reminderCardGenerator';
import {
  DuplicateResult,
  DuplicateItem,
  Prescription,
  RiskLevel,
  ReminderCard
} from '../../src/types';

// Mock suggestionGenerator 模块
jest.mock('../../src/detector/suggestionGenerator', () => ({
  generateSuggestion: jest.fn().mockReturnValue('这是测试建议文本'),
  generateBriefSuggestion: jest.fn().mockReturnValue('这是简短建议文本')
}));

// Mock templateEngine 模块
jest.mock('../../src/generator/templateEngine', () => ({
  renderTemplateFile: jest.fn().mockImplementation(() => {
    throw new Error('模板文件不存在');
  })
}));

describe('reminderCardGenerator', () => {
  // 创建测试用的处方数据
  const createMockPrescription = (
    drugName: string,
    hospitalName: string,
    date: string
  ): Prescription => ({
    patientId: 'P001',
    patientName: '张三',
    drugName,
    atcCode: 'C08CA01',
    hospitalName,
    prescriptionDate: date,
    quantity: 30
  });

  // 创建测试用的重复用药项
  const createMockDuplicateItem = (
    drugName: string,
    riskLevel: RiskLevel,
    prescriptions: Prescription[]
  ): DuplicateItem => ({
    drugName,
    atcCode: 'C08CA01',
    matchLevel: 4,
    prescriptions,
    riskLevel,
    riskDescription: `${drugName}存在重复用药风险`
  });

  // 创建测试用的检测结果
  const createMockDuplicateResult = (
    patientId: string,
    patientName: string,
    riskLevel: RiskLevel,
    items: DuplicateItem[]
  ): DuplicateResult => ({
    patientId,
    patientName,
    detectionTime: '2026-04-26T10:00:00Z',
    timeWindowDays: 30,
    duplicateItems: items,
    overallRiskLevel: riskLevel,
    suggestion: '建议咨询医生'
  });

  describe('generateReminderCard', () => {
    it('应该生成完整的提醒卡', () => {
      const prescriptions = [
        createMockPrescription('氨氯地平片', '医院A', '2026-04-20'),
        createMockPrescription('硝苯地平片', '医院B', '2026-04-25')
      ];
      const items = [
        createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)
      ];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCard([result]);

      expect(card).not.toBeNull();
      expect(card!.patientId).toBe('P001');
      expect(card!.patientName).toBe('张三');
      expect(card!.overallRiskLevel).toBe(RiskLevel.HIGH);
      expect(card!.duplicateItems.length).toBeGreaterThan(0);
      expect(card!.disclaimer).toBeDefined();
      expect(card!.suggestion).toBeDefined();
    });

    it('应该处理空检测结果返回null', () => {
      const card = generateReminderCard([]);

      expect(card).toBeNull();
    });

    it('应该处理null输入返回null', () => {
      const card = generateReminderCard(null as any);

      expect(card).toBeNull();
    });

    it('应该验证所有结果属于同一患者', () => {
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, []);
      const result2 = createMockDuplicateResult('P002', '李四', RiskLevel.MEDIUM, []);

      expect(() => generateReminderCard([result1, result2])).toThrow('所有检测结果必须属于同一患者');
    });

    it('应该合并多个检测结果的重复用药项', () => {
      const prescriptions1 = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const prescriptions2 = [createMockPrescription('二甲双胍片', '医院B', '2026-04-25')];
      const items1 = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions1)];
      const items2 = [createMockDuplicateItem('二甲双胍片', RiskLevel.MEDIUM, prescriptions2)];
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items1);
      const result2 = createMockDuplicateResult('P001', '张三', RiskLevel.MEDIUM, items2);

      const card = generateReminderCard([result1, result2]);

      expect(card).not.toBeNull();
      // 应该包含两个检测结果的药品项
      expect(card!.duplicateItems.length).toBeGreaterThanOrEqual(2);
    });

    it('应该计算正确的总风险等级', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCard([result]);

      expect(card!.overallRiskLevel).toBe(RiskLevel.HIGH);
    });

    it('高风险优先于中风险', () => {
      const prescriptions1 = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const prescriptions2 = [createMockPrescription('二甲双胍片', '医院B', '2026-04-25')];
      const items1 = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions1)];
      const items2 = [createMockDuplicateItem('二甲双胍片', RiskLevel.MEDIUM, prescriptions2)];
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items1);
      const result2 = createMockDuplicateResult('P001', '张三', RiskLevel.MEDIUM, items2);

      const card = generateReminderCard([result1, result2]);

      expect(card!.overallRiskLevel).toBe(RiskLevel.HIGH);
    });

    it('应该使用自定义配置', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCard([result], {
        detectionSource: '测试检测机构',
        customDisclaimer: '自定义免责声明'
      });

      expect(card!.detectionSource).toBe('测试检测机构');
      expect(card!.disclaimer).toBe('自定义免责声明');
    });

    it('应该正确格式化日期', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCard([result], { dateFormat: 'YYYY/MM/DD' });

      expect(card!.reminderDate).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    });
  });

  describe('generateReminderCardFromResult', () => {
    it('应该从单个检测结果生成提醒卡', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCardFromResult(result);

      expect(card).not.toBeNull();
      expect(card!.patientId).toBe('P001');
    });

    it('应该传递配置参数', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCardFromResult(result, {
        detectionSource: '单结果检测机构'
      });

      expect(card!.detectionSource).toBe('单结果检测机构');
    });
  });

  describe('generateReminderCards', () => {
    it('应该按患者分组生成多个提醒卡', () => {
      const prescriptions1 = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const prescriptions2 = [createMockPrescription('二甲双胍片', '医院B', '2026-04-25')];
      const items1 = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions1)];
      const items2 = [createMockDuplicateItem('二甲双胍片', RiskLevel.MEDIUM, prescriptions2)];
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items1);
      const result2 = createMockDuplicateResult('P002', '李四', RiskLevel.MEDIUM, items2);

      const cards = generateReminderCards([result1, result2]);

      expect(cards.length).toBe(2);
      expect(cards.some(c => c.patientId === 'P001')).toBe(true);
      expect(cards.some(c => c.patientId === 'P002')).toBe(true);
    });

    it('应该合并同一患者的多个检测结果', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);
      const result2 = createMockDuplicateResult('P001', '张三', RiskLevel.MEDIUM, items);

      const cards = generateReminderCards([result1, result2]);

      // 同一患者应该合并为一张提醒卡
      expect(cards.length).toBe(1);
      expect(cards[0].patientId).toBe('P001');
    });

    it('应该处理空检测结果数组', () => {
      const cards = generateReminderCards([]);

      expect(cards.length).toBe(0);
    });
  });

  describe('formatReminderCardAsText', () => {
    it('应该格式化提醒卡为文本', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: '高风险重复用药'
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议立即咨询医生',
        disclaimer: '免责声明内容'
      };

      const text = formatReminderCardAsText(card);

      expect(text).toContain('张三');
      expect(text).toContain('P001');
      expect(text).toContain('2026-04-26');
      expect(text).toContain('氨氯地平片');
      expect(text).toContain('高风险');
      expect(text).toContain('建议立即咨询医生');
      expect(text).toContain('免责声明');
    });

    it('应该按风险等级分组显示药品项', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: '高风险'
          },
          {
            drugName: '二甲双胍片',
            hospitalName: '医院B',
            prescriptionDate: '2026-04-25',
            riskLevel: RiskLevel.MEDIUM,
            riskDescription: '中风险'
          },
          {
            drugName: '阿司匹林片',
            hospitalName: '医院C',
            prescriptionDate: '2026-04-22',
            riskLevel: RiskLevel.LOW,
            riskDescription: '低风险'
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const text = formatReminderCardAsText(card);

      expect(text).toContain('【高风险项】');
      expect(text).toContain('【中风险项】');
      expect(text).toContain('【低风险项】');
    });

    it('应该包含检测机构信息（如有）', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.LOW,
        suggestion: '建议',
        disclaimer: '免责声明',
        detectionSource: '测试检测机构'
      };

      const text = formatReminderCardAsText(card);

      expect(text).toContain('检测机构：测试检测机构');
    });
  });

  describe('formatReminderCardAsJson', () => {
    it('应该格式化提醒卡为JSON字符串', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const json = formatReminderCardAsJson(card);
      const parsed = JSON.parse(json);

      expect(parsed.patientName).toBe('张三');
      expect(parsed.patientId).toBe('P001');
      expect(parsed.overallRiskLevel).toBe('high');
    });

    it('应该生成格式化的JSON（缩进2空格）', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.LOW,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const json = formatReminderCardAsJson(card);

      expect(json).toContain('\n  '); // 应该有缩进
    });
  });

  describe('validateReminderCard', () => {
    it('应该验证有效的提醒卡', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: '风险说明'
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(true);
      expect(result.errors.length).toBe(0);
    });

    it('应该检测缺少患者姓名', () => {
      const card: ReminderCard = {
        patientName: '',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少患者姓名');
    });

    it('应该检测缺少患者编号', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: '',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少患者编号');
    });

    it('应该检测缺少提醒日期', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少提醒日期');
    });

    it('应该检测缺少免责声明', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: ''
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少免责声明');
    });

    it('应该检测缺少建议文本', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少建议文本');
    });

    it('应该检测缺少重复用药项', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.LOW,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const result = validateReminderCard(card);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少重复用药项');
    });
  });

  describe('getReminderCardSummary', () => {
    it('应该生成提醒卡摘要', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          },
          {
            drugName: '硝苯地平片',
            hospitalName: '医院B',
            prescriptionDate: '2026-04-25',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const summary = getReminderCardSummary(card);

      expect(summary).toContain('张三');
      expect(summary).toContain('2 项');
      expect(summary).toContain('高风险');
    });

    it('应该识别跨院用药情况', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          },
          {
            drugName: '硝苯地平片',
            hospitalName: '医院B',
            prescriptionDate: '2026-04-25',
            riskLevel: RiskLevel.HIGH,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.HIGH,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const summary = getReminderCardSummary(card);

      expect(summary).toContain('涉及 2 家医院');
    });

    it('单医院情况不应显示跨院信息', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [
          {
            drugName: '氨氯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-20',
            riskLevel: RiskLevel.MEDIUM,
            riskDescription: ''
          },
          {
            drugName: '硝苯地平片',
            hospitalName: '医院A',
            prescriptionDate: '2026-04-25',
            riskLevel: RiskLevel.MEDIUM,
            riskDescription: ''
          }
        ],
        overallRiskLevel: RiskLevel.MEDIUM,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const summary = getReminderCardSummary(card);

      expect(summary).not.toContain('涉及');
    });
  });

  describe('边界条件', () => {
    it('应该处理重复的药品项（去重）', () => {
      const prescriptions = [
        createMockPrescription('氨氯地平片', '医院A', '2026-04-20'),
        createMockPrescription('氨氯地平片', '医院A', '2026-04-20') // 重复
      ];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);

      const card = generateReminderCard([result]);

      // 应该去重，只保留唯一的药品项
      expect(card).not.toBeNull();
    });

    it('应该处理不同时间窗口的检测结果', () => {
      const prescriptions = [createMockPrescription('氨氯地平片', '医院A', '2026-04-20')];
      const items = [createMockDuplicateItem('氨氯地平片', RiskLevel.HIGH, prescriptions)];
      const result1 = createMockDuplicateResult('P001', '张三', RiskLevel.HIGH, items);
      result1.timeWindowDays = 30;
      const result2 = createMockDuplicateResult('P001', '张三', RiskLevel.MEDIUM, items);
      result2.timeWindowDays = 60;

      const card = generateReminderCard([result1, result2]);

      // 应该取最大的时间窗口
      expect(card!.timeWindowDays).toBe(60);
    });

    it('应该处理中风险等级标签', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.MEDIUM,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const text = formatReminderCardAsText(card);

      expect(text).toContain('中风险');
    });

    it('应该处理低风险等级标签', () => {
      const card: ReminderCard = {
        patientName: '张三',
        patientId: 'P001',
        reminderDate: '2026-04-26',
        timeWindowDays: 30,
        duplicateItems: [],
        overallRiskLevel: RiskLevel.LOW,
        suggestion: '建议',
        disclaimer: '免责声明'
      };

      const text = formatReminderCardAsText(card);

      expect(text).toContain('低风险');
    });
  });
});
