/**
 * CLI输出格式化模块
 * 提供终端彩色输出、进度提示、错误信息格式化等功能
 */

import chalk from 'chalk';
import { DuplicateResult, RiskLevel, ReminderCard } from '../types';

/**
 * 格式化配置接口
 */
export interface FormatterConfig {
  /** 是否启用颜色 */
  useColor: boolean;
  /** 是否显示详细信息 */
  verbose: boolean;
  /** 缩进空格数 */
  indentSize: number;
}

/**
 * 默认格式化配置
 */
const DEFAULT_CONFIG: FormatterConfig = {
  useColor: true,
  verbose: false,
  indentSize: 2
};

/**
 * CLI格式化器类
 */
export class CliFormatter {
  private config: FormatterConfig;

  constructor(config: Partial<FormatterConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 获取风险等级颜色
   */
  private getRiskColor(level: RiskLevel): chalk.Chalk {
    switch (level) {
      case RiskLevel.HIGH:
        return chalk.red;
      case RiskLevel.MEDIUM:
        return chalk.yellow;
      case RiskLevel.LOW:
        return chalk.green;
      default:
        return chalk.white;
    }
  }

  /**
   * 获取风险等级标签
   */
  private getRiskLabel(level: RiskLevel): string {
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
   * 格式化风险等级（带颜色）
   */
  formatRiskLevel(level: RiskLevel): string {
    const label = this.getRiskLabel(level);
    if (!this.config.useColor) {
      return label;
    }
    return this.getRiskColor(level)(label);
  }

  /**
   * 格式化标题
   */
  formatTitle(text: string): string {
    if (!this.config.useColor) {
      return `\n=== ${text} ===\n`;
    }
    return `\n${chalk.bold.cyan('=== ' + text + ' ===')}\n`;
  }

  /**
   * 格式化副标题
   */
  formatSubtitle(text: string): string {
    if (!this.config.useColor) {
      return `--- ${text} ---`;
    }
    return chalk.bold.white(`--- ${text} ---`);
  }

  /**
   * 格式化成功消息
   */
  formatSuccess(message: string): string {
    if (!this.config.useColor) {
      return `✓ ${message}`;
    }
    return chalk.green('✓') + ' ' + message;
  }

  /**
   * 格式化错误消息
   */
  formatError(message: string): string {
    if (!this.config.useColor) {
      return `✗ 错误: ${message}`;
    }
    return chalk.red('✗ 错误:') + ' ' + message;
  }

  /**
   * 格式化警告消息
   */
  formatWarning(message: string): string {
    if (!this.config.useColor) {
      return `⚠ 警告: ${message}`;
    }
    return chalk.yellow('⚠ 警告:') + ' ' + message;
  }

  /**
   * 格式化信息消息
   */
  formatInfo(message: string): string {
    if (!this.config.useColor) {
      return `ℹ ${message}`;
    }
    return chalk.blue('ℹ') + ' ' + message;
  }

  /**
   * 格式化进度消息
   */
  formatProgress(message: string): string {
    if (!this.config.useColor) {
      return `⏳ ${message}`;
    }
    return chalk.cyan('⏳') + ' ' + message;
  }

  /**
   * 格式化检测结果为文本
   */
  formatAsText(results: DuplicateResult[]): string {
    const lines: string[] = [];
    const indent = ' '.repeat(this.config.indentSize);

    lines.push(this.formatTitle('重复用药检测结果'));
    lines.push(`检测时间: ${new Date().toLocaleString('zh-CN')}`);
    lines.push(`检测到 ${results.length} 位患者存在重复用药情况`);
    lines.push('');

    for (const result of results) {
      lines.push(this.formatSubtitle(`患者: ${result.patientName} (${result.patientId})`));
      lines.push(`风险等级: ${this.formatRiskLevel(result.overallRiskLevel)}`);
      lines.push(`时间窗口: ${result.timeWindowDays} 天`);
      lines.push(`重复用药项: ${result.duplicateItems.length} 项`);
      lines.push('');

      for (const item of result.duplicateItems) {
        lines.push(`${indent}药品: ${chalk.bold(item.drugName)}`);
        lines.push(`${indent}ATC编码: ${item.atcCode}`);
        lines.push(`${indent}风险: ${this.formatRiskLevel(item.riskLevel)}`);
        lines.push(`${indent}说明: ${item.riskDescription}`);
        lines.push(`${indent}处方记录:`);
        for (const p of item.prescriptions) {
          lines.push(`${indent}${indent}- ${p.hospitalName} | ${p.prescriptionDate} | ${p.drugName}`);
        }
        lines.push('');
      }

      lines.push(`建议:`);
      lines.push(result.suggestion);
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * 格式化检测结果为JSON字符串
   */
  formatAsJson(results: DuplicateResult[]): string {
    return JSON.stringify(results, null, 2);
  }

  /**
   * 格式化检测结果摘要
   */
  formatSummary(results: DuplicateResult[]): string {
    const lines: string[] = [];

    lines.push(this.formatTitle('检测结果摘要'));

    // 统计风险等级分布
    const riskCounts = {
      high: results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length,
      medium: results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length,
      low: results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length
    };

    lines.push(`总患者数: ${results.length}`);
    lines.push(`高风险: ${this.config.useColor ? chalk.red(riskCounts.high) : riskCounts.high}`);
    lines.push(`中风险: ${this.config.useColor ? chalk.yellow(riskCounts.medium) : riskCounts.medium}`);
    lines.push(`低风险: ${this.config.useColor ? chalk.green(riskCounts.low) : riskCounts.low}`);
    lines.push('');

    // 列出所有患者
    lines.push('患者列表:');
    for (const result of results) {
      const riskLabel = this.formatRiskLevel(result.overallRiskLevel);
      const itemsCount = result.duplicateItems.length;
      lines.push(`  - ${result.patientName} (${result.patientId}): ${riskLabel}, ${itemsCount}项重复`);
    }

    return lines.join('\n');
  }

  /**
   * 格式化提醒卡预览
   */
  formatReminderCardPreview(card: ReminderCard): string {
    const lines: string[] = [];
    const indent = ' '.repeat(this.config.indentSize);

    lines.push(this.formatTitle('用药重叠提醒卡'));
    lines.push(`患者姓名: ${chalk.bold(card.patientName)}`);
    lines.push(`患者ID: ${card.patientId}`);
    lines.push(`提醒日期: ${card.reminderDate}`);
    lines.push(`时间窗口: ${card.timeWindowDays} 天`);
    lines.push(`风险等级: ${this.formatRiskLevel(card.overallRiskLevel)}`);
    lines.push('');

    lines.push('重复用药项:');
    for (const item of card.duplicateItems) {
      const riskLabel = this.formatRiskLevel(item.riskLevel);
      lines.push(`${indent}- ${item.drugName} (${item.hospitalName}, ${item.prescriptionDate})`);
      lines.push(`${indent}${indent}风险: ${riskLabel}`);
      lines.push(`${indent}${indent}说明: ${item.riskDescription}`);
    }
    lines.push('');

    lines.push('建议:');
    lines.push(card.suggestion);
    lines.push('');

    lines.push('免责声明:');
    lines.push(card.disclaimer);

    return lines.join('\n');
  }

  /**
   * 格式化进度条
   */
  formatProgressBar(current: number, total: number, label: string = ''): string {
    const width = 30;
    const percent = Math.min(current / total, 1);
    const filled = Math.round(width * percent);
    const empty = width - filled;
    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    const percentStr = Math.round(percent * 100).toString().padStart(3, ' ');

    let result = `[${bar}] ${percentStr}%`;
    if (label) {
      result += ` ${label}`;
    }

    if (this.config.useColor) {
      return chalk.cyan(result);
    }
    return result;
  }

  /**
   * 格式化表格
   */
  formatTable(headers: string[], rows: string[][]): string {
    // 计算每列最大宽度
    const widths = headers.map((h, i) => {
      const maxRowWidth = Math.max(...rows.map(r => r[i]?.length || 0));
      return Math.max(h.length, maxRowWidth);
    });

    // 构建分隔线
    const separator = '+' + widths.map(w => '-'.repeat(w + 2)).join('+') + '+';

    // 构建表头
    const headerRow = '| ' + headers.map((h, i) => h.padEnd(widths[i])).join(' | ') + ' |';

    // 构建数据行
    const dataRows = rows.map(row =>
      '| ' + row.map((cell, i) => (cell || '').padEnd(widths[i])).join(' | ') + ' |'
    );

    return [separator, headerRow, separator, ...dataRows, separator].join('\n');
  }

  /**
   * 格式化药品列表
   */
  formatDrugList(drugs: Array<{ name: string; atc: string; count: number }>): string {
    const headers = ['药品名称', 'ATC编码', '重复次数'];
    const rows = drugs.map(d => [d.name, d.atc, d.count.toString()]);
    return this.formatTable(headers, rows);
  }

  /**
   * 格式化命令帮助
   */
  formatCommandHelp(command: string, description: string, options: Array<{ flag: string; desc: string }>): string {
    const lines: string[] = [];

    lines.push(this.formatTitle(`命令: ${command}`));
    lines.push(`描述: ${description}`);
    lines.push('');
    lines.push('选项:');
    for (const opt of options) {
      lines.push(`  ${opt.flag.padEnd(25)} ${opt.desc}`);
    }

    return lines.join('\n');
  }

  /**
   * 格式化统计信息
   */
  formatStats(stats: {
    totalPrescriptions: number;
    patientCount: number;
    hospitalCount: number;
    atcDistribution: Record<string, number>;
  }): string {
    const lines: string[] = [];

    lines.push(this.formatTitle('处方数据统计'));
    lines.push(`总处方数: ${chalk.bold(stats.totalPrescriptions.toString())}`);
    lines.push(`患者数量: ${chalk.bold(stats.patientCount.toString())}`);
    lines.push(`医院数量: ${chalk.bold(stats.hospitalCount.toString())}`);
    lines.push('');

    lines.push('ATC 1级分布:');
    for (const [atc, count] of Object.entries(stats.atcDistribution)) {
      const bar = '█'.repeat(Math.min(Math.round(count / stats.totalPrescriptions * 20), 20));
      lines.push(`  ${atc}: ${count} ${this.config.useColor ? chalk.cyan(bar) : bar}`);
    }

    return lines.join('\n');
  }
}

/**
 * 创建格式化器实例
 */
export function createFormatter(config?: Partial<FormatterConfig>): CliFormatter {
  return new CliFormatter(config);
}

/**
 * 默认格式化器实例
 */
export const defaultFormatter = new CliFormatter();

/**
 * 快捷函数：格式化检测结果为文本
 */
export function formatAsText(results: DuplicateResult[], config?: Partial<FormatterConfig>): string {
  const formatter = config ? new CliFormatter(config) : defaultFormatter;
  return formatter.formatAsText(results);
}

/**
 * 快捷函数：格式化检测结果为JSON
 */
export function formatAsJson(results: DuplicateResult[]): string {
  return JSON.stringify(results, null, 2);
}

/**
 * 快捷函数：格式化检测结果摘要
 */
export function formatSummary(results: DuplicateResult[], config?: Partial<FormatterConfig>): string {
  const formatter = config ? new CliFormatter(config) : defaultFormatter;
  return formatter.formatSummary(results);
}

/**
 * 快捷函数：格式化成功消息
 */
export function formatSuccess(message: string): string {
  return defaultFormatter.formatSuccess(message);
}

/**
 * 快捷函数：格式化错误消息
 */
export function formatError(message: string): string {
  return defaultFormatter.formatError(message);
}

/**
 * 快捷函数：格式化警告消息
 */
export function formatWarning(message: string): string {
  return defaultFormatter.formatWarning(message);
}

/**
 * 快捷函数：格式化进度消息
 */
export function formatProgress(message: string): string {
  return defaultFormatter.formatProgress(message);
}

/**
 * 快捷函数：格式化信息消息
 */
export function formatInfo(message: string): string {
  return defaultFormatter.formatInfo(message);
}
