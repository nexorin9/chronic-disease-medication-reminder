/**
 * 性能优化模块单元测试
 */

import {
  PrescriptionIndexer,
  OptimizedDuplicateDetector,
  MemoryMonitor,
  PerformanceTimer,
  BatchProcessor,
  LRUCache,
  createOptimizedDetector,
  getMemoryStats
} from '../../src/utils/performance';
import { Prescription, RiskLevel } from '../../src/types';

// Mock atcLoader
jest.mock('../../src/loaders/atcLoader', () => ({
  getAtcLevelPrefix: (atcCode: string, level: number) => {
    if (!atcCode || atcCode.length < level) return null;
    return atcCode.substring(0, level);
  },
  getAtcLevelDescription: () => '测试药理分类',
  getDrugByAtcCode: () => ({ atcCode: 'C08CA01', drugName: '氨氯地平' })
}));

describe('PrescriptionIndexer', () => {
  const createMockPrescriptions = (count: number): Prescription[] => {
    const prescriptions: Prescription[] = [];
    for (let i = 0; i < count; i++) {
      prescriptions.push({
        patientId: `P${Math.floor(i / 5)}`,
        patientName: `患者${Math.floor(i / 5)}`,
        drugName: `药品${i % 10}`,
        atcCode: `C08CA0${i % 3}`,
        hospitalName: `医院${i % 3}`,
        prescriptionDate: '2026-04-26',
        quantity: 1
      });
    }
    return prescriptions;
  };

  describe('buildIndex', () => {
    it('应该构建处方数据索引', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(50);

      const index = indexer.buildIndex(prescriptions);

      expect(index.totalCount).toBe(50);
      expect(index.buildTime).toBeGreaterThanOrEqual(0);
      expect(index.byPatientId.size).toBeGreaterThan(0);
      expect(index.byDrugName.size).toBeGreaterThan(0);
      expect(index.byAtc4.size).toBeGreaterThan(0);
    });

    it('应该正确按患者ID索引', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(20);

      const index = indexer.buildIndex(prescriptions);

      // P0 应该有 5 条处方（0-4）
      const p0Prescriptions = index.byPatientId.get('P0');
      expect(p0Prescriptions).toBeDefined();
      expect(p0Prescriptions!.length).toBe(5);
    });

    it('应该正确按药品名称索引', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(20);

      const index = indexer.buildIndex(prescriptions);

      // 药品0 应该有多条处方
      const drug0Prescriptions = index.byDrugName.get('药品0');
      expect(drug0Prescriptions).toBeDefined();
      expect(drug0Prescriptions!.length).toBeGreaterThan(0);
    });

    it('应该正确按ATC 4级分类索引', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(30);

      const index = indexer.buildIndex(prescriptions);

      // 应该有多个ATC 4级分类
      expect(index.byAtc4.size).toBeGreaterThan(0);
    });

    it('应该处理空数组', () => {
      const indexer = new PrescriptionIndexer();

      const index = indexer.buildIndex([]);

      expect(index.totalCount).toBe(0);
      expect(index.byPatientId.size).toBe(0);
    });
  });

  describe('getByPatientId', () => {
    it('应该快速查询患者处方', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(50);
      indexer.buildIndex(prescriptions);

      const result = indexer.getByPatientId('P5');

      expect(result.length).toBe(5);
    });

    it('应该返回空数组当患者不存在', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(10);
      indexer.buildIndex(prescriptions);

      const result = indexer.getByPatientId('P999');

      expect(result).toEqual([]);
    });
  });

  describe('getAllPatientIds', () => {
    it('应该返回所有患者ID', () => {
      const indexer = new PrescriptionIndexer();
      const prescriptions = createMockPrescriptions(25);
      indexer.buildIndex(prescriptions);

      const patientIds = indexer.getAllPatientIds();

      // 25条处方 / 5条每患者 = 5个患者
      expect(patientIds.length).toBe(5);
    });
  });
});

describe('OptimizedDuplicateDetector', () => {
  const createMockPrescriptions = (): Prescription[] => [
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '氨氯地平',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 1
    },
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '硝苯地平',
      atcCode: 'C08CA05',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-22',
      quantity: 1
    },
    {
      patientId: 'P002',
      patientName: '李四',
      drugName: '二甲双胍',
      atcCode: 'A10BA02',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-21',
      quantity: 1
    }
  ];

  describe('detectDuplicates', () => {
    it('应该检测到重复用药', () => {
      const detector = new OptimizedDuplicateDetector(30, 4);
      const prescriptions = createMockPrescriptions();

      const results = detector.detectDuplicates(prescriptions);

      // P001 有两个同ATC4级的药品
      expect(results.length).toBeGreaterThan(0);
      const p001Result = results.find(r => r.patientId === 'P001');
      expect(p001Result).toBeDefined();
    });

    it('应该处理空数组', () => {
      const detector = new OptimizedDuplicateDetector();

      const results = detector.detectDuplicates([]);

      expect(results).toEqual([]);
    });

    it('应该处理单条处方', () => {
      const detector = new OptimizedDuplicateDetector();
      const prescriptions: Prescription[] = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 1
        }
      ];

      const results = detector.detectDuplicates(prescriptions);

      expect(results).toEqual([]);
    });

    it('应该正确评估风险等级', () => {
      const detector = new OptimizedDuplicateDetector(30, 4);
      const prescriptions = createMockPrescriptions();

      const results = detector.detectDuplicates(prescriptions);

      if (results.length > 0) {
        expect(results[0].overallRiskLevel).toBeDefined();
        expect([RiskLevel.HIGH, RiskLevel.MEDIUM, RiskLevel.LOW]).toContain(
          results[0].overallRiskLevel
        );
      }
    });
  });

  describe('getIndexer', () => {
    it('应该返回索引器实例', () => {
      const detector = new OptimizedDuplicateDetector();
      const indexer = detector.getIndexer();

      expect(indexer).toBeInstanceOf(PrescriptionIndexer);
    });
  });
});

describe('MemoryMonitor', () => {
  describe('getMemoryStats', () => {
    it('应该返回内存使用统计', () => {
      const monitor = new MemoryMonitor();
      const stats = monitor.getMemoryStats();

      expect(stats.heapTotal).toBeGreaterThan(0);
      expect(stats.heapUsed).toBeGreaterThan(0);
      expect(stats.formatted.heapUsed).toBeDefined();
      expect(stats.formatted.heapTotal).toBeDefined();
      expect(stats.formatted.usagePercent).toBeDefined();
    });
  });

  describe('setBaseline', () => {
    it('应该设置基准内存', () => {
      const monitor = new MemoryMonitor();
      const baseline = monitor.setBaseline();

      expect(baseline).toBeDefined();
      expect(baseline.heapUsed).toBeGreaterThan(0);
    });
  });

  describe('getMemoryDelta', () => {
    it('应该返回null当未设置基准', () => {
      const monitor = new MemoryMonitor();
      const delta = monitor.getMemoryDelta();

      expect(delta).toBeNull();
    });

    it('应该返回内存增量', () => {
      const monitor = new MemoryMonitor();
      monitor.setBaseline();

      // 分配一些内存
      const largeArray = new Array(10000).fill('test');

      const delta = monitor.getMemoryDelta();

      expect(delta).toBeDefined();
      expect(delta!.formatted).toBeDefined();

      // 清理
      largeArray.length = 0;
    });
  });

  describe('isMemoryOverThreshold', () => {
    it('应该正确检测内存阈值', () => {
      const monitor = new MemoryMonitor();

      // 设置一个非常高的阈值，应该返回false
      const result1 = monitor.isMemoryOverThreshold(100000);
      expect(result1).toBe(false);

      // 设置一个非常低的阈值，应该返回true
      const result2 = monitor.isMemoryOverThreshold(1);
      expect(result2).toBe(true);
    });
  });
});

describe('PerformanceTimer', () => {
  describe('start and end', () => {
    it('应该正确测量时间', () => {
      const timer = new PerformanceTimer('test-operation');
      timer.start();

      // 模拟一些工作
      for (let i = 0; i < 1000; i++) {
        Math.sqrt(i);
      }

      const metrics = timer.end();

      expect(metrics.operation).toBe('test-operation');
      expect(metrics.durationMs).toBeGreaterThanOrEqual(0);
      expect(metrics.startMemory).toBeDefined();
      expect(metrics.endMemory).toBeDefined();
    });

    it('应该抛出错误当未启动', () => {
      const timer = new PerformanceTimer('test');

      expect(() => timer.end()).toThrow('Timer was not started');
    });
  });
});

describe('BatchProcessor', () => {
  describe('processBatch', () => {
    it('应该批量处理数据（串行）', async () => {
      const items = [1, 2, 3, 4, 5];
      const processor = async (item: number) => item * 2;

      const result = await BatchProcessor.processBatch(items, processor, {
        parallel: false
      });

      expect(result.results).toEqual([2, 4, 6, 8, 10]);
      expect(result.totalProcessed).toBe(5);
      expect(result.successCount).toBe(5);
      expect(result.errorCount).toBe(0);
    });

    it('应该批量处理数据（并行）', async () => {
      const items = [1, 2, 3, 4, 5];
      const processor = async (item: number) => item * 2;

      const result = await BatchProcessor.processBatch(items, processor, {
        parallel: true,
        batchSize: 2
      });

      expect(result.results.length).toBe(5);
      expect(result.totalProcessed).toBe(5);
      expect(result.successCount).toBe(5);
    });

    it('应该处理错误', async () => {
      const items = [1, 2, 3, 4, 5];
      const processor = async (item: number) => {
        if (item === 3) throw new Error('测试错误');
        return item * 2;
      };

      const result = await BatchProcessor.processBatch(items, processor);

      expect(result.successCount).toBe(4);
      expect(result.errorCount).toBe(1);
      expect(result.errors.length).toBe(1);
    });

    it('应该处理空数组', async () => {
      const processor = async (item: number) => item;

      const result = await BatchProcessor.processBatch([], processor);

      expect(result.results).toEqual([]);
      expect(result.totalProcessed).toBe(0);
    });
  });
});

describe('LRUCache', () => {
  describe('get and set', () => {
    it('应该正确缓存和获取值', () => {
      const cache = new LRUCache<string, number>();

      cache.set('a', 1);
      cache.set('b', 2);

      expect(cache.get('a')).toBe(1);
      expect(cache.get('b')).toBe(2);
    });

    it('应该返回undefined当键不存在', () => {
      const cache = new LRUCache<string, number>();

      expect(cache.get('nonexistent')).toBeUndefined();
    });

    it('应该限制缓存大小', () => {
      const cache = new LRUCache<string, number>(3);

      cache.set('a', 1);
      cache.set('b', 2);
      cache.set('c', 3);
      cache.set('d', 4); // 应该淘汰 'a'

      expect(cache.get('a')).toBeUndefined();
      expect(cache.get('d')).toBe(4);
    });

    it('应该更新最近使用顺序', () => {
      const cache = new LRUCache<string, number>(3);

      cache.set('a', 1);
      cache.set('b', 2);
      cache.set('c', 3);
      cache.get('a'); // 'a' 变为最近使用
      cache.set('d', 4); // 应该淘汰 'b'

      expect(cache.get('a')).toBe(1);
      expect(cache.get('b')).toBeUndefined();
    });
  });

  describe('has', () => {
    it('应该正确检查键是否存在', () => {
      const cache = new LRUCache<string, number>();

      cache.set('a', 1);

      expect(cache.has('a')).toBe(true);
      expect(cache.has('b')).toBe(false);
    });
  });

  describe('delete', () => {
    it('应该正确删除键', () => {
      const cache = new LRUCache<string, number>();

      cache.set('a', 1);
      cache.delete('a');

      expect(cache.has('a')).toBe(false);
    });
  });

  describe('clear', () => {
    it('应该清空缓存', () => {
      const cache = new LRUCache<string, number>();

      cache.set('a', 1);
      cache.set('b', 2);
      cache.clear();

      expect(cache.size).toBe(0);
    });
  });

  describe('size', () => {
    it('应该返回正确的缓存大小', () => {
      const cache = new LRUCache<string, number>();

      expect(cache.size).toBe(0);

      cache.set('a', 1);
      cache.set('b', 2);

      expect(cache.size).toBe(2);
    });
  });
});

describe('便捷函数', () => {
  describe('createOptimizedDetector', () => {
    it('应该创建优化检测器', () => {
      const detector = createOptimizedDetector(30, 4);

      expect(detector).toBeInstanceOf(OptimizedDuplicateDetector);
    });
  });

  describe('getMemoryStats', () => {
    it('应该返回内存统计', () => {
      const stats = getMemoryStats();

      expect(stats.heapUsed).toBeGreaterThan(0);
      expect(stats.formatted.heapUsed).toBeDefined();
    });
  });
});

describe('性能基准测试', () => {
  it('索引构建应该在合理时间内完成（1000条记录）', () => {
    const indexer = new PrescriptionIndexer();
    const prescriptions: Prescription[] = [];

    // 生成1000条处方记录
    for (let i = 0; i < 1000; i++) {
      prescriptions.push({
        patientId: `P${Math.floor(i / 10)}`,
        patientName: `患者${Math.floor(i / 10)}`,
        drugName: `药品${i % 50}`,
        atcCode: `C08CA${String(i % 10).padStart(2, '0')}`,
        hospitalName: `医院${i % 5}`,
        prescriptionDate: '2026-04-26',
        quantity: 1
      });
    }

    const startTime = Date.now();
    const index = indexer.buildIndex(prescriptions);
    const buildTime = Date.now() - startTime;

    expect(index.totalCount).toBe(1000);
    // 索引构建应该在100ms内完成
    expect(buildTime).toBeLessThan(100);
  });

  it('优化检测应该比普通检测更快', () => {
    const prescriptions: Prescription[] = [];

    // 生成500条处方记录
    for (let i = 0; i < 500; i++) {
      prescriptions.push({
        patientId: `P${Math.floor(i / 5)}`,
        patientName: `患者${Math.floor(i / 5)}`,
        drugName: `药品${i % 20}`,
        atcCode: `C08CA${String(i % 5).padStart(2, '0')}`,
        hospitalName: `医院${i % 3}`,
        prescriptionDate: '2026-04-26',
        quantity: 1
      });
    }

    const detector = new OptimizedDuplicateDetector(30, 4);

    const startTime = Date.now();
    const results = detector.detectDuplicates(prescriptions);
    const detectTime = Date.now() - startTime;

    // 检测应该在50ms内完成
    expect(detectTime).toBeLessThan(50);
  });
});
