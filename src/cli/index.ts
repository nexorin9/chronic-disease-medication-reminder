/**
 * CLI入口模块
 * 命令行工具入口，使用commander解析命令行参数
 */

import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import { OutputFormat, CliOptions, RiskLevel } from '../types';
import {
  CliFormatter,
  createFormatter,
  formatSuccess,
  formatError,
  formatWarning,
  formatProgress,
  formatInfo
} from './formatter';

// 版本信息
const VERSION = '1.0.0';

/**
 * 创建CLI程序
 */
export function createCliProgram(): Command {
  const program = new Command();

  program
    .name('medication-reminder')
    .description('门特慢病跨院重复用药提醒卡生成器')
    .version(VERSION, '-v, --version', '显示版本信息')
    .helpOption('-h, --help', '显示帮助信息');

  // 检测命令
  program
    .command('detect')
    .description('检测重复用药')
    .requiredOption('-i, --input <file>', '处方数据文件路径（JSON或CSV）')
    .option('-o, --output <dir>', '输出目录', './output')
    .option('-f, --format <format>', '输出格式（pdf/txt/json）', 'txt')
    .option('-t, --time-window <days>', '时间窗口（天数）', '30')
    .option('-a, --atc-level <level>', 'ATC匹配层级（1-5）', '4')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .option('--export <formats>', '同时导出数据文件（xlsx/csv/json，可多个用逗号分隔）')
    .option('--verbose', '显示详细输出', false)
    .action(async (options) => {
      await executeDetectCommand(options);
    });

  // 生成提醒卡命令
  program
    .command('generate')
    .description('生成提醒卡')
    .requiredOption('-i, --input <file>', '处方数据文件路径（JSON或CSV）')
    .requiredOption('-p, --patient <id>', '患者ID')
    .option('-o, --output <file>', '输出文件路径')
    .option('-f, --format <format>', '输出格式（pdf/txt/json）', 'pdf')
    .option('-t, --time-window <days>', '时间窗口（天数）', '30')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .option('--template <file>', '提醒卡模板文件路径')
    .option('--verbose', '显示详细输出', false)
    .action(async (options) => {
      await executeGenerateCommand(options);
    });

  // 批量生成命令
  program
    .command('batch')
    .description('批量生成提醒卡')
    .requiredOption('-i, --input <path>', '处方数据文件路径或目录路径（JSON或CSV）')
    .option('-o, --output <dir>', '输出目录', './output')
    .option('-f, --format <format>', '输出格式（pdf/txt/json）', 'pdf')
    .option('-t, --time-window <days>', '时间窗口（天数）', '30')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .option('--report <format>', '批量处理报告格式（txt/json/csv）', 'txt')
    .option('--verbose', '显示详细输出', false)
    .action(async (options) => {
      await executeBatchCommand(options);
    });

  // 批量目录处理命令
  program
    .command('batch-dir')
    .description('批量处理目录下所有处方数据文件')
    .requiredOption('-i, --input <dir>', '输入目录路径（包含JSON或CSV文件）')
    .option('-o, --output <dir>', '输出目录', './output')
    .option('-f, --format <format>', '输出格式（pdf/txt/json）', 'pdf')
    .option('-t, --time-window <days>', '时间窗口（天数）', '30')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .option('--report <format>', '批量处理报告格式（txt/json/csv）', 'txt')
    .option('--concurrency <number>', '并发处理数量', '4')
    .option('--verbose', '显示详细输出', false)
    .action(async (options) => {
      await executeBatchDirCommand(options);
    });

  // 药品查询命令
  program
    .command('search')
    .description('搜索药品ATC分类')
    .requiredOption('-k, --keyword <keyword>', '搜索关键词')
    .option('-l, --limit <number>', '返回结果数量限制', '10')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .action(async (options) => {
      await executeSearchCommand(options);
    });

  // 统计命令
  program
    .command('stats')
    .description('统计处方数据')
    .requiredOption('-i, --input <file>', '处方数据文件路径（JSON或CSV）')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .action(async (options) => {
      await executeStatsCommand(options);
    });

  // 导出命令
  program
    .command('export')
    .description('导出检测结果数据')
    .requiredOption('-i, --input <file>', '处方数据文件路径（JSON或CSV）')
    .option('-o, --output <dir>', '输出目录', './output')
    .option('-f, --format <formats>', '导出格式（xlsx/csv/json，可多个用逗号分隔）', 'xlsx')
    .option('-t, --time-window <days>', '时间窗口（天数）', '30')
    .option('--atc-data <file>', 'ATC分类数据文件路径')
    .option('--file-prefix <prefix>', '输出文件名前缀', 'export')
    .option('--split-by-patient', '按患者分Sheet（仅Excel）', false)
    .option('--verbose', '显示详细输出', false)
    .action(async (options) => {
      await executeExportCommand(options);
    });

  return program;
}

/**
 * 解析输出格式
 */
function parseOutputFormat(format: string): OutputFormat {
  const normalized = format.toLowerCase();
  switch (normalized) {
    case 'pdf':
      return OutputFormat.PDF;
    case 'txt':
      return OutputFormat.TXT;
    case 'json':
      return OutputFormat.JSON;
    default:
      console.warn(`未知的输出格式 "${format}"，使用默认格式 txt`);
      return OutputFormat.TXT;
  }
}

/**
 * 解析CLI选项
 */
function parseCliOptions(options: any): CliOptions {
  return {
    input: options.input,
    output: options.output,
    format: parseOutputFormat(options.format),
    timeWindow: parseInt(options.timeWindow, 10) || 30,
    atcLevel: parseInt(options.atcLevel, 10) || 4,
    batch: options.batch || false,
    verbose: options.verbose || false
  };
}

/**
 * 获取默认ATC数据路径
 */
function getDefaultAtcDataPath(): string {
  return path.join(process.cwd(), 'data', 'drug-atc-codes.json');
}

/**
 * 获取默认处方数据路径
 */
function getDefaultPrescriptionsPath(): string {
  return path.join(process.cwd(), 'data', 'sample-prescriptions.json');
}

/**
 * 确保输出目录存在
 */
function ensureOutputDir(outputPath: string): void {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * 执行检测命令
 */
async function executeDetectCommand(options: any): Promise<void> {
  const cliOptions = parseCliOptions(options);
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const formatter = createFormatter({ verbose: cliOptions.verbose, useColor: true });

  // 解析导出格式（如果有）
  const exportFormats = options.export ? options.export.split(',').map((f: string) => f.trim().toLowerCase()) : [];

  if (cliOptions.verbose) {
    console.log(formatter.formatTitle('重复用药检测'));
    console.log(`输入文件: ${options.input}`);
    console.log(`输出目录: ${options.output}`);
    console.log(`输出格式: ${cliOptions.format}`);
    console.log(`时间窗口: ${cliOptions.timeWindow} 天`);
    console.log(`ATC层级: ${cliOptions.atcLevel}`);
    console.log(`ATC数据: ${atcDataPath}`);
    if (exportFormats.length > 0) {
      console.log(`导出格式: ${exportFormats.join(', ')}`);
    }
    console.log('');
  }

  try {
    // 动态导入模块
    const { loadPrescriptions } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');
    const { detectDuplicates } = await import('../detector/duplicateDetector');

    // 加载数据
    console.log(formatProgress('正在加载处方数据...'));
    const prescriptions = loadPrescriptions(options.input);
    console.log(formatSuccess(`已加载 ${prescriptions.length} 条处方记录`));

    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);
    console.log(formatSuccess('ATC分类数据加载完成'));

    // 执行检测
    console.log(formatProgress('正在检测重复用药...'));
    const results = detectDuplicates(prescriptions, cliOptions.timeWindow);

    // 输出结果
    if (results.length === 0) {
      console.log(formatInfo('未检测到重复用药情况'));
      return;
    }

    // 输出摘要
    console.log(formatter.formatSummary(results));

    // 保存结果到文件
    ensureOutputDir(path.join(options.output, 'result.json'));
    const outputPath = path.join(options.output, `detection-result.${cliOptions.format}`);

    if (cliOptions.format === OutputFormat.JSON) {
      fs.writeFileSync(outputPath, formatter.formatAsJson(results), 'utf-8');
      console.log(formatSuccess(`结果已保存到: ${outputPath}`));
    } else if (cliOptions.format === OutputFormat.TXT) {
      fs.writeFileSync(outputPath, formatter.formatAsText(results), 'utf-8');
      console.log(formatSuccess(`结果已保存到: ${outputPath}`));
    } else if (cliOptions.format === OutputFormat.PDF) {
      // PDF格式：生成提醒卡并导出
      const { generateReminderCards } = await import('../generator/reminderCardGenerator');
      const { exportMultipleToPdf } = await import('../export/pdfExporter');

      const cards = generateReminderCards(results);
      const pdfFiles = await exportMultipleToPdf(cards, options.output);

      console.log(formatSuccess(`已生成 ${pdfFiles.length} 份PDF提醒卡，保存到: ${options.output}`));
      for (const file of pdfFiles) {
        console.log(`  - ${file}`);
      }
    }

    // 如果指定了导出格式，执行数据导出
    if (exportFormats.length > 0) {
      const { generateReminderCards } = await import('../generator/reminderCardGenerator');
      const {
        exportResultsToExcel,
        exportResultsToCsv,
        exportResultsToJson,
        exportCardsToExcel
      } = await import('../export/dataExporter');

      console.log(formatProgress(`正在导出数据（格式: ${exportFormats.join(', ')}）...`));

      const exportConfig = {
        outputDir: options.output,
        filePrefix: 'detection',
        includeDetails: true
      };

      const cards = generateReminderCards(results);

      for (const format of exportFormats) {
        if (format === 'xlsx') {
          const result = exportResultsToExcel(results, exportConfig);
          if (result.success) {
            console.log(formatSuccess(`Excel检测结果: ${result.filePath}`));
          }
          const cardsResult = exportCardsToExcel(cards, { ...exportConfig, filePrefix: 'detection_cards' });
          if (cardsResult.success) {
            console.log(formatSuccess(`Excel提醒卡: ${cardsResult.filePath}`));
          }
        } else if (format === 'csv') {
          const result = exportResultsToCsv(results, exportConfig);
          if (result.success) {
            console.log(formatSuccess(`CSV检测结果: ${result.filePath}`));
          }
        } else if (format === 'json') {
          const result = exportResultsToJson(results, exportConfig);
          if (result.success) {
            console.log(formatSuccess(`JSON检测结果: ${result.filePath}`));
          }
        }
      }
    }

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 执行生成提醒卡命令
 */
async function executeGenerateCommand(options: any): Promise<void> {
  const cliOptions = parseCliOptions(options);
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const formatter = createFormatter({ verbose: cliOptions.verbose, useColor: true });

  if (cliOptions.verbose) {
    console.log(formatter.formatTitle('生成提醒卡'));
    console.log(`输入文件: ${options.input}`);
    console.log(`患者ID: ${options.patient}`);
    console.log(`输出文件: ${options.output || '自动生成'}`);
    console.log(`输出格式: ${cliOptions.format}`);
    console.log('');
  }

  try {
    // 动态导入模块
    const { loadPrescriptions, filterByPatientId } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');
    const { detectDuplicates } = await import('../detector/duplicateDetector');
    const { generateReminderCardFromResult, formatReminderCardAsText } = await import('../generator/reminderCardGenerator');

    // 加载数据
    console.log(formatProgress('正在加载处方数据...'));
    const prescriptions = loadPrescriptions(options.input);
    const patientPrescriptions = filterByPatientId(prescriptions, options.patient);

    if (patientPrescriptions.length === 0) {
      console.error(formatError(`未找到患者ID为 "${options.patient}" 的处方记录`));
      process.exit(1);
    }

    console.log(formatSuccess(`已加载 ${patientPrescriptions.length} 条处方记录`));

    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);

    // 执行检测
    console.log(formatProgress('正在检测重复用药...'));
    const results = detectDuplicates(patientPrescriptions, cliOptions.timeWindow);

    if (results.length === 0) {
      console.log(formatInfo('该患者未检测到重复用药情况'));
      return;
    }

    // 生成提醒卡
    console.log(formatProgress('正在生成提醒卡...'));
    const card = generateReminderCardFromResult(results[0]);

    if (!card) {
      console.log(formatWarning('无法生成提醒卡：检测结果为空'));
      return;
    }

    // 输出结果
    const outputPath = options.output || path.join(process.cwd(), 'output', `reminder-${options.patient}.${cliOptions.format}`);
    ensureOutputDir(outputPath);

    if (cliOptions.format === OutputFormat.JSON) {
      fs.writeFileSync(outputPath, JSON.stringify(card, null, 2), 'utf-8');
      console.log(formatSuccess(`提醒卡已保存到: ${outputPath}`));
    } else if (cliOptions.format === OutputFormat.TXT) {
      const content = formatReminderCardAsText(card);
      fs.writeFileSync(outputPath, content, 'utf-8');
      console.log(formatSuccess(`提醒卡已保存到: ${outputPath}`));
    } else if (cliOptions.format === OutputFormat.PDF) {
      // PDF格式导出
      const { exportToPdf } = await import('../export/pdfExporter');
      await exportToPdf(card, outputPath);
      console.log(formatSuccess(`提醒卡已保存到: ${outputPath}`));
    }

    console.log('\n' + formatter.formatReminderCardPreview(card));

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 执行批量生成命令
 */
async function executeBatchCommand(options: any): Promise<void> {
  const cliOptions = parseCliOptions(options);
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const reportFormat = options.report || 'txt';
  const formatter = createFormatter({ verbose: cliOptions.verbose, useColor: true });

  // 检查输入路径是文件还是目录
  const inputPath = options.input;
  const isDirectory = fs.existsSync(inputPath) && fs.statSync(inputPath).isDirectory();

  if (cliOptions.verbose) {
    console.log(formatter.formatTitle('批量生成提醒卡'));
    console.log(`输入${isDirectory ? '目录' : '文件'}: ${inputPath}`);
    console.log(`输出目录: ${options.output}`);
    console.log(`输出格式: ${cliOptions.format}`);
    console.log(`时间窗口: ${cliOptions.timeWindow} 天`);
    console.log(`报告格式: ${reportFormat}`);
    console.log('');
  }

  try {
    // 动态导入模块
    const { loadPrescriptions, getPatientIds } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');
    const { detectDuplicates } = await import('../detector/duplicateDetector');
    const { generateReminderCards, formatReminderCardAsText } = await import('../generator/reminderCardGenerator');

    // 加载ATC分类数据
    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);
    console.log(formatSuccess('ATC分类数据加载完成'));

    // 确保输出目录存在
    if (!fs.existsSync(options.output)) {
      fs.mkdirSync(options.output, { recursive: true });
    }

    // 如果是目录，使用批量目录处理
    if (isDirectory) {
      const { BatchProcessor, createBatchProcessor } = await import('./batchProcessor');

      const processor = createBatchProcessor({
        inputDir: inputPath,
        outputDir: options.output,
        timeWindowDays: cliOptions.timeWindow,
        atcLevel: cliOptions.atcLevel,
        verbose: cliOptions.verbose || false,
        concurrency: 4
      });

      // 获取文件列表
      console.log(formatProgress('正在扫描目录...'));
      const files = processor.getDataFiles(inputPath);
      console.log(formatSuccess(`找到 ${files.length} 个数据文件`));

      if (files.length === 0) {
        console.log(formatWarning('没有找到处方数据文件（JSON或CSV）'));
        return;
      }

      // 执行批量处理
      console.log('\n开始批量处理...\n');

      const result = await processor.process(
        detectDuplicates,
        loadPrescriptions,
        getPatientIds,
        (current: number, total: number, fileName: string) => {
          console.log(formatter.formatProgressBar(current, total, fileName));
        }
      );

      // 生成报告
      console.log('\n' + formatProgress('正在生成批量处理报告...'));
      const report = processor.generateReport(result);

      // 保存报告
      const reportPath = path.join(options.output, `batch-report.${reportFormat}`);
      if (reportFormat === 'json') {
        processor.saveReport(report, reportPath);
      } else if (reportFormat === 'csv') {
        processor.saveReportAsCsv(report, reportPath);
      } else {
        processor.saveReportAsText(report, reportPath);
      }
      console.log(formatSuccess(`批量处理报告已保存: ${reportPath}`));

      // 输出摘要
      console.log('\n' + formatter.formatTitle('批量处理完成'));
      console.log(`处理文件: ${result.totalFiles} 个`);
      console.log(`成功: ${result.successFiles} 个`);
      console.log(`失败: ${result.failedFiles} 个`);
      console.log(`总处方数: ${result.totalPrescriptions} 条`);
      console.log(`总患者数: ${result.totalPatients} 位`);
      console.log(`检测到重复用药: ${result.detectedPatients} 位患者`);
      console.log(`\n风险等级分布:`);
      console.log(`  高风险: ${result.riskDistribution.high}`);
      console.log(`  中风险: ${result.riskDistribution.medium}`);
      console.log(`  低风险: ${result.riskDistribution.low}`);
      console.log(`\n处理时间: ${result.processingTime} 毫秒`);

      // 如果有错误，显示错误列表
      if (result.errors.length > 0) {
        console.log('\n' + formatWarning('处理失败的文件:'));
        for (const error of result.errors) {
          console.log(`  - ${error.filePath}: ${error.message}`);
        }
      }

      // 如果有检测结果，生成提醒卡
      if (result.detectedPatients > 0) {
        console.log('\n' + formatProgress('正在生成提醒卡...'));

        let totalCards = 0;
        for (const fileResult of result.fileResults) {
          if (!fileResult.success || fileResult.detectionCount === 0) continue;

          try {
            const prescriptions = loadPrescriptions(fileResult.filePath);
            const results = detectDuplicates(prescriptions, cliOptions.timeWindow);

            if (results.length > 0) {
              const cards = generateReminderCards(results);

              for (const card of cards) {
                const outputPath = path.join(options.output, `reminder-${card.patientId}.${cliOptions.format}`);

                if (cliOptions.format === OutputFormat.JSON) {
                  fs.writeFileSync(outputPath, JSON.stringify(card, null, 2), 'utf-8');
                } else if (cliOptions.format === OutputFormat.TXT) {
                  const content = formatReminderCardAsText(card);
                  fs.writeFileSync(outputPath, content, 'utf-8');
                } else if (cliOptions.format === OutputFormat.PDF) {
                  const { exportToPdf } = await import('../export/pdfExporter');
                  await exportToPdf(card, outputPath);
                }
                totalCards++;
              }
            }
          } catch (err) {
            // 忽略单个文件的提醒卡生成错误
          }
        }

        console.log(formatSuccess(`已生成 ${totalCards} 份提醒卡，保存到: ${options.output}`));
      }

      return;
    }

    // 单文件处理逻辑
    console.log(formatProgress('正在加载处方数据...'));
    const prescriptions = loadPrescriptions(inputPath);
    const patientIds = getPatientIds(prescriptions);

    console.log(formatSuccess(`已加载 ${prescriptions.length} 条处方记录，涉及 ${patientIds.length} 位患者`));

    // 执行检测
    console.log(formatProgress('正在检测重复用药...'));
    const results = detectDuplicates(prescriptions, cliOptions.timeWindow);

    if (results.length === 0) {
      console.log(formatInfo('未检测到重复用药情况'));
      return;
    }

    // 生成提醒卡
    console.log(formatProgress('正在生成提醒卡...'));
    const cards = generateReminderCards(results);

    // 保存提醒卡（带进度条）
    console.log('\n保存提醒卡...');
    const total = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const outputPath = path.join(options.output, `reminder-${card.patientId}.${cliOptions.format}`);

      if (cliOptions.format === OutputFormat.JSON) {
        fs.writeFileSync(outputPath, JSON.stringify(card, null, 2), 'utf-8');
      } else if (cliOptions.format === OutputFormat.TXT) {
        const content = formatReminderCardAsText(card);
        fs.writeFileSync(outputPath, content, 'utf-8');
      } else if (cliOptions.format === OutputFormat.PDF) {
        // PDF格式导出
        const { exportToPdf } = await import('../export/pdfExporter');
        await exportToPdf(card, outputPath);
      }

      // 显示进度
      console.log(formatter.formatProgressBar(i + 1, total, `处理 ${card.patientName}`));
    }

    console.log(formatSuccess(`已生成 ${cards.length} 份提醒卡，保存到: ${options.output}`));

    // 生成检测摘要报告
    const summaryPath = path.join(options.output, `detection-summary.${reportFormat}`);
    const summaryContent = generateDetectionSummary(results, cliOptions.timeWindow);

    if (reportFormat === 'json') {
      fs.writeFileSync(summaryPath, JSON.stringify({
        generatedAt: new Date().toISOString(),
        totalPatients: results.length,
        timeWindowDays: cliOptions.timeWindow,
        riskDistribution: {
          high: results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length,
          medium: results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length,
          low: results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length
        },
        results
      }, null, 2), 'utf-8');
    } else {
      fs.writeFileSync(summaryPath, summaryContent, 'utf-8');
    }
    console.log(formatSuccess(`检测摘要报告已保存: ${summaryPath}`));

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 生成检测摘要文本
 */
function generateDetectionSummary(results: any[], timeWindowDays: number): string {
  const lines: string[] = [];

  lines.push('=== 重复用药检测摘要报告 ===');
  lines.push(`生成时间: ${new Date().toLocaleString('zh-CN')}`);
  lines.push(`时间窗口: ${timeWindowDays} 天`);
  lines.push('');

  // 统计
  const highCount = results.filter(r => r.overallRiskLevel === RiskLevel.HIGH).length;
  const mediumCount = results.filter(r => r.overallRiskLevel === RiskLevel.MEDIUM).length;
  const lowCount = results.filter(r => r.overallRiskLevel === RiskLevel.LOW).length;

  lines.push('统计信息:');
  lines.push(`  检测到重复用药患者: ${results.length} 位`);
  lines.push(`  高风险: ${highCount} 位`);
  lines.push(`  中风险: ${mediumCount} 位`);
  lines.push(`  低风险: ${lowCount} 位`);
  lines.push('');

  lines.push('患者详情:');
  for (const result of results) {
    const riskLabel = getRiskLevelLabel(result.overallRiskLevel);
    lines.push(`  - ${result.patientName} (${result.patientId}): ${riskLabel}, ${result.duplicateItems.length}项重复`);
  }

  return lines.join('\n');
}

/**
 * 执行批量目录处理命令
 */
async function executeBatchDirCommand(options: any): Promise<void> {
  const cliOptions = parseCliOptions(options);
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const reportFormat = options.report || 'txt';
  const concurrency = parseInt(options.concurrency, 10) || 4;
  const formatter = createFormatter({ verbose: cliOptions.verbose, useColor: true });

  if (cliOptions.verbose) {
    console.log(formatter.formatTitle('批量目录处理'));
    console.log(`输入目录: ${options.input}`);
    console.log(`输出目录: ${options.output}`);
    console.log(`输出格式: ${cliOptions.format}`);
    console.log(`时间窗口: ${cliOptions.timeWindow} 天`);
    console.log(`报告格式: ${reportFormat}`);
    console.log(`并发数: ${concurrency}`);
    console.log('');
  }

  try {
    // 动态导入模块
    const { loadPrescriptions, getPatientIds } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');
    const { detectDuplicates } = await import('../detector/duplicateDetector');
    const { generateReminderCards, formatReminderCardAsText } = await import('../generator/reminderCardGenerator');
    const { BatchProcessor, createBatchProcessor } = await import('./batchProcessor');

    // 加载ATC分类数据
    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);
    console.log(formatSuccess('ATC分类数据加载完成'));

    // 创建批量处理器
    const processor = createBatchProcessor({
      inputDir: options.input,
      outputDir: options.output,
      timeWindowDays: cliOptions.timeWindow,
      atcLevel: cliOptions.atcLevel,
      verbose: cliOptions.verbose || false,
      concurrency
    });

    // 获取文件列表
    console.log(formatProgress('正在扫描目录...'));
    const files = processor.getDataFiles(options.input);
    console.log(formatSuccess(`找到 ${files.length} 个数据文件`));

    if (files.length === 0) {
      console.log(formatWarning('没有找到处方数据文件（JSON或CSV）'));
      return;
    }

    // 确保输出目录存在
    if (!fs.existsSync(options.output)) {
      fs.mkdirSync(options.output, { recursive: true });
    }

    // 执行批量处理
    console.log('\n开始批量处理...\n');
    const startTime = Date.now();

    const result = await processor.process(
      detectDuplicates,
      loadPrescriptions,
      getPatientIds,
      (current: number, total: number, fileName: string) => {
        console.log(formatter.formatProgressBar(current, total, fileName));
      }
    );

    // 生成报告
    console.log('\n' + formatProgress('正在生成批量处理报告...'));
    const report = processor.generateReport(result);

    // 保存报告
    const reportPath = path.join(options.output, `batch-report.${reportFormat}`);
    if (reportFormat === 'json') {
      processor.saveReport(report, reportPath);
    } else if (reportFormat === 'csv') {
      processor.saveReportAsCsv(report, reportPath);
    } else {
      processor.saveReportAsText(report, reportPath);
    }
    console.log(formatSuccess(`批量处理报告已保存: ${reportPath}`));

    // 输出摘要
    console.log('\n' + formatter.formatTitle('批量处理完成'));
    console.log(`处理文件: ${result.totalFiles} 个`);
    console.log(`成功: ${result.successFiles} 个`);
    console.log(`失败: ${result.failedFiles} 个`);
    console.log(`总处方数: ${result.totalPrescriptions} 条`);
    console.log(`总患者数: ${result.totalPatients} 位`);
    console.log(`检测到重复用药: ${result.detectedPatients} 位患者`);
    console.log(`\n风险等级分布:`);
    console.log(`  高风险: ${result.riskDistribution.high}`);
    console.log(`  中风险: ${result.riskDistribution.medium}`);
    console.log(`  低风险: ${result.riskDistribution.low}`);
    console.log(`\n处理时间: ${result.processingTime} 毫秒`);

    // 如果有错误，显示错误列表
    if (result.errors.length > 0) {
      console.log('\n' + formatWarning('处理失败的文件:'));
      for (const error of result.errors) {
        console.log(`  - ${error.filePath}: ${error.message}`);
      }
    }

    // 如果有检测结果，生成提醒卡
    if (result.detectedPatients > 0) {
      console.log('\n' + formatProgress('正在生成提醒卡...'));

      // 处理所有文件并生成提醒卡
      let totalCards = 0;
      for (const fileResult of result.fileResults) {
        if (!fileResult.success || fileResult.detectionCount === 0) continue;

        try {
          const prescriptions = loadPrescriptions(fileResult.filePath);
          const results = detectDuplicates(prescriptions, cliOptions.timeWindow);

          if (results.length > 0) {
            const cards = generateReminderCards(results);

            for (const card of cards) {
              const outputPath = path.join(options.output, `reminder-${card.patientId}.${cliOptions.format}`);

              if (cliOptions.format === OutputFormat.JSON) {
                fs.writeFileSync(outputPath, JSON.stringify(card, null, 2), 'utf-8');
              } else if (cliOptions.format === OutputFormat.TXT) {
                const content = formatReminderCardAsText(card);
                fs.writeFileSync(outputPath, content, 'utf-8');
              } else if (cliOptions.format === OutputFormat.PDF) {
                const { exportToPdf } = await import('../export/pdfExporter');
                await exportToPdf(card, outputPath);
              }
              totalCards++;
            }
          }
        } catch (err) {
          // 忽略单个文件的提醒卡生成错误
        }
      }

      console.log(formatSuccess(`已生成 ${totalCards} 份提醒卡，保存到: ${options.output}`));
    }

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 执行药品搜索命令
 */
async function executeSearchCommand(options: any): Promise<void> {
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const limit = parseInt(options.limit, 10) || 10;
  const formatter = createFormatter({ useColor: true });

  try {
    // 动态导入模块
    const { loadAtcCodes, searchDrugs } = await import('../loaders/atcLoader');

    // 加载数据
    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);

    // 搜索药品
    const results = searchDrugs(options.keyword, limit);

    if (results.length === 0) {
      console.log(formatWarning(`未找到与 "${options.keyword}" 相关的药品`));
      return;
    }

    console.log(formatter.formatTitle(`搜索结果: "${options.keyword}"`));
    console.log(formatSuccess(`找到 ${results.length} 个相关药品\n`));

    for (const drug of results) {
      console.log(formatter.formatSubtitle(drug.drugName));
      console.log(`  ATC编码: ${drug.atcCode}`);
      console.log(`  ATC 1级: ${drug.atcLevel1}`);
      console.log(`  ATC 4级: ${drug.atcLevel4}`);
      if (drug.pharmacologicalCategory) {
        console.log(`  药理分类: ${drug.pharmacologicalCategory}`);
      }
      console.log('');
    }

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 执行统计命令
 */
async function executeStatsCommand(options: any): Promise<void> {
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const formatter = createFormatter({ useColor: true });

  try {
    // 动态导入模块
    const { loadPrescriptions, getPatientIds, getHospitalNames, groupByPatient } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');

    // 加载数据
    console.log(formatProgress('正在加载处方数据...'));
    const prescriptions = loadPrescriptions(options.input);

    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);

    // 统计信息
    const patientIds = getPatientIds(prescriptions);
    const hospitals = getHospitalNames(prescriptions);
    const patientGroups = groupByPatient(prescriptions);

    // 计算ATC分布
    const atcDistribution: { [key: string]: number } = {};
    for (const p of prescriptions) {
      const atc1 = p.atcCode.substring(0, 1);
      atcDistribution[atc1] = (atcDistribution[atc1] || 0) + 1;
    }

    // 使用格式化器输出统计结果
    console.log(formatter.formatStats({
      totalPrescriptions: prescriptions.length,
      patientCount: patientIds.length,
      hospitalCount: hospitals.length,
      atcDistribution
    }));

    console.log('\n医院列表:');
    for (const h of hospitals) {
      console.log(`  - ${h}`);
    }

    console.log('\n患者处方数量分布:');
    const prescriptionCounts = Array.from(patientGroups.values()).map(arr => arr.length);
    const avgPrescriptions = prescriptionCounts.reduce((a, b) => a + b, 0) / prescriptionCounts.length;
    const maxPrescriptions = Math.max(...prescriptionCounts);
    const minPrescriptions = Math.min(...prescriptionCounts);
    console.log(`  平均: ${avgPrescriptions.toFixed(1)} 条`);
    console.log(`  最多: ${maxPrescriptions} 条`);
    console.log(`  最少: ${minPrescriptions} 条`);

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
}

/**
 * 执行导出命令
 */
async function executeExportCommand(options: any): Promise<void> {
  const atcDataPath = options.atcData || getDefaultAtcDataPath();
  const timeWindowDays = parseInt(options.timeWindow, 10) || 30;
  const filePrefix = options.filePrefix || 'export';
  const splitByPatient = options.splitByPatient || false;
  const verbose = options.verbose || false;
  const formatter = createFormatter({ verbose, useColor: true });

  // 解析导出格式（支持多个格式，用逗号分隔）
  const formats = options.format.split(',').map((f: string) => f.trim().toLowerCase()) as ('xlsx' | 'csv' | 'json')[];
  const validFormats = ['xlsx', 'csv', 'json'];
  for (const format of formats) {
    if (!validFormats.includes(format)) {
      console.error(formatError(`不支持的导出格式: ${format}，支持格式: xlsx, csv, json`));
      process.exit(1);
    }
  }

  if (verbose) {
    console.log(formatter.formatTitle('数据导出'));
    console.log(`输入文件: ${options.input}`);
    console.log(`输出目录: ${options.output}`);
    console.log(`导出格式: ${formats.join(', ')}`);
    console.log(`时间窗口: ${timeWindowDays} 天`);
    console.log(`文件前缀: ${filePrefix}`);
    console.log(`按患者分Sheet: ${splitByPatient ? '是' : '否'}`);
    console.log('');
  }

  try {
    // 动态导入模块
    const { loadPrescriptions } = await import('../loaders/prescriptionLoader');
    const { loadAtcCodes } = await import('../loaders/atcLoader');
    const { detectDuplicates } = await import('../detector/duplicateDetector');
    const { generateReminderCards } = await import('../generator/reminderCardGenerator');
    const {
      exportResultsToExcel,
      exportResultsToCsv,
      exportResultsToJson,
      exportCardsToExcel,
      exportMultipleFormats
    } = await import('../export/dataExporter');

    // 加载数据
    console.log(formatProgress('正在加载处方数据...'));
    const prescriptions = loadPrescriptions(options.input);
    console.log(formatSuccess(`已加载 ${prescriptions.length} 条处方记录`));

    console.log(formatProgress('正在加载ATC分类数据...'));
    loadAtcCodes(atcDataPath);
    console.log(formatSuccess('ATC分类数据加载完成'));

    // 执行检测
    console.log(formatProgress('正在检测重复用药...'));
    const results = detectDuplicates(prescriptions, timeWindowDays);

    if (results.length === 0) {
      console.log(formatInfo('未检测到重复用药情况，无数据可导出'));
      return;
    }

    console.log(formatSuccess(`检测到 ${results.length} 位患者存在重复用药`));

    // 生成提醒卡（用于导出）
    console.log(formatProgress('正在生成提醒卡...'));
    const cards = generateReminderCards(results);

    // 确保输出目录存在
    if (!fs.existsSync(options.output)) {
      fs.mkdirSync(options.output, { recursive: true });
    }

    // 导出配置
    const exportConfig = {
      outputDir: options.output,
      filePrefix,
      includeDetails: true,
      splitByPatient
    };

    // 执行导出
    console.log(formatProgress(`正在导出数据（格式: ${formats.join(', ')}）...`));

    const exportResults: { format: string; result: any }[] = [];

    for (const format of formats) {
      let result;
      if (format === 'xlsx') {
        // 导出检测结果和提醒卡
        result = exportResultsToExcel(results, exportConfig);
        if (result.success) {
          const cardsResult = exportCardsToExcel(cards, { ...exportConfig, filePrefix: `${filePrefix}_cards` });
          console.log(formatSuccess(`Excel检测结果: ${result.filePath}`));
          if (cardsResult.success) {
            console.log(formatSuccess(`Excel提醒卡: ${cardsResult.filePath}`));
          }
        }
      } else if (format === 'csv') {
        result = exportResultsToCsv(results, exportConfig);
        if (result.success) {
          console.log(formatSuccess(`CSV检测结果: ${result.filePath}`));
        }
      } else if (format === 'json') {
        result = exportResultsToJson(results, exportConfig);
        if (result.success) {
          console.log(formatSuccess(`JSON检测结果: ${result.filePath}`));
        }
      }
      exportResults.push({ format, result });
    }

    // 输出摘要
    console.log('\n' + formatter.formatTitle('导出完成'));
    console.log(`导出格式: ${formats.length} 种`);
    console.log(`检测记录: ${results.length} 条`);
    console.log(`提醒卡: ${cards.length} 张`);

    const successCount = exportResults.filter(e => e.result?.success).length;
    console.log(`导出成功: ${successCount} 个文件`);

    if (exportResults.some(e => !e.result?.success)) {
      console.log(formatWarning('部分导出失败:'));
      for (const { format, result } of exportResults) {
        if (!result?.success) {
          console.log(`  - ${format}: ${result?.error || '未知错误'}`);
        }
      }
    }

  } catch (error) {
    console.error(formatError(error instanceof Error ? error.message : String(error)));
    process.exit(1);
  }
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
 * 格式化检测结果为文本
 */
function formatResultsAsText(results: any[]): string {
  const lines: string[] = [];
  lines.push('=== 重复用药检测结果 ===');
  lines.push(`检测时间: ${new Date().toLocaleString('zh-CN')}`);
  lines.push(`检测到 ${results.length} 位患者存在重复用药情况`);
  lines.push('');

  for (const result of results) {
    lines.push(`--- 患者: ${result.patientName} (${result.patientId}) ---`);
    lines.push(`风险等级: ${getRiskLevelLabel(result.overallRiskLevel)}`);
    lines.push(`时间窗口: ${result.timeWindowDays} 天`);
    lines.push(`重复用药项: ${result.duplicateItems.length} 项`);
    lines.push('');

    for (const item of result.duplicateItems) {
      lines.push(`  药品: ${item.drugName}`);
      lines.push(`  ATC编码: ${item.atcCode}`);
      lines.push(`  风险: ${getRiskLevelLabel(item.riskLevel)}`);
      lines.push(`  说明: ${item.riskDescription}`);
      lines.push(`  处方记录:`);
      for (const p of item.prescriptions) {
        lines.push(`    - ${p.hospitalName} | ${p.prescriptionDate} | ${p.drugName}`);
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
 * CLI主入口
 */
export async function runCli(): Promise<void> {
  const program = createCliProgram();
  await program.parseAsync(process.argv);
}

// 如果直接运行此文件，启动CLI
if (require.main === module) {
  runCli().catch(error => {
    console.error('CLI运行失败:', error);
    process.exit(1);
  });
}
