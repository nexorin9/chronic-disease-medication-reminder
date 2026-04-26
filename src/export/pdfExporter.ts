/**
 * PDF导出模块 - 增强版
 * 将提醒卡生成为可打印的PDF文件
 * 支持中文字体、Logo、二维码占位符
 */

import PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';
import { ReminderCard, RiskLevel, ReminderDrugItem } from '../types';

/**
 * PDF导出配置
 */
export interface PdfExportConfig {
  /** 页面边距 */
  margin?: number;
  /** 字体大小 - 标题 */
  titleFontSize?: number;
  /** 字体大小 - 正文 */
  bodyFontSize?: number;
  /** 字体大小 - 小字 */
  smallFontSize?: number;
  /** 行高倍数 */
  lineHeight?: number;
  /** 是否添加页码 */
  showPageNumber?: boolean;
  /** 自定义字体路径（中文支持） */
  fontPath?: string;
  /** 纸张大小 */
  pageSize?: 'A4' | 'Letter';
  /** 是否显示Logo */
  showLogo?: boolean;
  /** Logo路径 */
  logoPath?: string;
  /** 是否显示二维码 */
  showQrCode?: boolean;
  /** 二维码URL模板 */
  qrCodeUrl?: string;
  /** 主色调 */
  primaryColor?: string;
  /** 强调色 */
  accentColor?: string;
  /** 检测机构名称 */
  organizationName?: string;
}

/**
 * 默认配置
 */
const DEFAULT_PDF_CONFIG: Required<PdfExportConfig> = {
  margin: 50,
  titleFontSize: 18,
  bodyFontSize: 12,
  smallFontSize: 10,
  lineHeight: 1.5,
  showPageNumber: true,
  fontPath: '',
  pageSize: 'A4',
  showLogo: false,
  logoPath: '',
  showQrCode: false,
  qrCodeUrl: '',
  primaryColor: '#1976D2',
  accentColor: '#F57C00',
  organizationName: '门特慢病跨院重复用药提醒系统'
};

/**
 * 颜色定义
 */
const COLORS = {
  black: '#000000',
  darkGray: '#333333',
  gray: '#666666',
  lightGray: '#CCCCCC',
  veryLightGray: '#F5F5F5',
  red: '#D32F2F',
  lightRed: '#FFEBEE',
  orange: '#F57C00',
  lightOrange: '#FFF3E0',
  green: '#388E3C',
  lightGreen: '#E8F5E9',
  blue: '#1976D2',
  lightBlue: '#E3F2FD',
  white: '#FFFFFF'
};

/**
 * 导出提醒卡为PDF文件
 * @param card 提醒卡对象
 * @param outputPath 输出文件路径
 * @param config 配置选项
 * @returns Promise<void>
 */
export async function exportToPdf(
  card: ReminderCard,
  outputPath: string,
  config: Partial<PdfExportConfig> = {}
): Promise<void> {
  const cfg = { ...DEFAULT_PDF_CONFIG, ...config };

  // 确保输出目录存在
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  return new Promise((resolve, reject) => {
    try {
      // 创建PDF文档
      const doc = new PDFDocument({
        size: cfg.pageSize,
        margins: {
          top: cfg.margin,
          bottom: cfg.margin,
          left: cfg.margin,
          right: cfg.margin
        },
        info: {
          Title: `用药提醒卡 - ${card.patientName}`,
          Author: cfg.organizationName,
          Subject: '重复用药检测提醒',
          CreationDate: new Date()
        }
      });

      // 创建写入流
      const stream = fs.createWriteStream(outputPath);
      doc.pipe(stream);

      // 注册中文字体（如果提供）
      if (cfg.fontPath && fs.existsSync(cfg.fontPath)) {
        doc.registerFont('ChineseFont', cfg.fontPath);
        doc.font('ChineseFont');
      }

      let yPosition = cfg.margin;

      // 绘制标题区域（含Logo）
      yPosition = drawHeader(doc, card, yPosition, cfg);

      // 绘制患者信息区域
      yPosition = drawPatientInfo(doc, card, yPosition, cfg);

      // 绘制风险等级区域
      yPosition = drawRiskLevel(doc, card, yPosition, cfg);

      // 绘制重复用药详情区域
      yPosition = drawDuplicateItems(doc, card, yPosition, cfg);

      // 检查是否需要新页面
      if (yPosition > doc.page.height - 250) {
        doc.addPage();
        yPosition = cfg.margin;
      }

      // 绘制建议区域
      yPosition = drawSuggestion(doc, card, yPosition, cfg);

      // 检查是否需要新页面
      if (yPosition > doc.page.height - 180) {
        doc.addPage();
        yPosition = cfg.margin;
      }

      // 绘制免责声明区域
      yPosition = drawDisclaimer(doc, card, yPosition, cfg);

      // 绘制二维码区域（如果启用）
      if (cfg.showQrCode) {
        yPosition = drawQrCodePlaceholder(doc, card, yPosition, cfg);
      }

      // 绘制页脚
      drawFooter(doc, card, cfg);

      // 完成PDF生成
      doc.end();

      stream.on('finish', () => resolve());
      stream.on('error', (err) => reject(err));
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * 绘制标题区域
 */
function drawHeader(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const headerHeight = 50;

  // 绘制标题背景渐变效果
  doc.rect(cfg.margin, y, pageWidth, headerHeight)
    .fill(cfg.primaryColor);

  // 绘制Logo（如果启用且有文件）
  let logoWidth = 0;
  if (cfg.showLogo && cfg.logoPath && fs.existsSync(cfg.logoPath)) {
    try {
      const logoSize = 35;
      doc.image(cfg.logoPath, cfg.margin + 10, y + 7, {
        width: logoSize,
        height: logoSize
      });
      logoWidth = logoSize + 10;
    } catch {
      // Logo加载失败，忽略
    }
  }

  // 绘制标题文字
  doc.fillColor(COLORS.white)
    .fontSize(cfg.titleFontSize)
    .font('Helvetica-Bold')
    .text('门特慢病跨院重复用药提醒卡', cfg.margin + logoWidth + 10, y + 15, {
      width: pageWidth - logoWidth - 20,
      align: 'center'
    });

  // 绘制底部装饰线
  doc.rect(cfg.margin, y + headerHeight, pageWidth, 3)
    .fill(cfg.accentColor);

  return y + headerHeight + 15;
}

/**
 * 绘制患者信息区域
 */
function drawPatientInfo(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const lineHeight = cfg.bodyFontSize * cfg.lineHeight;
  const boxHeight = 75;

  // 绘制信息框背景
  doc.roundedRect(cfg.margin, y, pageWidth, boxHeight, 5)
    .fillAndStroke(COLORS.veryLightGray, COLORS.lightGray);

  // 绘制左侧标签区域
  doc.rect(cfg.margin, y, 100, boxHeight)
    .fill(cfg.primaryColor);

  // 绘制标签文字
  doc.fillColor(COLORS.white)
    .fontSize(cfg.bodyFontSize)
    .font('Helvetica-Bold')
    .text('患者信息', cfg.margin + 15, y + 28, {
      width: 70,
      align: 'center'
    });

  // 绘制患者信息内容
  doc.fillColor(COLORS.black)
    .fontSize(cfg.bodyFontSize)
    .font('Helvetica');

  const contentX = cfg.margin + 115;
  const colWidth = (pageWidth - 130) / 2;

  // 第一行
  doc.text(`患者姓名：${card.patientName}`, contentX, y + 12);
  doc.text(`患者编号：${card.patientId}`, contentX + colWidth, y + 12);

  // 第二行
  doc.text(`提醒日期：${card.reminderDate}`, contentX, y + 12 + lineHeight * 1.2);
  doc.text(`检测窗口：${card.timeWindowDays} 天`, contentX + colWidth, y + 12 + lineHeight * 1.2);

  // 第三行 - 跨院标识
  const hospitals = [...new Set(card.duplicateItems.map(item => item.hospitalName))];
  if (hospitals.length > 1) {
    doc.fillColor(COLORS.orange)
      .font('Helvetica-Bold')
      .text('跨院用药', contentX, y + 12 + lineHeight * 2.4);
    doc.fillColor(COLORS.gray)
      .font('Helvetica')
      .text(`涉及 ${hospitals.length} 家医院`, contentX + 60, y + 12 + lineHeight * 2.4);
  }

  return y + boxHeight + 15;
}

/**
 * 绘制风险等级区域
 */
function drawRiskLevel(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const riskLabel = getRiskLevelLabel(card.overallRiskLevel);
  const riskColor = getRiskLevelColor(card.overallRiskLevel);
  const riskBgColor = getRiskLevelBgColor(card.overallRiskLevel);

  // 绘制风险等级背景
  doc.roundedRect(cfg.margin, y, pageWidth, 35, 5)
    .fill(riskBgColor);

  // 绘制左侧色块
  doc.rect(cfg.margin, y, 8, 35)
    .fill(riskColor);

  // 绘制风险等级图标（使用文字代替）
  const icon = getRiskIcon(card.overallRiskLevel);
  doc.fillColor(riskColor)
    .fontSize(16)
    .font('Helvetica-Bold')
    .text(icon, cfg.margin + 15, y + 9);

  // 绘制风险等级标签
  doc.fillColor(riskColor)
    .fontSize(cfg.bodyFontSize + 2)
    .font('Helvetica-Bold')
    .text(`风险等级：${riskLabel}`, cfg.margin + 40, y + 10);

  // 添加风险说明
  const riskDesc = getRiskLevelDescription(card.overallRiskLevel);
  doc.fillColor(COLORS.gray)
    .fontSize(cfg.smallFontSize)
    .font('Helvetica')
    .text(riskDesc, cfg.margin + 180, y + 12);

  return y + 45;
}

/**
 * 绘制重复用药详情区域
 */
function drawDuplicateItems(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const lineHeight = cfg.bodyFontSize * cfg.lineHeight;

  // 区域标题
  doc.fillColor(cfg.primaryColor)
    .fontSize(cfg.bodyFontSize + 1)
    .font('Helvetica-Bold')
    .text('重复用药详情', cfg.margin, y);

  // 绘制标题下划线
  doc.moveTo(cfg.margin, y + lineHeight + 2)
    .lineTo(cfg.margin + 100, y + lineHeight + 2)
    .stroke(cfg.primaryColor);

  y += lineHeight + 10;

  // 绘制分隔线
  doc.moveTo(cfg.margin, y)
    .lineTo(cfg.margin + pageWidth, y)
    .stroke(COLORS.lightGray);

  y += 10;

  // 按风险等级分组
  const highRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.HIGH);
  const mediumRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.MEDIUM);
  const lowRisk = card.duplicateItems.filter(i => i.riskLevel === RiskLevel.LOW);

  // 绘制高风险项
  if (highRisk.length > 0) {
    y = drawRiskGroup(doc, '高风险项', highRisk, y, cfg, COLORS.red, COLORS.lightRed);
  }

  // 绘制中风险项
  if (mediumRisk.length > 0) {
    y = drawRiskGroup(doc, '中风险项', mediumRisk, y, cfg, COLORS.orange, COLORS.lightOrange);
  }

  // 绘制低风险项
  if (lowRisk.length > 0) {
    y = drawRiskGroup(doc, '低风险项', lowRisk, y, cfg, COLORS.green, COLORS.lightGreen);
  }

  return y + 5;
}

/**
 * 绘制风险分组
 */
function drawRiskGroup(
  doc: PDFKit.PDFDocument,
  label: string,
  items: ReminderDrugItem[],
  y: number,
  cfg: Required<PdfExportConfig>,
  color: string,
  bgColor: string
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const lineHeight = cfg.bodyFontSize * cfg.lineHeight;

  // 分组标题背景
  doc.roundedRect(cfg.margin, y, pageWidth, 25, 3)
    .fill(bgColor);

  // 分组标题
  doc.fillColor(color)
    .fontSize(cfg.bodyFontSize)
    .font('Helvetica-Bold')
    .text(`【${label}】`, cfg.margin + 10, y + 6);

  // 数量标签
  doc.fillColor(COLORS.white)
    .fontSize(cfg.smallFontSize - 1)
    .text(`${items.length}项`, cfg.margin + pageWidth - 45, y + 8, {
      width: 35,
      align: 'center'
    });

  // 绘制数量标签背景
  doc.roundedRect(cfg.margin + pageWidth - 48, y + 5, 36, 16, 3)
    .fill(color);

  // 重新绘制文字（在背景之上）
  doc.fillColor(COLORS.white)
    .fontSize(cfg.smallFontSize - 1)
    .text(`${items.length}`, cfg.margin + pageWidth - 45, y + 8, {
      width: 30,
      align: 'center'
    });

  y += 30;

  // 绘制每个药品项
  for (const item of items) {
    // 检查是否需要换页
    if (y > doc.page.height - 100) {
      doc.addPage();
      y = cfg.margin;
    }

    // 药品卡片背景
    const cardHeight = item.riskDescription ? 55 : 40;
    doc.roundedRect(cfg.margin + 5, y, pageWidth - 10, cardHeight, 3)
      .fillAndStroke(COLORS.white, COLORS.lightGray);

    // 左侧色条
    doc.rect(cfg.margin + 5, y, 4, cardHeight)
      .fill(color);

    // 药品名称
    doc.fillColor(COLORS.darkGray)
      .fontSize(cfg.bodyFontSize)
      .font('Helvetica-Bold')
      .text(item.drugName, cfg.margin + 15, y + 8);

    // 详细信息
    doc.font('Helvetica')
      .fontSize(cfg.smallFontSize)
      .fillColor(COLORS.gray)
      .text(`${item.hospitalName} | ${item.prescriptionDate}`, cfg.margin + 15, y + 26);

    // 风险说明（如果有）
    if (item.riskDescription) {
      doc.fillColor(COLORS.gray)
        .fontSize(cfg.smallFontSize - 1)
        .text(item.riskDescription, cfg.margin + 15, y + 40, {
          width: pageWidth - 40
        });
    }

    y += cardHeight + 5;
  }

  return y + 10;
}

/**
 * 绘制建议区域
 */
function drawSuggestion(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const lineHeight = cfg.bodyFontSize * cfg.lineHeight;

  // 区域标题
  doc.fillColor(cfg.primaryColor)
    .fontSize(cfg.bodyFontSize + 1)
    .font('Helvetica-Bold')
    .text('建议', cfg.margin, y);

  // 绘制标题下划线
  doc.moveTo(cfg.margin, y + lineHeight + 2)
    .lineTo(cfg.margin + 50, y + lineHeight + 2)
    .stroke(cfg.primaryColor);

  y += lineHeight + 10;

  // 建议内容背景
  const suggestionLines = wrapText(card.suggestion, pageWidth - 30, cfg.bodyFontSize);
  const contentHeight = Math.max(suggestionLines.length * lineHeight + 20, 50);

  doc.roundedRect(cfg.margin, y, pageWidth, contentHeight, 5)
    .fillAndStroke(COLORS.lightBlue, COLORS.lightGray);

  // 绘制左侧图标区域
  doc.rect(cfg.margin, y, 30, contentHeight)
    .fill(cfg.primaryColor);

  // 绘制提示图标
  doc.fillColor(COLORS.white)
    .fontSize(14)
    .font('Helvetica-Bold')
    .text('!', cfg.margin + 10, y + contentHeight / 2 - 7);

  // 建议内容
  doc.font('Helvetica')
    .fontSize(cfg.bodyFontSize)
    .fillColor(COLORS.darkGray);

  let textY = y + 10;
  for (const line of suggestionLines) {
    doc.text(line, cfg.margin + 40, textY);
    textY += lineHeight;
  }

  return y + contentHeight + 15;
}

/**
 * 绘制免责声明区域
 */
function drawDisclaimer(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const lineHeight = cfg.smallFontSize * cfg.lineHeight;

  // 区域标题
  doc.fillColor(COLORS.gray)
    .fontSize(cfg.smallFontSize)
    .font('Helvetica-Bold')
    .text('免责声明', cfg.margin, y);

  y += lineHeight + 3;

  // 免责声明内容
  doc.font('Helvetica')
    .fontSize(cfg.smallFontSize - 1)
    .fillColor(COLORS.gray);

  const disclaimerLines = wrapText(card.disclaimer, pageWidth, cfg.smallFontSize - 1);
  for (const line of disclaimerLines) {
    doc.text(line, cfg.margin, y);
    y += lineHeight;
  }

  // 检测机构
  if (card.detectionSource) {
    y += 5;
    doc.font('Helvetica-Bold')
      .text(`检测机构：${card.detectionSource}`, cfg.margin, y);
    y += lineHeight;
  }

  return y + 10;
}

/**
 * 绘制二维码占位符区域
 */
function drawQrCodePlaceholder(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  y: number,
  cfg: Required<PdfExportConfig>
): number {
  const pageWidth = doc.page.width - cfg.margin * 2;
  const qrSize = 60;

  // 二维码区域背景
  doc.roundedRect(cfg.margin + pageWidth - qrSize - 10, y, qrSize + 10, qrSize + 20, 5)
    .fill(COLORS.veryLightGray);

  // 二维码占位符
  doc.rect(cfg.margin + pageWidth - qrSize - 5, y + 5, qrSize, qrSize)
    .fillAndStroke(COLORS.white, COLORS.lightGray);

  // 绘制二维码占位符图案
  const qrX = cfg.margin + pageWidth - qrSize - 5;
  const qrY = y + 5;

  // 绘制简单的二维码图案
  doc.fillColor(COLORS.black);
  const cellSize = 6;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if ((i + j) % 2 === 0) {
        doc.rect(qrX + 5 + i * cellSize, qrY + 5 + j * cellSize, cellSize - 1, cellSize - 1)
          .fill();
      }
    }
  }

  // 绘制中心区域占位符
  doc.rect(qrX + 20, qrY + 20, 20, 20)
    .fill(COLORS.lightGray);

  // 二维码说明文字
  doc.fillColor(COLORS.gray)
    .fontSize(cfg.smallFontSize - 2)
    .font('Helvetica')
    .text('扫码查看详情', cfg.margin + pageWidth - qrSize - 5, y + qrSize + 8, {
      width: qrSize,
      align: 'center'
    });

  return y + qrSize + 25;
}

/**
 * 绘制页脚
 */
function drawFooter(
  doc: PDFKit.PDFDocument,
  card: ReminderCard,
  cfg: Required<PdfExportConfig>
): void {
  const pageWidth = doc.page.width - cfg.margin * 2;

  // 绘制页脚线
  doc.moveTo(cfg.margin, doc.page.height - cfg.margin - 25)
    .lineTo(cfg.margin + pageWidth, doc.page.height - cfg.margin - 25)
    .stroke(COLORS.lightGray);

  // 页脚文字
  doc.fillColor(COLORS.gray)
    .fontSize(cfg.smallFontSize - 2)
    .font('Helvetica')
    .text(
      `生成时间：${new Date().toLocaleString('zh-CN')}`,
      cfg.margin,
      doc.page.height - cfg.margin - 18
    );

  // 右侧提示
  doc.text(
    '本提醒卡仅供参考，请咨询专业医生',
    cfg.margin,
    doc.page.height - cfg.margin - 18,
    { width: pageWidth, align: 'right' }
  );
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
 * 获取风险等级颜色
 */
function getRiskLevelColor(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return COLORS.red;
    case RiskLevel.MEDIUM:
      return COLORS.orange;
    case RiskLevel.LOW:
      return COLORS.green;
    default:
      return COLORS.gray;
  }
}

/**
 * 获取风险等级背景颜色
 */
function getRiskLevelBgColor(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return COLORS.lightRed;
    case RiskLevel.MEDIUM:
      return COLORS.lightOrange;
    case RiskLevel.LOW:
      return COLORS.lightGreen;
    default:
      return COLORS.veryLightGray;
  }
}

/**
 * 获取风险图标
 */
function getRiskIcon(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return '!!';
    case RiskLevel.MEDIUM:
      return '!';
    case RiskLevel.LOW:
      return 'i';
    default:
      return '?';
  }
}

/**
 * 获取风险等级描述
 */
function getRiskLevelDescription(level: RiskLevel): string {
  switch (level) {
    case RiskLevel.HIGH:
      return '存在明显重复用药风险，建议立即处理';
    case RiskLevel.MEDIUM:
      return '存在潜在重复用药风险，建议关注';
    case RiskLevel.LOW:
      return '风险较低，建议了解情况';
    default:
      return '';
  }
}

/**
 * 文本换行处理
 */
function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const paragraph of paragraphs) {
    if (paragraph.trim() === '') {
      lines.push('');
      continue;
    }

    // 简单的字符宽度估算（中文字符约为英文的2倍）
    const chars = paragraph.split('');
    let currentLine = '';

    for (const char of chars) {
      const testLine = currentLine + char;
      const width = estimateTextWidth(testLine, fontSize);

      if (width > maxWidth && currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = char;
      } else {
        currentLine = testLine;
      }
    }

    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
  }

  return lines;
}

/**
 * 估算文本宽度
 */
function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const char of text) {
    // 中文字符宽度约为字体大小，英文字符约为字体大小的一半
    if (/[一-龥]/.test(char)) {
      width += fontSize;
    } else {
      width += fontSize * 0.5;
    }
  }
  return width;
}

/**
 * 批量导出提醒卡为PDF
 * @param cards 提醒卡数组
 * @param outputDir 输出目录
 * @param config 配置选项
 * @returns 生成的文件路径数组
 */
export async function exportMultipleToPdf(
  cards: ReminderCard[],
  outputDir: string,
  config: Partial<PdfExportConfig> = {}
): Promise<string[]> {
  const outputPaths: string[] = [];

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const filename = `reminder-card-${card.patientId}-${Date.now()}-${i + 1}.pdf`;
    const outputPath = path.join(outputDir, filename);

    await exportToPdf(card, outputPath, config);
    outputPaths.push(outputPath);
  }

  return outputPaths;
}

/**
 * 导出提醒卡为PDF Buffer
 * @param card 提醒卡对象
 * @param config 配置选项
 * @returns PDF Buffer
 */
export async function exportToPdfBuffer(
  card: ReminderCard,
  config: Partial<PdfExportConfig> = {}
): Promise<Buffer> {
  const cfg = { ...DEFAULT_PDF_CONFIG, ...config };

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: cfg.pageSize,
        margins: {
          top: cfg.margin,
          bottom: cfg.margin,
          left: cfg.margin,
          right: cfg.margin
        }
      });

      // 注册中文字体（如果提供）
      if (cfg.fontPath && fs.existsSync(cfg.fontPath)) {
        doc.registerFont('ChineseFont', cfg.fontPath);
        doc.font('ChineseFont');
      }

      let yPosition = cfg.margin;

      // 绘制所有区域
      yPosition = drawHeader(doc, card, yPosition, cfg);
      yPosition = drawPatientInfo(doc, card, yPosition, cfg);
      yPosition = drawRiskLevel(doc, card, yPosition, cfg);
      yPosition = drawDuplicateItems(doc, card, yPosition, cfg);

      if (yPosition > doc.page.height - 250) {
        doc.addPage();
        yPosition = cfg.margin;
      }

      yPosition = drawSuggestion(doc, card, yPosition, cfg);

      if (yPosition > doc.page.height - 180) {
        doc.addPage();
        yPosition = cfg.margin;
      }

      yPosition = drawDisclaimer(doc, card, yPosition, cfg);

      if (cfg.showQrCode) {
        yPosition = drawQrCodePlaceholder(doc, card, yPosition, cfg);
      }

      drawFooter(doc, card, cfg);

      // 收集Buffer
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
