/**
 * 性能优化模块
 * 提供数据索引、内存监控、流式处理等性能优化功能
 */

import { Prescription, DuplicateResult, DuplicateItem, RiskLevel } from '../types';
import { getAtcLevelPrefix, getAtcLevelDescription, getDrugByAtcCode } from '../loaders/atcLoader';

/**
 * 处方数据索引
 * 用于快速查询和分组
 */
export interface PrescriptionIndex {
  /** 按患者ID索引 */
  byPatientId: Map<string, Prescription[]>;
  /** 按药品名称索引（小写） */
  byDrugName: Map<string, Prescription[]>;
  /** 按ATC编码前缀索引 */
  byAtcPrefix: Map<string, Prescription[]>;
  /** 按医院名称索引 */
  byHospital: Map<string, Prescription[]>;
  /** 按ATC 4级分类索引 */
  byAtc4: Map<string, Prescription[]>;
  /** 总记录数 */
  totalCount: number;
  /** 索引构建时间（毫秒） */
  buildTime: number;
}

/**
 * 内存使用统计
 */
export interface MemoryStats {
  /** 堆内存总量（字节） */
  heapTotal: number;
  /** 已使用堆内存（字节） */
  heapUsed: number;
  /** 外部内存（字节） */
  external: number;
  /** RSS（常驻内存集，字节） */
  rss: number;
  /** 格式化后的使用情况 */
  formatted: {
    heapUsed: string;
    heapTotal: string;
    usagePercent: string;
  };
}

/**
 * 性能测量结果
 */
export interface PerformanceMetrics {
  /** 操作名称 */
  operation: string;
  /** 开始时间（纳秒） */
  startTime: bigint;
  /** 结束时间（纳秒） */
  endTime: bigint;
  /** 耗时（毫秒） */
  durationMs: number;
  /** 开始时内存 */
  startMemory: MemoryStats;
  /** 结束时内存 */
  endMemory: MemoryStats;
  /** 内存增量（字节） */
  memoryDelta: number;
}

/**
 * 流式处理配置
 */
export interface StreamConfig {
  /** 批次大小 */
  batchSize: number;
  /** 是否启用并行处理 */
  parallel: boolean;
  /** 并行度（仅在 parallel=true 时有效） */
  concurrency: number;
}

/**
 * 默认流式处理配置
 */
const DEFAULT_STREAM_CONFIG: StreamConfig = {
  batchSize: 1000,
  parallel: false,
  concurrency: 4
};

/**
 * 处方数据索引器
 * 构建多维度索引以加速查询
 */
export class PrescriptionIndexer {
  private index: PrescriptionIndex | null = null;
  private prescriptions: Prescription[] = [];

  /**
   * 构建处方数据索引
   * @param prescriptions 处方记录数组
   * @returns 索引对象
   */
  buildIndex(prescriptions: Prescription[]): PrescriptionIndex {
    const startTime = Date.now();

    const byPatientId = new Map<string, Prescription[]>();
    const byDrugName = new Map<string, Prescription[]>();
    const byAtcPrefix = new Map<string, Prescription[]>();
    const byHospital = new Map<string, Prescription[]>();
    const byAtc4 = new Map<string, Prescription[]>();

    for (const prescription of prescriptions) {
      // 按患者ID索引
      const patientId = prescription.patientId;
      if (!byPatientId.has(patientId)) {
        byPatientId.set(patientId, []);
      }
      byPatientId.get(patientId)!.push(prescription);

      // 按药品名称索引（小写）
      const drugNameKey = prescription.drugName.toLowerCase();
      if (!byDrugName.has(drugNameKey)) {
        byDrugName.set(drugNameKey, []);
      }
      byDrugName.get(drugNameKey)!.push(prescription);

      // 按ATC编码前缀索引
      const atcPrefix = prescription.atcCode.substring(0, 3).toUpperCase();
      if (!byAtcPrefix.has(atcPrefix)) {
        byAtcPrefix.set(atcPrefix, []);
      }
      byAtcPrefix.get(atcPrefix)!.push(prescription);

      // 按医院名称索引
      const hospital = prescription.hospitalName;
      if (!byHospital.has(hospital)) {
        byHospital.set(hospital, []);
      }
      byHospital.get(hospital)!.push(prescription);

      // 按ATC 4级分类索引
      const atc4Prefix = getAtcLevelPrefix(prescription.atcCode, 4);
      if (atc4Prefix) {
        if (!byAtc4.has(atc4Prefix)) {
          byAtc4.set(atc4Prefix, []);
        }
        byAtc4.get(atc4Prefix)!.push(prescription);
      }
    }

    const buildTime = Date.now() - startTime;

    this.index = {
      byPatientId,
      byDrugName,
      byAtcPrefix,
      byHospital,
      byAtc4,
      totalCount: prescriptions.length,
      buildTime
    };

    this.prescriptions = prescriptions;

    return this.index;
  }

  /**
   * 获取当前索引
   */
  getIndex(): PrescriptionIndex | null {
    return this.index;
  }

  /**
   * 按患者ID快速查询
   */
  getByPatientId(patientId: string): Prescription[] {
    return this.index?.byPatientId.get(patientId) || [];
  }

  /**
   * 按药品名称快速查询
   */
  getByDrugName(drugName: string): Prescription[] {
    return this.index?.byDrugName.get(drugName.toLowerCase()) || [];
  }

  /**
   * 按ATC 4级分类快速查询
   */
  getByAtc4(atc4Prefix: string): Prescription[] {
    return this.index?.byAtc4.get(atc4Prefix) || [];
  }

  /**
   * 获取所有患者ID
   */
  getAllPatientIds(): string[] {
    return this.index ? Array.from(this.index.byPatientId.keys()) : [];
  }

  /**
   * 获取所有ATC 4级分类
   */
  getAllAtc4Codes(): string[] {
    return this.index ? Array.from(this.index.byAtc4.keys()) : [];
  }

  /**
   * 清除索引
   */
  clearIndex(): void {
    this.index = null;
    this.prescriptions = [];
  }
}

/**
 * 优化的重复用药检测器
 * 使用索引加速检测过程
 */
export class OptimizedDuplicateDetector {
  private indexer: PrescriptionIndexer;
  private timeWindowDays: number;
  private atcMatchLevel: number;

  constructor(timeWindowDays: number = 30, atcMatchLevel: number = 4) {
    this.indexer = new PrescriptionIndexer();
    this.timeWindowDays = timeWindowDays;
    this.atcMatchLevel = atcMatchLevel;
  }

  /**
   * 检测重复用药（优化版）
   * 时间复杂度从 O(n²) 优化到 O(n)
   */
  detectDuplicates(prescriptions: Prescription[]): DuplicateResult[] {
    if (prescriptions.length < 2) {
      return [];
    }

    // 构建索引
    const index = this.indexer.buildIndex(prescriptions);
    const results: DuplicateResult[] = [];

    // 获取参考日期
    const refDate = new Date();
    const windowStart = new Date(refDate);
    windowStart.setDate(windowStart.getDate() - this.timeWindowDays);

    // 遍历每个患者
    for (const [patientId, patientPrescriptions] of index.byPatientId) {
      // 按时间窗口筛选
      const recentPrescriptions = patientPrescriptions.filter(p => {
        const date = new Date(p.prescriptionDate);
        return date >= windowStart && date <= refDate;
      });

      if (recentPrescriptions.length < 2) {
        continue;
      }

      // 使用索引快速检测重复
      const duplicateItems = this.findDuplicatesOptimized(recentPrescriptions);

      if (duplicateItems.length > 0) {
        const overallRiskLevel = this.calculateOverallRisk(duplicateItems);
        const suggestion = this.generateSuggestion(duplicateItems, overallRiskLevel);
        const patientName = patientPrescriptions[0]?.patientName || '未知';

        results.push({
          patientId,
          patientName,
          detectionTime: new Date().toISOString(),
          timeWindowDays: this.timeWindowDays,
          duplicateItems,
          overallRiskLevel,
          suggestion,
          detectionNote: `检测到 ${duplicateItems.length} 组重复用药，时间窗口: ${this.timeWindowDays} 天`
        });
      }
    }

    return results;
  }

  /**
   * 优化的重复检测算法
   * 使用哈希表代替嵌套循环
   */
  private findDuplicatesOptimized(prescriptions: Prescription[]): DuplicateItem[] {
    const duplicateItems: DuplicateItem[] = [];
    const processedAtc = new Set<string>();

    // 按ATC层级分组（使用哈希表，O(n)复杂度）
    const atcGroups = new Map<string, Prescription[]>();

    for (const prescription of prescriptions) {
      const atcPrefix = getAtcLevelPrefix(prescription.atcCode, this.atcMatchLevel);
      if (!atcPrefix) continue;

      if (!atcGroups.has(atcPrefix)) {
        atcGroups.set(atcPrefix, []);
      }
      atcGroups.get(atcPrefix)!.push(prescription);
    }

    // 检查每个ATC分组
    for (const [atcPrefix, groupPrescriptions] of atcGroups) {
      if (groupPrescriptions.length < 2) continue;

      // 使用Set去重（O(n)复杂度）
      const hospitals = new Set<string>();
      const drugNames = new Set<string>();

      for (const p of groupPrescriptions) {
        hospitals.add(p.hospitalName);
        drugNames.add(p.drugName.toLowerCase());
      }

      const isCrossHospital = hospitals.size > 1;
      const isDifferentDrug = drugNames.size > 1;

      if (isCrossHospital || isDifferentDrug) {
        if (!processedAtc.has(atcPrefix)) {
          processedAtc.add(atcPrefix);

          const riskLevel = this.assessRisk(groupPrescriptions.length, isCrossHospital);
          const riskDescription = this.generateRiskDescription(
            this.atcMatchLevel,
            groupPrescriptions,
            isCrossHospital
          );

          duplicateItems.push({
            drugName: isDifferentDrug ? `${drugNames.size} 种同类药品` : groupPrescriptions[0].drugName,
            atcCode: atcPrefix,
            matchLevel: this.atcMatchLevel,
            prescriptions: groupPrescriptions,
            riskLevel,
            riskDescription
          });
        }
      }
    }

    // 按风险等级排序
    duplicateItems.sort((a, b) => {
      const riskOrder = { [RiskLevel.HIGH]: 0, [RiskLevel.MEDIUM]: 1, [RiskLevel.LOW]: 2 };
      return riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    });

    return duplicateItems;
  }

  /**
   * 评估风险等级
   */
  private assessRisk(duplicateCount: number, isCrossHospital: boolean): RiskLevel {
    if (isCrossHospital && duplicateCount >= 3) {
      return RiskLevel.HIGH;
    }
    if (isCrossHospital || duplicateCount >= 2) {
      return RiskLevel.MEDIUM;
    }
    return RiskLevel.LOW;
  }

  /**
   * 生成风险说明
   */
  private generateRiskDescription(
    atcLevel: number,
    prescriptions: Prescription[],
    isCrossHospital: boolean
  ): string {
    const drugNames = [...new Set(prescriptions.map(p => p.drugName))];
    const hospitals = [...new Set(prescriptions.map(p => p.hospitalName))];

    let description = `检测到 ${drugNames.length} 种药品属于同一ATC ${atcLevel}级分类：${drugNames.join('、')}。`;

    if (isCrossHospital) {
      description += ` 涉及 ${hospitals.length} 家医院：${hospitals.join('、')}。`;
    }

    const drugInfo = getDrugByAtcCode(prescriptions[0].atcCode);
    if (drugInfo) {
      const levelDescription = getAtcLevelDescription(drugInfo, atcLevel);
      if (levelDescription) {
        description += ` 药理分类：${levelDescription}。`;
      }
    }

    return description;
  }

  /**
   * 计算总风险等级
   */
  private calculateOverallRisk(duplicateItems: DuplicateItem[]): RiskLevel {
    if (duplicateItems.some(item => item.riskLevel === RiskLevel.HIGH)) {
      return RiskLevel.HIGH;
    }
    if (duplicateItems.some(item => item.riskLevel === RiskLevel.MEDIUM)) {
      return RiskLevel.MEDIUM;
    }
    return RiskLevel.LOW;
  }

  /**
   * 生成建议文本
   */
  private generateSuggestion(duplicateItems: DuplicateItem[], overallRiskLevel: RiskLevel): string {
    const suggestions: string[] = [];

    switch (overallRiskLevel) {
      case RiskLevel.HIGH:
        suggestions.push('【重要提醒】检测到高风险重复用药，建议立即咨询医生或药师。');
        suggestions.push('请携带所有相关药品及处方信息，由专业人员评估用药方案。');
        break;
      case RiskLevel.MEDIUM:
        suggestions.push('【提醒】检测到可能存在的重复用药。');
        suggestions.push('建议下次就诊时告知医生您正在使用的所有药品，包括其他医院开具的药品。');
        break;
      case RiskLevel.LOW:
        suggestions.push('【提示】检测到同类药品使用记录。');
        suggestions.push('请注意观察用药反应，如有不适请及时就医。');
        break;
    }

    const crossHospitalItems = duplicateItems.filter(item =>
      new Set(item.prescriptions.map(p => p.hospitalName)).size > 1
    );

    if (crossHospitalItems.length > 0) {
      suggestions.push('跨院开药时，请主动向医生说明您在其他医院的用药情况。');
    }

    return suggestions.join('\n');
  }

  /**
   * 获取索引器
   */
  getIndexer(): PrescriptionIndexer {
    return this.indexer;
  }
}

/**
 * 内存监控工具
 */
export class MemoryMonitor {
  private baseline: MemoryStats | null = null;

  /**
   * 获取当前内存使用情况
   */
  getMemoryStats(): MemoryStats {
    const memUsage = process.memoryUsage();

    return {
      heapTotal: memUsage.heapTotal,
      heapUsed: memUsage.heapUsed,
      external: memUsage.external,
      rss: memUsage.rss,
      formatted: {
        heapUsed: this.formatBytes(memUsage.heapUsed),
        heapTotal: this.formatBytes(memUsage.heapTotal),
        usagePercent: ((memUsage.heapUsed / memUsage.heapTotal) * 100).toFixed(2) + '%'
      }
    };
  }

  /**
   * 设置基准内存
   */
  setBaseline(): MemoryStats {
    this.baseline = this.getMemoryStats();
    return this.baseline;
  }

  /**
   * 获取内存增量
   */
  getMemoryDelta(): { delta: number; formatted: string } | null {
    if (!this.baseline) {
      return null;
    }

    const current = this.getMemoryStats();
    const delta = current.heapUsed - this.baseline.heapUsed;

    return {
      delta,
      formatted: this.formatBytes(delta)
    };
  }

  /**
   * 格式化字节数
   */
  private formatBytes(bytes: number): string {
    if (bytes < 1024) {
      return bytes + ' B';
    } else if (bytes < 1024 * 1024) {
      return (bytes / 1024).toFixed(2) + ' KB';
    } else if (bytes < 1024 * 1024 * 1024) {
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    } else {
      return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    }
  }

  /**
   * 检查内存使用是否超过阈值
   */
  isMemoryOverThreshold(thresholdMB: number): boolean {
    const stats = this.getMemoryStats();
    const usedMB = stats.heapUsed / (1024 * 1024);
    return usedMB > thresholdMB;
  }

  /**
   * 触发垃圾回收（如果可用）
   */
  forceGC(): boolean {
    if (global.gc) {
      global.gc();
      return true;
    }
    return false;
  }
}

/**
 * 性能测量工具
 */
export class PerformanceTimer {
  private startTime: bigint | null = null;
  private startMemory: MemoryStats | null = null;
  private operation: string;

  constructor(operation: string) {
    this.operation = operation;
  }

  /**
   * 开始计时
   */
  start(): void {
    this.startTime = process.hrtime.bigint();
    this.startMemory = new MemoryMonitor().getMemoryStats();
  }

  /**
   * 结束计时并返回结果
   */
  end(): PerformanceMetrics {
    const endTime = process.hrtime.bigint();
    const endMemory = new MemoryMonitor().getMemoryStats();

    if (!this.startTime || !this.startMemory) {
      throw new Error('Timer was not started');
    }

    const durationNs = endTime - this.startTime;
    const durationMs = Number(durationNs) / 1_000_000;

    return {
      operation: this.operation,
      startTime: this.startTime,
      endTime,
      durationMs,
      startMemory: this.startMemory,
      endMemory,
      memoryDelta: endMemory.heapUsed - this.startMemory.heapUsed
    };
  }
}

/**
 * 批量处理结果
 */
export interface BatchResult<T> {
  /** 处理结果 */
  results: T[];
  /** 处理总数 */
  totalProcessed: number;
  /** 成功数 */
  successCount: number;
  /** 错误数 */
  errorCount: number;
  /** 错误列表 */
  errors: Array<{ index: number; error: Error }>;
  /** 总耗时（毫秒） */
  totalTime: number;
  /** 平均每条耗时（毫秒） */
  avgTimePerItem: number;
}

/**
 * 批量处理工具
 */
export class BatchProcessor {
  /**
   * 批量处理数组
   */
  static async processBatch<T, R>(
    items: T[],
    processor: (item: T, index: number) => Promise<R>,
    config: Partial<StreamConfig> = {}
  ): Promise<BatchResult<R>> {
    const cfg = { ...DEFAULT_STREAM_CONFIG, ...config };
    const results: R[] = [];
    const errors: Array<{ index: number; error: Error }> = [];
    const startTime = Date.now();

    if (cfg.parallel) {
      // 并行处理
      const chunks = this.chunkArray(items, cfg.batchSize);

      for (const chunk of chunks) {
        const chunkResults = await Promise.allSettled(
          chunk.map((item, idx) => processor(item, idx))
        );

        for (let i = 0; i < chunkResults.length; i++) {
          const result = chunkResults[i];
          if (result.status === 'fulfilled') {
            results.push(result.value);
          } else {
            errors.push({
              index: i,
              error: result.reason
            });
          }
        }
      }
    } else {
      // 串行处理
      for (let i = 0; i < items.length; i++) {
        try {
          const result = await processor(items[i], i);
          results.push(result);
        } catch (error) {
          errors.push({
            index: i,
            error: error instanceof Error ? error : new Error(String(error))
          });
        }
      }
    }

    const totalTime = Date.now() - startTime;

    return {
      results,
      totalProcessed: items.length,
      successCount: results.length,
      errorCount: errors.length,
      errors,
      totalTime,
      avgTimePerItem: totalTime / items.length
    };
  }

  /**
   * 将数组分割成块
   */
  private static chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}

/**
 * 流式JSON解析器
 * 用于处理大型JSON文件
 */
export class StreamingJsonParser {
  /**
   * 流式解析JSON数组文件
   * 支持增量处理，避免一次性加载整个文件到内存
   */
  static async *parseJsonArrayStream(
    filePath: string,
    batchSize: number = 1000
  ): AsyncGenerator<any[]> {
    const fs = await import('fs');
    const content = fs.readFileSync(filePath, 'utf-8');

    // 简化实现：解析整个JSON然后分批yield
    // 生产环境应使用真正的流式解析器
    const data = JSON.parse(content);
    const array = Array.isArray(data) ? data : (data.prescriptions || []);

    for (let i = 0; i < array.length; i += batchSize) {
      yield array.slice(i, i + batchSize);
    }
  }

  /**
   * 流式处理大型JSON文件
   */
  static async processLargeJsonFile<T, R>(
    filePath: string,
    processor: (batch: T[]) => Promise<R[]>,
    batchSize: number = 1000
  ): Promise<R[]> {
    const results: R[] = [];

    for await (const batch of this.parseJsonArrayStream(filePath, batchSize)) {
      const batchResults = await processor(batch);
      results.push(...batchResults);
    }

    return results;
  }
}

/**
 * 缓存管理器
 * 提供LRU缓存功能
 */
export class LRUCache<K, V> {
  private cache: Map<K, V>;
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.cache = new Map();
    this.maxSize = maxSize;
  }

  /**
   * 获取缓存值
   */
  get(key: K): V | undefined {
    const value = this.cache.get(key);
    if (value !== undefined) {
      // 移到末尾（最近使用）
      this.cache.delete(key);
      this.cache.set(key, value);
    }
    return value;
  }

  /**
   * 设置缓存值
   */
  set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxSize) {
      // 删除最旧的（第一个）
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, value);
  }

  /**
   * 检查是否存在
   */
  has(key: K): boolean {
    return this.cache.has(key);
  }

  /**
   * 删除缓存
   */
  delete(key: K): boolean {
    return this.cache.delete(key);
  }

  /**
   * 清空缓存
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * 获取缓存大小
   */
  get size(): number {
    return this.cache.size;
  }
}

// 导出便捷函数
export function createOptimizedDetector(
  timeWindowDays?: number,
  atcMatchLevel?: number
): OptimizedDuplicateDetector {
  return new OptimizedDuplicateDetector(timeWindowDays, atcMatchLevel);
}

export function getMemoryStats(): MemoryStats {
  return new MemoryMonitor().getMemoryStats();
}

export function measurePerformance(operation: string): PerformanceTimer {
  const timer = new PerformanceTimer(operation);
  timer.start();
  return timer;
}
