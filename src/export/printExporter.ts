/**
 * 打印输出模块
 * 生成适合打印的格式化文本输出
 */

import { ReminderCard, RiskLevel, ReminderDrugItem } from '../types';

/**
 * 打印输出配置
 */
export interface PrintExportConfig {
  /** 行宽度（字符数） */
  line_width?: number;
  /** 是否使用颜色（ANSI颜色码） */
  use_color?: boolean;
  /** 是否显示边框 */
  show_border?: boolean;
  /** 是否显示表头 */
  show_header?: boolean;
  /** 缩进字符 */
  indent?: string;
}

/**
 * 默认配置
 */
const DEFAULT_PRINT_CONFIG: Required<PrintExportConfig> = {
  line_width: 80,
  use_color: true,
  show_border: true,
  show_header: true,
  indent: '  '
};

/**
 * ANSI颜色代码
 */
const ANSI_COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  white: '\x1b[37m',
  bg_red: '\x1b[41m',
  bg_green: '\x1b[42m',
  bg_yellow: '\x1b[43m',
  bg_blue: '\x1b[44m'
};

/**
 * 导出提醒卡为可打印文本
 * @param card 提醒卡对象
 * @param config 配置选项
 * @returns 格式化文本
 */
export function exportToPrint(
  card: ReminderCard,
  config: Partial<PrintExportConfig> = {}
): string {
  const cfg = { ...DEFAULT_PRINT_CONFIG, ...config };
  const lines: string[] = [];

  // 绘制顶部边框
  if (cfg.show_border) {
    lines.push(drawBorder('top', cfg.line_width));
  }

  // 绘制标题
  lines.push(...drawTitleSection(card, cfg));

  // 绘制患者信息
  lines.push(...drawPatientInfoSection(card, cfg));

  // 绘制风险等级
  lines.push(...drawRiskSection(card, cfg));

  // 绘制重复用药详情
  lines.push(...drawDuplicateItemsSection(card, cfg));

  // 绘制建议
  lines.push(...drawSuggestionSection(card, cfg));

  // 绘制免责声明
  lines.push(...drawDisclaimerSection(card, cfg));

  // 绘制底部边框
  if (cfg.show_border) {
    lines.push(drawBorder('bottom', cfg.line_width));
  }

  return lines.join('\n');
}

/**
 * 绘制边框
 */
function drawBorder(type: 'top' | 'bottom' | 'separator', width: number): string {
  const char = type === 'separator' ? '-' : '=';
  return char.repeat(width);
}

/**
 * 绘制标题区域
 */
function drawTitleSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const title = '门特慢病跨院重复用药提醒卡';
  const padding = Math.floor((cfg.line_width - getDisplayWidth(title)) / 2);

  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.bold}${ANSI_COLORS.bg_blue}${ANSI_COLORS.white}${' '.repeat(padding)}${title}${' '.repeat(padding)}${ANSI_COLORS.reset}`);
  } else {
    lines.push(`${' '.repeat(padding)}${title}`);
  }

  lines.push('');

  return lines;
}

/**
 * 绘制患者信息区域
 */
function drawPatientInfoSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  lines.push(drawBorder('separator', cfg.line_width));

  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.bold}【患者信息】${ANSI_COLORS.reset}`);
  } else {
    lines.push('【患者信息】');
  }

  lines.push(`${indent}患者姓名：${card.patientName}`);
  lines.push(`${indent}患者编号：${card.patientId}`);
  lines.push(`${indent}提醒日期：${card.reminderDate}`);
  lines.push(`${indent}检测窗口：${card.timeWindowDays} 天`);
  lines.push('');

  return lines;
}

/**
 * 绘制风险等级区域
 */
function drawRiskSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  lines.push(drawBorder('separator', cfg.line_width));

  const riskLabel = getRiskLevelLabel(card.overallRiskLevel);
  const riskDesc = getRiskLevelDescription(card.overallRiskLevel);

  if (cfg.use_color) {
    const color = getRiskLevelAnsiColor(card.overallRiskLevel);
    const bgColor = getRiskLevelAnsiBgColor(card.overallRiskLevel);
    lines.push(`${ANSI_COLORS.bold}${bgColor}${ANSI_COLORS.white} 风险等级：${riskLabel} ${ANSI_COLORS.reset}`);
    lines.push(`${indent}${ANSI_COLORS.gray}${riskDesc}${ANSI_COLORS.reset}`);
  } else {
    lines.push(`风险等级：${riskLabel}`);
    lines.push(`${indent}${riskDesc}`);
  }

  lines.push('');

  return lines;
}

/**
 * 绘制重复用药详情区域
 */
function drawDuplicateItemsSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  lines.push(drawBorder('separator', cfg.line_width));

  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.bold}【重复用药详情】${ANSI_COLORS.reset}`);
  } else {
    lines.push('【重复用药详情】');
  }

  // 按风险等级分组
  const highRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.HIGH);
  const mediumRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.MEDIUM);
  const lowRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.LOW);

  if (highRisk.length > 0) {
    lines.push(...drawRiskGroup('高风险项', highRisk, cfg));
  }

  if (mediumRisk.length > 0) {
    lines.push(...drawRiskGroup('中风险项', mediumRisk, cfg));
  }

  if (lowRisk.length > 0) {
    lines.push(...drawRiskGroup('低风险项', lowRisk, cfg));
  }

  if (card.duplicateItems.length === 0) {
    lines.push(`${indent}暂无重复用药记录`);
  }

  lines.push('');

  return lines;
}

/**
 * 绘制风险分组
 */
function drawRiskGroup(
  label: string,
  items: ReminderDrugItem[],
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  if (cfg.use_color) {
    const color = getRiskLevelAnsiColorByName(label);
    lines.push(`${indent}${ANSI_COLORS.bold}${color}[${label}]${ANSI_COLORS.reset}`);
  } else {
    lines.push(`${indent}[${label}]`);
  }

  // 绘制表格
  lines.push('');

  // 表头
  const header = formatTableRow(['药品名称', '医院', '日期', '风险说明'], cfg);
  lines.push(`${indent}${header}`);

  // 分隔线
  const separator = '-'.repeat(cfg.line_width - indent.length * 2);
  lines.push(`${indent}${separator}`);

  // 数据行
  for (const item of items) {
    const row = formatTableRow([
      item.drugName,
      item.hospitalName,
      item.prescriptionDate,
      item.riskDescription || '-'
    ], cfg);
    lines.push(`${indent}${row}`);
  }

  lines.push('');

  return lines;
}

/**
 * 格式化表格行
 */
function formatTableRow(columns: string[], cfg: Required<PrintExportConfig>): string {
  const colWidths = [20, 18, 12, 24]; // 列宽度分配
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);

  // 调整宽度以适应总行宽
  const scale = (cfg.line_width - 10) / totalWidth;
  const adjustedWidths = colWidths.map(w => Math.floor(w * scale));

  return columns.map((col, i) => {
    const width = adjustedWidths[i] || 15;
    return padString(col, width);
  }).join(' | ');
}

/**
 * 绘制建议区域
 */
function drawSuggestionSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  lines.push(drawBorder('separator', cfg.line_width));

  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.bold}【建议】${ANSI_COLORS.reset}`);
  } else {
    lines.push('【建议】');
  }

  // 分段显示建议
  const suggestions = card.suggestion.split('\n');
  for (const s of suggestions) {
    if (s.trim()) {
      const wrappedLines = wrapText(s.trim(), cfg.line_width - indent.length * 2);
      for (const line of wrappedLines) {
        lines.push(`${indent}${line}`);
      }
    }
  }

  lines.push('');

  return lines;
}

/**
 * 绘制免责声明区域
 */
function drawDisclaimerSection(
  card: ReminderCard,
  cfg: Required<PrintExportConfig>
): string[] {
  const lines: string[] = [];
  const indent = cfg.indent;

  lines.push(drawBorder('separator', cfg.line_width));

  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.gray}${ANSI_COLORS.bold}【免责声明】${ANSI_COLORS.reset}`);
  } else {
    lines.push('【免责声明】');
  }

  const disclaimerLines = wrapText(card.disclaimer, cfg.line_width - indent.length * 2);
  for (const line of disclaimerLines) {
    if (cfg.use_color) {
      lines.push(`${indent}${ANSI_COLORS.gray}${line}${ANSI_COLORS.reset}`);
    } else {
      lines.push(`${indent}${line}`);
    }
  }

  if (card.detectionSource) {
    lines.push(`${indent}检测机构：${card.detectionSource}`);
  }

  lines.push('');

  // 生成时间
  const timestamp = new Date().toLocaleString('zh-CN');
  if (cfg.use_color) {
    lines.push(`${ANSI_COLORS.gray}生成时间：${timestamp}${ANSI_COLORS.reset}`);
  } else {
    lines.push(`生成时间：${timestamp}`);
  }

  return lines;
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
 * 获取风险等级描述
 */
function getRiskLevelDescription(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return '存在明显重复用药风险，建议立即咨询医生处理';
    case RiskLevel.MEDIUM:
      return '存在潜在重复用药风险，建议下次就诊时告知医生';
    case RiskLevel.LOW:
      return '风险较低，建议了解情况，注意观察用药反应';
    default:
      return '';
  }
}

/**
 * 获取风险等级ANSI前景色
 */
function getRiskLevelAnsiColor(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return ANSI_COLORS.red;
    case RiskLevel.MEDIUM:
      return ANSI_COLORS.yellow;
    case RiskLevel.LOW:
      return ANSI_COLORS.green;
    default:
      return ANSI_COLORS.gray;
  }
}

/**
 * 获取风险等级ANSI背景色
 */
function getRiskLevelAnsiBgColor(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return ANSI_COLORS.bg_red;
    case RiskLevel.MEDIUM:
      return ANSI_COLORS.bg_yellow;
    case RiskLevel.LOW:
      return ANSI_COLORS.bg_green;
    default:
      return '';
  }
}

/**
 * 根据分组名称获取ANSI颜色
 */
function getRiskLevelAnsiColorByName(name: string): string {
  if (name.includes('高')) return ANSI_COLORS.red;
  if (name.includes('中')) return ANSI_COLORS.yellow;
  if (name.includes('低')) return ANSI_COLORS.green;
  return ANSI_COLORS.gray;
}

/**
 * 填充字符串到指定宽度（考虑中文字符宽度）
 */
function padString(str: string, width: number): string {
  const displayWidth = getDisplayWidth(str);
  if (displayWidth >= width) {
    return str.substring(0, width);
  }
  return str + ' '.repeat(width - displayWidth);
}

/**
 * 获取字符串显示宽度（中文字符算2个宽度）
 */
function getDisplayWidth(str: string): number {
  let width = 0;
  for (const char of str) {
    // 中文字符和全角字符算2个宽度
    if (/[一-鿿　-〿＀-￯]/.test(char)) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

/**
 * 文本换行处理
 */
function wrapText(text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const paragraph of paragraphs) {
    if (paragraph.trim() === '') {
      continue;
    }

    const chars = paragraph.split('');
    let currentLine = '';
    let currentWidth = 0;

    for (const char of chars) {
      const charWidth = /[一-鿿　-〿＀-￯]/.test(char) ? 2 : 1;

      if (currentWidth + charWidth > maxWidth && currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = char;
        currentWidth = charWidth;
      } else {
        currentLine += char;
        currentWidth += charWidth;
      }
    }

    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
  }

  return lines;
}

/**
 * 批量导出提醒卡为可打印文本
 * @param cards 提醒卡数组
 * @param config 配置选项
 * @returns 格式化文本数组
 */
export function exportMultipleToPrint(
  cards: ReminderCard[],
  config: Partial<PrintExportConfig> = {}
): string[] {
  return cards.map((card, index) => {
    const separator = '\n' + '='.repeat(config.line_width || 80) + '\n';
    return `${separator}提醒卡 ${index + 1}/${cards.length}${separator}\n${exportToPrint(card, config)}`;
  });
}

/**
 * 导出提醒卡为简洁文本（用于终端快速查看）
 * @param card 提醒卡对象
 * @param config 配置选项
 * @returns 简洁格式文本
 */
export function exportToBrief(
  card: ReminderCard,
  config: Partial<PrintExportConfig> = {}
): string {
  const cfg = { ...DEFAULT_PRINT_CONFIG, ...config };
  const lines: string[] = [];

  const riskLabel = getRiskLevelLabel(card.overallRiskLevel);

  if (cfg.use_color) {
    const color = getRiskLevelAnsiColor(card.overallRiskLevel);
    lines.push(`${ANSI_COLORS.bold}${card.patientName}${ANSI_COLORS.reset} - ${color}${riskLabel}${ANSI_COLORS.reset}`);
  } else {
    lines.push(`${card.patientName} - ${riskLabel}`);
  }

  lines.push(`  重复用药项：${card.duplicateItems.length} 项`);

  if (card.duplicateItems.length > 0) {
    const drugs = card.duplicateItems.slice(0, 3).map(i => i.drugName).join('、');
    const more = card.duplicateItems.length > 3 ? ' 等' : '';
    lines.push(`  涉及药品：${drugs}${more}`);
  }

  return lines.join('\n');
}

/**
 * 导出提醒卡为表格格式（适合复制到Excel）
 * @param card 提醒卡对象
 * @returns CSV格式文本
 */
export function exportToCsv(card: ReminderCard): string {
  const lines: string[] = [];

  // 表头
  lines.push('患者姓名,患者编号,提醒日期,风险等级,药品名称,医院,日期,风险说明');

  // 数据行
  for (const item of card.duplicateItems) {
    const riskLabel = getRiskLevelLabel(item.riskLevel);
    const row = [
      card.patientName,
      card.patientId,
      card.reminderDate,
      riskLabel,
      item.drugName,
      item.hospitalName,
      item.prescriptionDate,
      `"${item.riskDescription || ''}"`
    ];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}
