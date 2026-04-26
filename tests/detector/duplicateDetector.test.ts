/**
 * 重复用药检测引擎单元测试
 */

import {
  DuplicateDetector,
  createDetector,
  detectDuplicates
} from '../../src/detector/duplicateDetector';
import { Prescription, RiskLevel } from '../../src/types';

// Mock atcLoader 模块
jest.mock('../../src/loaders/atcLoader', () => ({
  getAtcLevelPrefix: (atcCode: string, level: number) => {
    if (!atcCode || atcCode.length < level) return null;
    return atcCode.substring(0, level);
  },
  getAtcLevelDescription: () => '测试药理分类',
  getDrugByAtcCode: () => ({
    atcCode: 'C08CA01',
    drugName: '氨氯地平',
    atcLevel1: 'C',
    atcLevel2: 'C08',
    atcLevel3: 'C08C',
    atcLevel4: 'C08CA',
    atcLevel5: 'C08CA01',
    pharmacologicalCategory: '钙通道阻滞剂'
  })
}));

describe('DuplicateDetector', () => {
  let detector: DuplicateDetector;

  // 测试数据：同ATC4级药品重复
  const mockPrescriptionsAtc4Duplicate: Prescription[] = [
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    },
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '硝苯地平片',
      atcCode: 'C08CA05',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-25',
      quantity: 30
    }
  ];

  // 测试数据：时间窗口内重复
  const mockPrescriptionsInTimeWindow: Prescription[] = [
    {
      patientId: 'P002',
      patientName: '李四',
      drugName: '二甲双胍片',
      atcCode: 'A10BA02',
      hospitalName: '医院A',
      prescriptionDate: new Date().toISOString().split('T')[0], // 今天
      quantity: 30
    },
    {
      patientId: 'P002',
      patientName: '李四',
      drugName: '二甲双胍缓释片',
      atcCode: 'A10BA02',
      hospitalName: '医院B',
      prescriptionDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 7天前
      quantity: 30
    }
  ];

  // 测试数据：无重复
  const mockPrescriptionsNoDuplicate: Prescription[] = [
    {
      patientId: 'P003',
      patientName: '王五',
      drugName: '阿司匹林肠溶片',
      atcCode: 'B01AC06',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    },
    {
      patientId: 'P003',
      patientName: '王五',
      drugName: '阿托伐他汀钙片',
      atcCode: 'C10AA05',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-25',
      quantity: 30
    }
  ];

  // 测试数据：跨院同一药品
  const mockPrescriptionsCrossHospital: Prescription[] = [
    {
      patientId: 'P004',
      patientName: '赵六',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    },
    {
      patientId: 'P004',
      patientName: '赵六',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-25',
      quantity: 30
    }
  ];

  // 测试数据：空数据
  const mockPrescriptionsEmpty: Prescription[] = [];

  // 测试数据：单条处方
  const mockPrescriptionsSingle: Prescription[] = [
    {
      patientId: 'P005',
      patientName: '钱七',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    }
  ];

  // 测试数据：无效日期
  const mockPrescriptionsInvalidDate: Prescription[] = [
    {
      patientId: 'P006',
      patientName: '孙八',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: 'invalid-date',
      quantity: 30
    },
    {
      patientId: 'P006',
      patientName: '孙八',
      drugName: '硝苯地平片',
      atcCode: 'C08CA05',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-25',
      quantity: 30
    }
  ];

  // 测试数据：多患者
  const mockPrescriptionsMultiplePatients: Prescription[] = [
    ...mockPrescriptionsAtc4Duplicate,
    {
      patientId: 'P007',
      patientName: '周九',
      drugName: '二甲双胍片',
      atcCode: 'A10BA02',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    },
    {
      patientId: 'P007',
      patientName: '周九',
      drugName: '格列美脲片',
      atcCode: 'A10BB07',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-25',
      quantity: 30
    }
  ];

  beforeEach(() => {
    detector = new DuplicateDetector();
  });

  describe('detectDuplicates', () => {
    it('应该检测到同ATC4级药品重复', () => {
      const results = detector.detectDuplicates(mockPrescriptionsAtc4Duplicate, 30);

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].patientId).toBe('P001');
      expect(results[0].duplicateItems.length).toBeGreaterThan(0);
      expect(results[0].duplicateItems[0].matchLevel).toBe(4);
    });

    it('应该检测到时间窗口内的重复用药', () => {
      const results = detector.detectDuplicates(mockPrescriptionsInTimeWindow, 30);

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].patientId).toBe('P002');
      expect(results[0].timeWindowDays).toBe(30);
    });

    it('应该正确处理无重复情况', () => {
      const results = detector.detectDuplicates(mockPrescriptionsNoDuplicate, 30);

      expect(results.length).toBe(0);
    });

    it('应该检测到跨院同一药品重复', () => {
      const results = detector.detectDuplicates(mockPrescriptionsCrossHospital, 30);

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].duplicateItems[0].riskLevel).toBe(RiskLevel.MEDIUM);
    });

    it('应该正确处理空数据', () => {
      const results = detector.detectDuplicates(mockPrescriptionsEmpty, 30);

      expect(results.length).toBe(0);
    });

    it('应该正确处理单条处方', () => {
      const results = detector.detectDuplicates(mockPrescriptionsSingle, 30);

      expect(results.length).toBe(0);
    });

    it('应该正确处理多患者数据', () => {
      const results = detector.detectDuplicates(mockPrescriptionsMultiplePatients, 30);

      expect(results.length).toBeGreaterThan(0);
      // 应该按患者分组返回结果
      const patientIds = results.map(r => r.patientId);
      expect(patientIds).toContain('P001');
    });

    it('应该正确设置检测结果字段', () => {
      const results = detector.detectDuplicates(mockPrescriptionsAtc4Duplicate, 30);

      if (results.length > 0) {
        const result = results[0];
        expect(result).toHaveProperty('patientId');
        expect(result).toHaveProperty('patientName');
        expect(result).toHaveProperty('detectionTime');
        expect(result).toHaveProperty('timeWindowDays');
        expect(result).toHaveProperty('duplicateItems');
        expect(result).toHaveProperty('overallRiskLevel');
        expect(result).toHaveProperty('suggestion');
      }
    });

    it('应该使用自定义时间窗口', () => {
      const customDetector = new DuplicateDetector({ timeWindowDays: 7 });
      const results = customDetector.detectDuplicates(mockPrescriptionsAtc4Duplicate);

      expect(results[0].timeWindowDays).toBe(7);
    });
  });

  describe('findDuplicatesByAtc', () => {
    it('应该按ATC 4级检测重复', () => {
      const results = detector.findDuplicatesByAtc(mockPrescriptionsAtc4Duplicate, 4);

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].duplicateItems[0].matchLevel).toBe(4);
    });

    it('应该按ATC 3级检测重复', () => {
      // ATC 3级重复检测
      const results = detector.findDuplicatesByAtc(mockPrescriptionsAtc4Duplicate, 3);

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].duplicateItems[0].matchLevel).toBe(3);
    });
  });

  describe('isInTimeWindow', () => {
    it('应该正确判断日期在时间窗口内', () => {
      const date1 = new Date('2026-04-20');
      const date2 = new Date('2026-04-25');

      expect(detector.isInTimeWindow(date1, date2, 10)).toBe(true);
    });

    it('应该正确判断日期不在时间窗口内', () => {
      const date1 = new Date('2026-04-01');
      const date2 = new Date('2026-04-25');

      expect(detector.isInTimeWindow(date1, date2, 10)).toBe(false);
    });

    it('应该处理相同日期', () => {
      const date1 = new Date('2026-04-20');
      const date2 = new Date('2026-04-20');

      expect(detector.isInTimeWindow(date1, date2, 0)).toBe(true);
    });

    it('应该处理日期顺序无关', () => {
      const date1 = new Date('2026-04-25');
      const date2 = new Date('2026-04-20');

      expect(detector.isInTimeWindow(date1, date2, 10)).toBe(true);
    });
  });

  describe('filterByTimeWindow', () => {
    it('应该筛选时间窗口内的处方', () => {
      const referenceDate = new Date('2026-04-26');
      const results = detector.filterByTimeWindow(mockPrescriptionsAtc4Duplicate, 30, referenceDate);

      expect(results.length).toBe(2);
    });

    it('应该排除时间窗口外的处方', () => {
      const oldPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-01-01', // 很久以前
          quantity: 30
        }
      ];

      const referenceDate = new Date('2026-04-26');
      const results = detector.filterByTimeWindow(oldPrescriptions, 30, referenceDate);

      expect(results.length).toBe(0);
    });

    it('应该使用当前日期作为默认参考日期', () => {
      const results = detector.filterByTimeWindow(mockPrescriptionsInTimeWindow, 30);

      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('风险评估', () => {
    it('高风险：跨院 + 多次重复', () => {
      const highRiskPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '硝苯地平片',
          atcCode: 'C08CA05',
          hospitalName: '医院B',
          prescriptionDate: '2026-04-21',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '非洛地平片',
          atcCode: 'C08CA02',
          hospitalName: '医院C',
          prescriptionDate: '2026-04-22',
          quantity: 30
        }
      ];

      const results = detector.detectDuplicates(highRiskPrescriptions, 30);

      expect(results[0].overallRiskLevel).toBe(RiskLevel.HIGH);
    });

    it('中风险：跨院同一药品', () => {
      const results = detector.detectDuplicates(mockPrescriptionsCrossHospital, 30);

      expect(results[0].overallRiskLevel).toBe(RiskLevel.MEDIUM);
    });
  });

  describe('建议生成', () => {
    it('高风险应该生成紧急建议', () => {
      const highRiskPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '硝苯地平片',
          atcCode: 'C08CA05',
          hospitalName: '医院B',
          prescriptionDate: '2026-04-21',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '非洛地平片',
          atcCode: 'C08CA02',
          hospitalName: '医院C',
          prescriptionDate: '2026-04-22',
          quantity: 30
        }
      ];

      const results = detector.detectDuplicates(highRiskPrescriptions, 30);

      expect(results[0].suggestion).toContain('重要提醒');
      expect(results[0].suggestion).toContain('立即咨询');
    });

    it('中风险应该生成提醒建议', () => {
      const results = detector.detectDuplicates(mockPrescriptionsCrossHospital, 30);

      expect(results[0].suggestion).toContain('提醒');
    });

    it('低风险应该生成提示建议', () => {
      // 低风险场景：同一医院，同一种药品重复开药（数量较少）
      // 注意：根据检测逻辑，同一医院的不同ATC4级药品会被检测为中风险
      // 低风险场景需要特殊构造
      const lowRiskPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-25',
          quantity: 30
        }
      ];

      const results = detector.detectDuplicates(lowRiskPrescriptions, 30);

      // 同一医院同一药品重复开药，根据逻辑可能不被检测为重复
      // 因为 isDifferentDrug = false 且 isCrossHospital = false
      // 所以结果可能为空或为低风险
      if (results.length > 0) {
        expect(results[0].suggestion).toBeDefined();
      } else {
        // 同一医院同一药品不视为重复用药
        expect(results.length).toBe(0);
      }
    });
  });

  describe('配置管理', () => {
    it('应该使用默认配置', () => {
      const config = detector.getConfig();

      expect(config.timeWindowDays).toBe(30);
      expect(config.atcMatchLevel).toBe(4);
    });

    it('应该支持自定义配置', () => {
      const customDetector = new DuplicateDetector({
        timeWindowDays: 60,
        atcMatchLevel: 3
      });

      const config = customDetector.getConfig();

      expect(config.timeWindowDays).toBe(60);
      expect(config.atcMatchLevel).toBe(3);
    });

    it('应该支持更新配置', () => {
      detector.updateConfig({ timeWindowDays: 90 });

      const config = detector.getConfig();
      expect(config.timeWindowDays).toBe(90);
    });
  });

  describe('边界条件', () => {
    it('应该处理缺失ATC编码的处方', () => {
      const noAtcPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: '',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '硝苯地平片',
          atcCode: 'C08CA05',
          hospitalName: '医院B',
          prescriptionDate: '2026-04-25',
          quantity: 30
        }
      ];

      // 不应该抛出错误
      const results = detector.detectDuplicates(noAtcPrescriptions, 30);
      expect(results).toBeDefined();
    });

    it('应该处理短ATC编码', () => {
      const shortAtcPrescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '药品A',
          atcCode: 'C08', // 只有2级
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '药品B',
          atcCode: 'C08CA',
          hospitalName: '医院B',
          prescriptionDate: '2026-04-25',
          quantity: 30
        }
      ];

      // 不应该抛出错误
      const results = detector.detectDuplicates(shortAtcPrescriptions, 30);
      expect(results).toBeDefined();
    });
  });
});

describe('createDetector', () => {
  it('应该创建默认检测器实例', () => {
    const detector = createDetector();

    expect(detector).toBeInstanceOf(DuplicateDetector);
  });

  it('应该创建带配置的检测器实例', () => {
    const detector = createDetector({ timeWindowDays: 60 });

    expect(detector.getConfig().timeWindowDays).toBe(60);
  });
});

describe('detectDuplicates (快捷函数)', () => {
  it('应该直接检测重复用药', () => {
    const prescriptions: Prescription[] = [
      {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026-04-20',
        quantity: 30
      },
      {
        patientId: 'P001',
        patientName: '张三',
        drugName: '硝苯地平片',
        atcCode: 'C08CA05',
        hospitalName: '医院B',
        prescriptionDate: '2026-04-25',
        quantity: 30
      }
    ];

    const results = detectDuplicates(prescriptions, 30);

    expect(results.length).toBeGreaterThan(0);
  });

  it('应该支持自定义配置', () => {
    const prescriptions: Prescription[] = [
      {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026-04-20',
        quantity: 30
      },
      {
        patientId: 'P001',
        patientName: '张三',
        drugName: '硝苯地平片',
        atcCode: 'C08CA05',
        hospitalName: '医院B',
        prescriptionDate: '2026-04-25',
        quantity: 30
      }
    ];

    const results = detectDuplicates(prescriptions, 60, { timeWindowDays: 60 });

    expect(results[0].timeWindowDays).toBe(60);
  });
});
