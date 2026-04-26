/**
 * 数据导出模块
 * 支持将检测结果导出为 Excel、CSV、JSON 格式
 */

import * as XLSX from 'xlsx';
import * as fs from 'fs';
import * as path from 'path';
import { DuplicateResult, ReminderCard, RiskLevel, Prescription } from '../types';

/**
 * 导出格式类型
 */
export type ExportFormat = 'xlsx' | 'csv' | 'json';

/**
 * 导出配置接口
 */
export interface DataExportConfig {
  /** 输出目录 */
  outputDir: string;
  /** 文件名前缀 */
  filePrefix?: string;
  /** 是否包含详细信息 */
  includeDetails?: boolean;
  /** 是否按患者分sheet（仅Excel） */
  splitByPatient?: boolean;
  /** 日期格式 */
  dateFormat?: string;
}

/**
 * 导出结果接口
 */
export interface ExportResult {
  /** 是否成功 */
  success: boolean;
  /** 输出文件路径 */
  filePath?: string;
  /** 错误信息 */
  error?: string;
  /** 导出记录数 */
  recordCount?: number;
}

/**
 * 批量导出结果接口
 */
export interface BatchExportResult {
  /** 成功数量 */
  successCount: number;
  /** 失败数量 */
  failCount: number;
  /** 导出文件列表 */
  files: ExportResult[];
}

/**
 * 默认导出配置
 */
const DEFAULT_EXPORT_CONFIG: Partial<DataExportConfig> = {
  filePrefix: 'export',
  includeDetails: true,
  splitByPatient: false,
  dateFormat: 'YYYY-MM-DD'
};

/**
 * 导出检测结果为 Excel 格式
 * @param results 检测结果数组
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportResultsToExcel(
  results: DuplicateResult[],
  config: DataExportConfig
): ExportResult {
  try {
    const cfg = { ...DEFAULT_EXPORT_CONFIG, ...config };
    const workbook = XLSX.utils.book_new();

    // 创建汇总表
    const summaryData = createSummarySheet(results);
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summarySheet, '检测汇总');

    // 创建详细表
    if (cfg.includeDetails) {
      const detailData = createDetailSheet(results);
      const detailSheet = XLSX.utils.aoa_to_sheet(detailData);
      XLSX.utils.book_append_sheet(workbook, detailSheet, '重复用药详情');
    }

    // 按患者分sheet
    if (cfg.splitByPatient && results.length > 0) {
      for (const result of results) {
        const patientSheetName = sanitizeSheetName(result.patientName, result.patientId);
        const patientData = createPatientDetailSheet(result);
        const patientSheet = XLSX.utils.aoa_to_sheet(patientData);
        XLSX.utils.book_append_sheet(workbook, patientSheet, patientSheetName);
      }
    }

    // 写入文件
    const fileName = `${cfg.filePrefix}_${formatDate(new Date())}.xlsx`;
    const filePath = path.join(cfg.outputDir, fileName);

    // 确保输出目录存在
    if (!fs.existsSync(cfg.outputDir)) {
      fs.mkdirSync(cfg.outputDir, { recursive: true });
    }

    XLSX.writeFile(workbook, filePath);

    return {
      success: true,
      filePath,
      recordCount: results.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败'
    };
  }
}

/**
 * 导出检测结果为 CSV 格式
 * @param results 检测结果数组
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportResultsToCsv(
  results: DuplicateResult[],
  config: DataExportConfig
): ExportResult {
  try {
    const cfg = { ...DEFAULT_EXPORT_CONFIG, ...config };
    const csvData = createDetailSheet(results);
    const csvContent = csvData.map(row => row.join(',')).join('\n');

    const fileName = `${cfg.filePrefix}_${formatDate(new Date())}.csv`;
    const filePath = path.join(cfg.outputDir, fileName);

    // 确保输出目录存在
    if (!fs.existsSync(cfg.outputDir)) {
      fs.mkdirSync(cfg.outputDir, { recursive: true });
    }

    // 添加 BOM 以支持中文
    fs.writeFileSync(filePath, '﻿' + csvContent, 'utf-8');

    return {
      success: true,
      filePath,
      recordCount: results.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败'
    };
  }
}

/**
 * 导出检测结果为 JSON 格式
 * @param results 检测结果数组
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportResultsToJson(
  results: DuplicateResult[],
  config: DataExportConfig
): ExportResult {
  try {
    const cfg = { ...DEFAULT_EXPORT_CONFIG, ...config };

    const exportData = {
      exportTime: new Date().toISOString(),
      totalCount: results.length,
      summary: {
        highRiskCount: results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length,
        mediumRiskCount: results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length,
        lowRiskCount: results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length
      },
      results: results
    };

    const fileName = `${cfg.filePrefix}_${formatDate(new Date())}.json`;
    const filePath = path.join(cfg.outputDir, fileName);

    // 确保输出目录存在
    if (!fs.existsSync(cfg.outputDir)) {
      fs.mkdirSync(cfg.outputDir, { recursive: true });
    }

    fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2), 'utf-8');

    return {
      success: true,
      filePath,
      recordCount: results.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败'
    };
  }
}

/**
 * 导出提醒卡为 Excel 格式
 * @param cards 提醒卡数组
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportCardsToExcel(
  cards: ReminderCard[],
  config: DataExportConfig
): ExportResult {
  try {
    const cfg = { ...DEFAULT_EXPORT_CONFIG, ...config };
    const workbook = XLSX.utils.book_new();

    // 创建汇总表
    const summaryData = createCardSummarySheet(cards);
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summarySheet, '提醒卡汇总');

    // 创建详细表
    const detailData = createCardDetailSheet(cards);
    const detailSheet = XLSX.utils.aoa_to_sheet(detailData);
    XLSX.utils.book_append_sheet(workbook, detailSheet, '重复用药详情');

    // 写入文件
    const fileName = `${cfg.filePrefix}_cards_${formatDate(new Date())}.xlsx`;
    const filePath = path.join(cfg.outputDir, fileName);

    if (!fs.existsSync(cfg.outputDir)) {
      fs.mkdirSync(cfg.outputDir, { recursive: true });
    }

    XLSX.writeFile(workbook, filePath);

    return {
      success: true,
      filePath,
      recordCount: cards.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败'
    };
  }
}

/**
 * 导出处方数据为 Excel 格式
 * @param prescriptions 处方数据数组
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportPrescriptionsToExcel(
  prescriptions: Prescription[],
  config: DataExportConfig
): ExportResult {
  try {
    const cfg = { ...DEFAULT_EXPORT_CONFIG, ...config };

    const data = [
      ['患者ID', '患者姓名', '药品名称', 'ATC编码', '医院', '日期', '数量', '规格', '用法用量', '科室', '医生', '诊断']
    ];

    for (const p of prescriptions) {
      data.push([
        p.patientId,
        p.patientName,
        p.drugName,
        p.atcCode,
        p.hospitalName,
        p.prescriptionDate,
        String(p.quantity),
        p.specification || '',
        p.dosage || '',
        p.department || '',
        p.doctorName || '',
        p.diagnosis || ''
      ]);
    }

    const worksheet = XLSX.utils.aoa_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '处方数据');

    const fileName = `${cfg.filePrefix}_prescriptions_${formatDate(new Date())}.xlsx`;
    const filePath = path.join(cfg.outputDir, fileName);

    if (!fs.existsSync(cfg.outputDir)) {
      fs.mkdirSync(cfg.outputDir, { recursive: true });
    }

    XLSX.writeFile(workbook, filePath);

    return {
      success: true,
      filePath,
      recordCount: prescriptions.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : '导出失败'
    };
  }
}

/**
 * 通用导出函数
 * @param data 数据（检测结果或提醒卡）
 * @param format 导出格式
 * @param config 导出配置
 * @returns 导出结果
 */
export function exportData(
  data: DuplicateResult[] | ReminderCard[],
  format: ExportFormat,
  config: DataExportConfig
): ExportResult {
  // 判断数据类型
  const isDuplicateResult = (d: any): d is DuplicateResult[] =>
    d.length > 0 && 'detectionTime' in d[0];

  switch (format) {
    case 'xlsx':
      if (isDuplicateResult(data)) {
        return exportResultsToExcel(data, config);
      }
      return exportCardsToExcel(data as ReminderCard[], config);
    case 'csv':
      if (isDuplicateResult(data)) {
        return exportResultsToCsv(data, config);
      }
      // 提醒卡转CSV
      const csvContent = createCardDetailSheet(data as ReminderCard[])
        .map(row => row.join(','))
        .join('\n');
      const csvPath = path.join(config.outputDir, `${config.filePrefix || 'export'}_${formatDate(new Date())}.csv`);
      if (!fs.existsSync(config.outputDir)) {
        fs.mkdirSync(config.outputDir, { recursive: true });
      }
      fs.writeFileSync(csvPath, '﻿' + csvContent, 'utf-8');
      return { success: true, filePath: csvPath, recordCount: data.length };
    case 'json':
      if (isDuplicateResult(data)) {
        return exportResultsToJson(data, config);
      }
      // 提醒卡转JSON
      const jsonPath = path.join(config.outputDir, `${config.filePrefix || 'export'}_cards_${formatDate(new Date())}.json`);
      if (!fs.existsSync(config.outputDir)) {
        fs.mkdirSync(config.outputDir, { recursive: true });
      }
      fs.writeFileSync(jsonPath, JSON.stringify({
        exportTime: new Date().toISOString(),
        totalCount: data.length,
        cards: data
      }, null, 2), 'utf-8');
      return { success: true, filePath: jsonPath, recordCount: data.length };
    default:
      return { success: false, error: `不支持的导出格式: ${format}` };
  }
}

/**
 * 批量导出（支持多种格式）
 * @param data 数据
 * @param formats 格式列表
 * @param config 导出配置
 * @returns 批量导出结果
 */
export function exportMultipleFormats(
  data: DuplicateResult[] | ReminderCard[],
  formats: ExportFormat[],
  config: DataExportConfig
): BatchExportResult {
  const results: ExportResult[] = [];
  let successCount = 0;
  let failCount = 0;

  for (const format of formats) {
    const result = exportData(data, format, config);
    results.push(result);
    if (result.success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  return {
    successCount,
    failCount,
    files: results
  };
}

// ==================== 辅助函数 ====================

/**
 * 创建检测汇总表
 */
function createSummarySheet(results: DuplicateResult[]): string[][] {
  const data: string[][] = [
    ['检测汇总报告'],
    [''],
    ['导出时间', new Date().toLocaleString('zh-CN')],
    ['检测总数', String(results.length)],
    [''],
    ['风险等级分布'],
    ['高风险', String(results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length)],
    ['中风险', String(results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length)],
    ['低风险', String(results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length)],
    [''],
    ['患者编号', '患者姓名', '风险等级', '重复用药项数', '检测时间', '时间窗口(天)']
  ];

  for (const result of results) {
    data.push([
      result.patientId,
      result.patientName,
      getRiskLevelLabel(result.overallRiskLevel),
      String(result.duplicateItems.length),
      result.detectionTime,
      String(result.timeWindowDays)
    ]);
  }

  return data;
}

/**
 * 创建重复用药详情表
 */
function createDetailSheet(results: DuplicateResult[]): string[][] {
  const data: string[][] = [
    ['患者编号', '患者姓名', '药品名称', 'ATC编码', '匹配级别', '风险等级', '风险说明', '历史处方医院', '历史处方日期']
  ];

  for (const result of results) {
    for (const item of result.duplicateItems) {
      const hospitals = item.prescriptions.map(p => p.hospitalName).join('; ');
      const dates = item.prescriptions.map(p => p.prescriptionDate).join('; ');

      data.push([
        result.patientId,
        result.patientName,
        item.drugName,
        item.atcCode,
        `ATC ${item.matchLevel}级`,
        getRiskLevelLabel(item.riskLevel),
        item.riskDescription,
        hospitals,
        dates
      ]);
    }
  }

  return data;
}

/**
 * 创建患者详情表
 */
function createPatientDetailSheet(result: DuplicateResult): string[][] {
  const data: string[][] = [
    ['患者信息'],
    ['患者编号', result.patientId],
    ['患者姓名', result.patientName],
    ['检测时间', result.detectionTime],
    ['时间窗口', `${result.timeWindowDays}天`],
    ['风险等级', getRiskLevelLabel(result.overallRiskLevel)],
    [''],
    ['建议'],
    [result.suggestion],
    [''],
    ['重复用药详情'],
    ['药品名称', 'ATC编码', '匹配级别', '风险等级', '风险说明', '医院', '日期']
  ];

  for (const item of result.duplicateItems) {
    for (const p of item.prescriptions) {
      data.push([
        item.drugName,
        item.atcCode,
        `ATC ${item.matchLevel}级`,
        getRiskLevelLabel(item.riskLevel),
        item.riskDescription,
        p.hospitalName,
        p.prescriptionDate
      ]);
    }
  }

  return data;
}

/**
 * 创建提醒卡汇总表
 */
function createCardSummarySheet(cards: ReminderCard[]): string[][] {
  const data: string[][] = [
    ['提醒卡汇总报告'],
    [''],
    ['导出时间', new Date().toLocaleString('zh-CN')],
    ['提醒卡总数', String(cards.length)],
    [''],
    ['风险等级分布'],
    ['高风险', String(cards.filter(c => c.overallRiskLevel === RiskLevel.HIGH).length)],
    ['中风险', String(cards.filter(c => c.overallRiskLevel === RiskLevel.MEDIUM).length)],
    ['低风险', String(cards.filter(c => c.overallRiskLevel === RiskLevel.LOW).length)],
    [''],
    ['患者编号', '患者姓名', '风险等级', '重复用药项数', '提醒日期', '时间窗口(天)']
  ];

  for (const card of cards) {
    data.push([
      card.patientId,
      card.patientName,
      getRiskLevelLabel(card.overallRiskLevel),
      String(card.duplicateItems.length),
      card.reminderDate,
      String(card.timeWindowDays)
    ]);
  }

  return data;
}

/**
 * 创建提醒卡详情表
 */
function createCardDetailSheet(cards: ReminderCard[]): string[][] {
  const data: string[][] = [
    ['患者编号', '患者姓名', '药品名称', '医院', '日期', '风险等级', '风险说明']
  ];

  for (const card of cards) {
    for (const item of card.duplicateItems) {
      data.push([
        card.patientId,
        card.patientName,
        item.drugName,
        item.hospitalName,
        item.prescriptionDate,
        getRiskLevelLabel(item.riskLevel),
        item.riskDescription
      ]);
    }
  }

  return data;
}

/**
 * 获取风险等级标签
 */
function getRiskLevelLabel(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return '高风险';
    case RiskLevel.MEDIUM:
      return '中风险';
    case RiskLevel.LOW:
      return '低风险';
    default:
      return '未知';
  }
}

/**
 * 格式化日期
 */
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${year}${month}${day}_${hour}${minute}`;
}

/**
 * 清理Sheet名称（Excel限制）
 */
function sanitizeSheetName(patientName: string, patientId: string): string {
  // Excel sheet名称最多31字符，不能包含特殊字符
  let name = `${patientName}_${patientId}`;
  name = name.replace(/[\\\/\?\*\[\]:]/g, '_');
  if (name.length > 31) {
    name = name.substring(0, 31);
  }
  return name;
}
