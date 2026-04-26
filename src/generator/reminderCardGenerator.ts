/**
 * 提醒卡内容生成器模块
 * 生成提醒卡的完整内容结构
 */

import {
  DuplicateResult,
  DuplicateItem,
  ReminderCard,
  ReminderDrugItem,
  RiskLevel
} from '../types';
import { generateSuggestion, generateBriefSuggestion } from '../detector/suggestionGenerator';
import { renderTemplateFile } from './templateEngine';

/**
 * 提醒卡生成配置
 */
interface ReminderCardConfig {
  /** 检测机构名称 */
  detectionSource?: string;
  /** 自定义免责声明 */
  customDisclaimer?: string;
  /** 是否包含详细建议 */
  includeDetailedSuggestion: boolean;
  /** 日期格式 */
  dateFormat: 'YYYY-MM-DD' | 'YYYY/MM/DD' | 'MM-DD';
}

/**
 * 默认配置
 */
const DEFAULT_CARD_CONFIG: ReminderCardConfig = {
  includeDetailedSuggestion: true,
  dateFormat: 'YYYY-MM-DD'
};

/**
 * 默认免责声明
 */
const DEFAULT_DISCLAIMER = `本提醒卡由系统自动生成，仅供参考，不构成医疗建议。
检测结果基于处方数据的ATC分类分析，可能存在误差。
如有疑问或需要调整用药方案，请务必咨询专业医生或药师。
请勿自行停药或调整剂量，以免影响治疗效果或产生不良反应。`;

/**
 * 生成提醒卡
 * @param results 重复用药检测结果数组（同一患者）
 * @param config 配置选项
 * @returns 提醒卡对象
 */
export function generateReminderCard(
  results: DuplicateResult[],
  config: Partial<ReminderCardConfig> = {}
): ReminderCard | null {
  if (!results || results.length === 0) {
    return null;
  }

  const cfg = { ...DEFAULT_CARD_CONFIG, ...config };

  // 合并同一患者的所有检测结果
  const patientId = results[0].patientId;
  const patientName = results[0].patientName;

  // 验证所有结果属于同一患者
  const allSamePatient = results.every(r => r.patientId === patientId);
  if (!allSamePatient) {
    throw new Error('所有检测结果必须属于同一患者');
  }

  // 合并所有重复用药项
  const allDuplicateItems: ReminderDrugItem[] = [];
  for (const result of results) {
    const items = convertToReminderDrugItems(result.duplicateItems, cfg.dateFormat);
    allDuplicateItems.push(...items);
  }

  // 去重（基于药品名称+医院+日期）
  const uniqueItems = deduplicateDrugItems(allDuplicateItems);

  // 计算总风险等级
  const overallRiskLevel = calculateOverallRiskLevel(results);

  // 生成建议文本
  const suggestion = cfg.includeDetailedSuggestion
    ? generateDetailedSuggestion(results, overallRiskLevel)
    : generateBriefSuggestion(mergeResults(results));

  // 生成免责声明
  const disclaimer = cfg.customDisclaimer || DEFAULT_DISCLAIMER;

  // 获取时间窗口（取最大值）
  const timeWindowDays = Math.max(...results.map(r => r.timeWindowDays));

  return {
    patientName,
    patientId,
    reminderDate: formatDate(new Date(), cfg.dateFormat),
    timeWindowDays,
    duplicateItems: uniqueItems,
    overallRiskLevel,
    suggestion,
    disclaimer,
    detectionSource: cfg.detectionSource
  };
}

/**
 * 为单个检测结果生成提醒卡
 * @param result 单个重复用药检测结果
 * @param config 配置选项
 * @returns 提醒卡对象
 */
export function generateReminderCardFromResult(
  result: DuplicateResult,
  config: Partial<ReminderCardConfig> = {}
): ReminderCard | null {
  return generateReminderCard([result], config);
}

/**
 * 批量生成提醒卡（按患者分组）
 * @param results 重复用药检测结果数组
 * @param config 配置选项
 * @returns 提醒卡数组
 */
export function generateReminderCards(
  results: DuplicateResult[],
  config: Partial<ReminderCardConfig> = {}
): ReminderCard[] {
  // 按患者分组
  const patientGroups = new Map<string, DuplicateResult[]>();

  for (const result of results) {
    const patientId = result.patientId;
    if (!patientGroups.has(patientId)) {
      patientGroups.set(patientId, []);
    }
    patientGroups.get(patientId)!.push(result);
  }

  // 为每个患者生成提醒卡
  const cards: ReminderCard[] = [];

  for (const [, patientResults] of patientGroups) {
    const card = generateReminderCard(patientResults, config);
    if (card) {
      cards.push(card);
    }
  }

  return cards;
}

/**
 * 将重复用药项转换为提醒卡药品项
 * @param duplicateItems 重复用药项数组
 * @param dateFormat 日期格式
 * @returns 提醒卡药品项数组
 */
function convertToReminderDrugItems(
  duplicateItems: DuplicateItem[],
  dateFormat: ReminderCardConfig['dateFormat']
): ReminderDrugItem[] {
  const items: ReminderDrugItem[] = [];

  for (const duplicate of duplicateItems) {
    // 为每个处方创建一个药品项
    for (const prescription of duplicate.prescriptions) {
      items.push({
        drugName: prescription.drugName,
        hospitalName: prescription.hospitalName,
        prescriptionDate: formatDate(prescription.prescriptionDate, dateFormat),
        riskLevel: duplicate.riskLevel,
        riskDescription: duplicate.riskDescription
      });
    }
  }

  return items;
}

/**
 * 去重药品项
 * @param items 药品项数组
 * @returns 去重后的药品项数组
 */
function deduplicateDrugItems(items: ReminderDrugItem[]): ReminderDrugItem[] {
  const seen = new Set<string>();
  const unique: ReminderDrugItem[] = [];

  for (const item of items) {
    const key = `${item.drugName.toLowerCase()}_${item.hospitalName}_${item.prescriptionDate}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }

  // 按风险等级和日期排序
  unique.sort((a, b) => {
    // 高风险在前
    const riskOrder = { [RiskLevel.HIGH]: 0, [RiskLevel.MEDIUM]: 1, [RiskLevel.LOW]: 2 };
    const riskDiff = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    if (riskDiff !== 0) return riskDiff;

    // 日期降序（最近的在前）
    return b.prescriptionDate.localeCompare(a.prescriptionDate);
  });

  return unique;
}

/**
 * 计算总风险等级
 * @param results 检测结果数组
 * @returns 总风险等级
 */
function calculateOverallRiskLevel(results: DuplicateResult[]): RiskLevel {
  // 如果任一结果为高风险，则总风险为高
  if (results.some(r => r.overallRiskLevel === RiskLevel.HIGH)) {
    return RiskLevel.HIGH;
  }

  // 如果任一结果为中风险，则总风险为中
  if (results.some(r => r.overallRiskLevel === RiskLevel.MEDIUM)) {
    return RiskLevel.MEDIUM;
  }

  return RiskLevel.LOW;
}

/**
 * 生成详细建议
 * @param results 检测结果数组
 * @param overallRiskLevel 总风险等级
 * @returns 详细建议文本
 */
function generateDetailedSuggestion(
  results: DuplicateResult[],
  overallRiskLevel: RiskLevel
): string {
  const mergedResult = mergeResults(results);
  return generateSuggestion(mergedResult);
}

/**
 * 合并多个检测结果
 * @param results 检测结果数组
 * @returns 合并后的检测结果
 */
function mergeResults(results: DuplicateResult[]): DuplicateResult {
  if (results.length === 1) {
    return results[0];
  }

  // 合并所有重复用药项
  const allItems: DuplicateItem[] = [];
  for (const result of results) {
    allItems.push(...result.duplicateItems);
  }

  // 去重（基于ATC编码）
  const seenAtc = new Set<string>();
  const uniqueItems: DuplicateItem[] = [];

  for (const item of allItems) {
    if (!seenAtc.has(item.atcCode)) {
      seenAtc.add(item.atcCode);
      uniqueItems.push(item);
    }
  }

  // 计算总风险等级
  const overallRiskLevel = calculateOverallRiskLevel(results);

  // 获取时间窗口（取最大值）
  const timeWindowDays = Math.max(...results.map(r => r.timeWindowDays));

  return {
    patientId: results[0].patientId,
    patientName: results[0].patientName,
    detectionTime: new Date().toISOString(),
    timeWindowDays,
    duplicateItems: uniqueItems,
    overallRiskLevel,
    suggestion: '',
    detectionNote: `合并 ${results.length} 次检测结果`
  };
}

/**
 * 格式化日期
 * @param date 日期对象或字符串
 * @param format 格式
 * @returns 格式化后的日期字符串
 */
function formatDate(
  date: Date | string,
  format: ReminderCardConfig['dateFormat']
): string {
  let d: Date;

  if (typeof date === 'string') {
    // 尝试解析日期字符串
    d = new Date(date);
    if (isNaN(d.getTime())) {
      // 如果解析失败，返回原始字符串
      return date;
    }
  } else {
    d = date;
  }

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  switch (format) {
    case 'YYYY/MM/DD':
      return `${year}/${month}/${day}`;
    case 'MM-DD':
      return `${month}-${day}`;
    case 'YYYY-MM-DD':
    default:
      return `${year}-${month}-${day}`;
  }
}

/**
 * 格式化提醒卡为文本
 * @param card 提醒卡对象
 * @returns 格式化后的文本
 */
export function formatReminderCardAsText(card: ReminderCard): string {
  const lines: string[] = [];

  // 标题
  lines.push('═'.repeat(50));
  lines.push('        门特慢病跨院重复用药提醒卡');
  lines.push('═'.repeat(50));
  lines.push('');

  // 患者信息
  lines.push(`患者姓名：${card.patientName}`);
  lines.push(`患者编号：${card.patientId}`);
  lines.push(`提醒日期：${card.reminderDate}`);
  lines.push(`检测时间窗口：${card.timeWindowDays} 天`);
  lines.push('');

  // 风险等级
  const riskLabel = getRiskLevelLabel(card.overallRiskLevel);
  lines.push(`【风险等级：${riskLabel}】`);
  lines.push('');

  // 重复用药列表
  if (card.duplicateItems.length > 0) {
    lines.push('─'.repeat(50));
    lines.push('重复用药详情：');
    lines.push('─'.repeat(50));

    // 按风险等级分组显示
    const highRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.HIGH);
    const mediumRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.MEDIUM);
    const lowRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.LOW);

    if (highRisk.length > 0) {
      lines.push('');
      lines.push('【高风险项】');
      for (const item of highRisk) {
        lines.push(`  • ${item.drugName}`);
        lines.push(`    医院：${item.hospitalName}`);
        lines.push(`    日期：${item.prescriptionDate}`);
        if (item.riskDescription) {
          lines.push(`    说明：${item.riskDescription}`);
        }
      }
    }

    if (mediumRisk.length > 0) {
      lines.push('');
      lines.push('【中风险项】');
      for (const item of mediumRisk) {
        lines.push(`  • ${item.drugName}`);
        lines.push(`    医院：${item.hospitalName}`);
        lines.push(`    日期：${item.prescriptionDate}`);
      }
    }

    if (lowRisk.length > 0) {
      lines.push('');
      lines.push('【低风险项】');
      for (const item of lowRisk) {
        lines.push(`  • ${item.drugName} - ${item.hospitalName} (${item.prescriptionDate})`);
      }
    }
  }

  lines.push('');

  // 建议
  lines.push('─'.repeat(50));
  lines.push('建议：');
  lines.push('─'.repeat(50));
  lines.push(card.suggestion);
  lines.push('');

  // 免责声明
  lines.push('─'.repeat(50));
  lines.push('免责声明：');
  lines.push('─'.repeat(50));
  lines.push(card.disclaimer);
  lines.push('');

  // 检测机构
  if (card.detectionSource) {
    lines.push(`检测机构：${card.detectionSource}`);
  }

  lines.push('═'.repeat(50));

  return lines.join('\n');
}

/**
 * 格式化提醒卡为JSON字符串
 * @param card 提醒卡对象
 * @returns JSON字符串
 */
export function formatReminderCardAsJson(card: ReminderCard): string {
  return JSON.stringify(card, null, 2);
}

/**
 * 获取风险等级标签
 * @param level 风险等级
 * @returns 风险等级标签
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
 * 验证提醒卡数据完整性
 * @param card 提醒卡对象
 * @returns 验证结果
 */
export function validateReminderCard(card: ReminderCard): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!card.patientName) {
    errors.push('缺少患者姓名');
  }

  if (!card.patientId) {
    errors.push('缺少患者编号');
  }

  if (!card.reminderDate) {
    errors.push('缺少提醒日期');
  }

  if (!card.disclaimer) {
    errors.push('缺少免责声明');
  }

  if (!card.suggestion) {
    errors.push('缺少建议文本');
  }

  if (!card.duplicateItems || card.duplicateItems.length === 0) {
    errors.push('缺少重复用药项');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 获取提醒卡摘要
 * @param card 提醒卡对象
 * @returns 摘要文本
 */
export function getReminderCardSummary(card: ReminderCard): string {
  const riskLabel = getRiskLevelLabel(card.overallRiskLevel);
  const itemCount = card.duplicateItems.length;

  // 统计跨院情况
  const hospitals = new Set(card.duplicateItems.map(i => i.hospitalName));
  const isCrossHospital = hospitals.size > 1;

  let summary = `${card.patientName}：检测到 ${itemCount} 项重复用药，风险等级：${riskLabel}`;

  if (isCrossHospital) {
    summary += `，涉及 ${hospitals.size} 家医院`;
  }

  return summary;
}

/**
 * 使用模板引擎渲染提醒卡
 * @param card 提醒卡对象
 * @param templatePath 模板文件路径（可选，默认使用内置模板）
 * @returns 渲染后的文本
 */
export function renderReminderCardWithTemplate(
  card: ReminderCard,
  templatePath?: string
): string {
  // 默认模板路径
  const defaultTemplatePath = templatePath || 'templates/reminder-card-template.txt';

  // 准备模板数据
  const templateData = {
    patientName: card.patientName,
    patientId: card.patientId,
    reminderDate: card.reminderDate,
    timeWindowDays: card.timeWindowDays,
    riskLevelLabel: getRiskLevelLabel(card.overallRiskLevel),
    suggestion: card.suggestion,
    disclaimer: card.disclaimer,
    detectionSource: card.detectionSource || '',
    // 为循环准备数据，添加风险等级标记
    duplicateItems: card.duplicateItems.map(item => ({
      drugName: item.drugName,
      hospitalName: item.hospitalName,
      prescriptionDate: item.prescriptionDate,
      riskLevel: item.riskLevel,
      riskDescription: item.riskDescription || '',
      isHighRisk: item.riskLevel === RiskLevel.HIGH,
      isMediumRisk: item.riskLevel === RiskLevel.MEDIUM,
      isLowRisk: item.riskLevel === RiskLevel.LOW
    }))
  };

  try {
    return renderTemplateFile(defaultTemplatePath, templateData);
  } catch (error) {
    // 如果模板文件不存在，回退到默认格式化
    console.warn(`模板文件加载失败，使用默认格式化: ${error}`);
    return formatReminderCardAsText(card);
  }
}
