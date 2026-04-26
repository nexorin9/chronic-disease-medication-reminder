/**
 * 批量处理模块
 * 支持批量处理多个患者的处方数据
 */

import * as path from 'path';
import * as fs from 'fs';
import { Prescription, DuplicateResult, RiskLevel } from '../types';

/**
 * 批量处理配置接口
 */
export interface BatchConfig {
  /** 输入目录路径 */
  inputDir: string;
  /** 输出目录路径 */
  outputDir: string;
  /** 时间窗口（天数） */
  timeWindowDays: number;
  /** ATC匹配层级 */
  atcLevel: number;
  /** 是否显示详细输出 */
  verbose: boolean;
  /** 并发处理数量 */
  concurrency: number;
}

/**
 * 批量处理结果接口
 */
export interface BatchResult {
  /** 处理的文件总数 */
  totalFiles: number;
  /** 成功处理的文件数 */
  successFiles: number;
  /** 失败的文件数 */
  failedFiles: number;
  /** 总处方数 */
  totalPrescriptions: number;
  /** 总患者数 */
  totalPatients: number;
  /** 检测到重复用药的患者数 */
  detectedPatients: number;
  /** 风险等级分布 */
  riskDistribution: {
    high: number;
    medium: number;
    low: number;
  };
  /** 处理时间（毫秒） */
  processingTime: number;
  /** 各文件处理结果 */
  fileResults: FileBatchResult[];
  /** 错误信息列表 */
  errors: BatchError[];
}

/**
 * 单文件批量处理结果接口
 */
export interface FileBatchResult {
  /** 文件路径 */
  filePath: string;
  /** 文件名 */
  fileName: string;
  /** 是否成功 */
  success: boolean;
  /** 处方数量 */
  prescriptionCount: number;
  /** 患者数量 */
  patientCount: number;
  /** 检测结果数量 */
  detectionCount: number;
  /** 风险等级分布 */
  riskDistribution: {
    high: number;
    medium: number;
    low: number;
  };
  /** 处理时间（毫秒） */
  processingTime: number;
  /** 错误信息 */
  error?: string;
}

/**
 * 批量处理错误接口
 */
export interface BatchError {
  /** 文件路径 */
  filePath: string;
  /** 错误信息 */
  message: string;
  /** 错误时间 */
  timestamp: Date;
}

/**
 * 批量处理报告接口
 */
export interface BatchReport {
  /** 报告生成时间 */
  generatedAt: Date;
  /** 批量处理配置 */
  config: BatchConfig;
  /** 批量处理结果 */
  result: BatchResult;
  /** 摘要文本 */
  summary: string;
}

/**
 * 默认批量处理配置
 */
export const DEFAULT_BATCH_CONFIG: Partial<BatchConfig> = {
  timeWindowDays: 30,
  atcLevel: 4,
  verbose: false,
  concurrency: 4
};

/**
 * 批量处理器类
 */
export class BatchProcessor {
  private config: BatchConfig;

  constructor(config: BatchConfig) {
    this.config = { ...DEFAULT_BATCH_CONFIG, ...config } as BatchConfig;
  }

  /**
   * 获取目录下所有处方数据文件
   */
  getDataFiles(inputDir: string): string[] {
    const files: string[] = [];

    if (!fs.existsSync(inputDir)) {
      throw new Error(`输入目录不存在: ${inputDir}`);
    }

    const entries = fs.readdirSync(inputDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(inputDir, entry.name);

      if (entry.isDirectory()) {
        // 递归处理子目录
        files.push(...this.getDataFiles(fullPath));
      } else if (entry.isFile()) {
        // 只处理 JSON 和 CSV 文件
        const ext = path.extname(entry.name).toLowerCase();
        if (ext === '.json' || ext === '.csv') {
          files.push(fullPath);
        }
      }
    }

    return files;
  }

  /**
   * 处理单个文件
   */
  async processFile(
    filePath: string,
    detectFn: (prescriptions: Prescription[], timeWindow: number) => DuplicateResult[],
    loadFn: (filePath: string) => Prescription[],
    getPatientIdsFn: (prescriptions: Prescription[]) => string[]
  ): Promise<FileBatchResult> {
    const startTime = Date.now();
    const fileName = path.basename(filePath);

    try {
      // 加载处方数据
      const prescriptions = loadFn(filePath);
      const patientIds = getPatientIdsFn(prescriptions);

      // 执行检测
      const results = detectFn(prescriptions, this.config.timeWindowDays);

      // 统计风险等级分布
      const riskDistribution = {
        high: results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length,
        medium: results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length,
        low: results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length
      };

      return {
        filePath,
        fileName,
        success: true,
        prescriptionCount: prescriptions.length,
        patientCount: patientIds.length,
        detectionCount: results.length,
        riskDistribution,
        processingTime: Date.now() - startTime
      };
    } catch (error) {
      return {
        filePath,
        fileName,
        success: false,
        prescriptionCount: 0,
        patientCount: 0,
        detectionCount: 0,
        riskDistribution: { high: 0, medium: 0, low: 0 },
        processingTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * 执行批量处理
   */
  async process(
    detectFn: (prescriptions: Prescription[], timeWindow: number) => DuplicateResult[],
    loadFn: (filePath: string) => Prescription[],
    getPatientIdsFn: (prescriptions: Prescription[]) => string[],
    progressCallback?: (current: number, total: number, fileName: string) => void
  ): Promise<BatchResult> {
    const startTime = Date.now();

    // 获取所有数据文件
    const files = this.getDataFiles(this.config.inputDir);

    if (files.length === 0) {
      throw new Error(`输入目录中没有找到处方数据文件: ${this.config.inputDir}`);
    }

    // 初始化结果
    const result: BatchResult = {
      totalFiles: files.length,
      successFiles: 0,
      failedFiles: 0,
      totalPrescriptions: 0,
      totalPatients: 0,
      detectedPatients: 0,
      riskDistribution: { high: 0, medium: 0, low: 0 },
      processingTime: 0,
      fileResults: [],
      errors: []
    };

    // 处理每个文件
    for (let i = 0; i < files.length; i++) {
      const filePath = files[i];
      const fileName = path.basename(filePath);

      // 调用进度回调
      if (progressCallback) {
        progressCallback(i + 1, files.length, fileName);
      }

      // 处理文件
      const fileResult = await this.processFile(filePath, detectFn, loadFn, getPatientIdsFn);
      result.fileResults.push(fileResult);

      // 更新统计
      if (fileResult.success) {
        result.successFiles++;
        result.totalPrescriptions += fileResult.prescriptionCount;
        result.totalPatients += fileResult.patientCount;
        result.detectedPatients += fileResult.detectionCount;
        result.riskDistribution.high += fileResult.riskDistribution.high;
        result.riskDistribution.medium += fileResult.riskDistribution.medium;
        result.riskDistribution.low += fileResult.riskDistribution.low;
      } else {
        result.failedFiles++;
        result.errors.push({
          filePath,
          message: fileResult.error || '未知错误',
          timestamp: new Date()
        });
      }
    }

    result.processingTime = Date.now() - startTime;
    return result;
  }

  /**
   * 生成批量处理报告
   */
  generateReport(result: BatchResult): BatchReport {
    const summary = this.generateSummary(result);

    return {
      generatedAt: new Date(),
      config: this.config,
      result,
      summary
    };
  }

  /**
   * 生成摘要文本
   */
  generateSummary(result: BatchResult): string {
    const lines: string[] = [];

    lines.push('=== 批量处理报告 ===');
    lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`);
    lines.push('');
    lines.push('处理统计:');
    lines.push(`  总文件数: ${result.totalFiles}`);
    lines.push(`  成功处理: ${result.successFiles}`);
    lines.push(`  处理失败: ${result.failedFiles}`);
    lines.push(`  总处方数: ${result.totalPrescriptions}`);
    lines.push(`  总患者数: ${result.totalPatients}`);
    lines.push(`  检测到重复用药: ${result.detectedPatients} 位患者`);
    lines.push('');
    lines.push('风险等级分布:');
    lines.push(`  高风险: ${result.riskDistribution.high}`);
    lines.push(`  中风险: ${result.riskDistribution.medium}`);
    lines.push(`  低风险: ${result.riskDistribution.low}`);
    lines.push('');
    lines.push(`处理时间: ${result.processingTime} 毫秒`);

    if (result.errors.length > 0) {
      lines.push('');
      lines.push('错误列表:');
      for (const error of result.errors) {
        lines.push(`  - ${error.filePath}: ${error.message}`);
      }
    }

    return lines.join('\n');
  }

  /**
   * 保存报告到文件
   */
  saveReport(report: BatchReport, outputPath: string): void {
    const content = JSON.stringify(report, null, 2);
    fs.writeFileSync(outputPath, content, 'utf-8');
  }

  /**
   * 保存报告为文本格式
   */
  saveReportAsText(report: BatchReport, outputPath: string): void {
    const lines: string[] = [];

    lines.push(report.summary);
    lines.push('');
    lines.push('--- 各文件处理详情 ---');
    lines.push('');

    for (const fileResult of report.result.fileResults) {
      lines.push(`文件: ${fileResult.fileName}`);
      lines.push(`  状态: ${fileResult.success ? '成功' : '失败'}`);
      lines.push(`  处方数: ${fileResult.prescriptionCount}`);
      lines.push(`  患者数: ${fileResult.patientCount}`);
      lines.push(`  检测结果: ${fileResult.detectionCount}`);
      lines.push(`  风险分布: 高=${fileResult.riskDistribution.high}, 中=${fileResult.riskDistribution.medium}, 低=${fileResult.riskDistribution.low}`);
      lines.push(`  处理时间: ${fileResult.processingTime}ms`);
      if (fileResult.error) {
        lines.push(`  错误: ${fileResult.error}`);
      }
      lines.push('');
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }

  /**
   * 保存报告为CSV格式
   */
  saveReportAsCsv(report: BatchReport, outputPath: string): void {
    const lines: string[] = [];

    // 表头
    lines.push('文件名,状态,处方数,患者数,检测结果,高风险,中风险,低风险,处理时间(ms),错误');

    // 数据行
    for (const fileResult of report.result.fileResults) {
      const row = [
        fileResult.fileName,
        fileResult.success ? '成功' : '失败',
        fileResult.prescriptionCount,
        fileResult.patientCount,
        fileResult.detectionCount,
        fileResult.riskDistribution.high,
        fileResult.riskDistribution.medium,
        fileResult.riskDistribution.low,
        fileResult.processingTime,
        fileResult.error || ''
      ];
      lines.push(row.join(','));
    }

    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
  }
}

/**
 * 创建批量处理器实例
 */
export function createBatchProcessor(config: BatchConfig): BatchProcessor {
  return new BatchProcessor(config);
}

/**
 * 快捷函数：批量处理目录下所有处方数据
 */
export async function batchProcessDirectory(
  inputDir: string,
  outputDir: string,
  detectFn: (prescriptions: Prescription[], timeWindow: number) => DuplicateResult[],
  loadFn: (filePath: string) => Prescription[],
  getPatientIdsFn: (prescriptions: Prescription[]) => string[],
  options?: Partial<BatchConfig>,
  progressCallback?: (current: number, total: number, fileName: string) => void
): Promise<BatchResult> {
  const config: BatchConfig = {
    inputDir,
    outputDir,
    timeWindowDays: options?.timeWindowDays || 30,
    atcLevel: options?.atcLevel || 4,
    verbose: options?.verbose || false,
    concurrency: options?.concurrency || 4
  };

  const processor = new BatchProcessor(config);
  return processor.process(detectFn, loadFn, getPatientIdsFn, progressCallback);
}
