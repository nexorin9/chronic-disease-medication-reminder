/**
 * 提醒卡接口路由
 * POST /api/reminder/generate - 生成提醒卡
 * GET /api/reminder/pdf/:id - 获取提醒卡PDF
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  Prescription,
  DuplicateResult,
  ReminderCard,
  ApiResponse,
  RiskLevel
} from '../../types';
import { detectDuplicates } from '../../detector/duplicateDetector';
import {
  generateReminderCard,
  generateReminderCards,
  formatReminderCardAsText,
  formatReminderCardAsJson,
  validateReminderCard,
  getReminderCardSummary
} from '../../generator/reminderCardGenerator';
import { exportToPdf, exportToPdfBuffer } from '../../export/pdfExporter';

const router = Router();

/**
 * 提醒卡存储（内存缓存，用于PDF下载）
 * 生产环境应使用数据库或缓存服务
 */
const reminderCardStore = new Map<string, { card: ReminderCard; createdAt: Date }>();

/**
 * 提醒卡生成请求接口
 */
interface ReminderGenerateRequest {
  /** 处方数据数组 */
  prescriptions: Prescription[];
  /** 检测配置（可选） */
  config?: {
    /** 时间窗口（天数），默认30 */
    timeWindowDays?: number;
    /** ATC匹配级别，默认4 */
    atcMatchLevel?: number;
    /** 是否包含低风险项，默认true */
    includeLowRisk?: boolean;
  };
  /** 提醒卡配置（可选） */
  cardConfig?: {
    /** 检测机构名称 */
    detectionSource?: string;
    /** 自定义免责声明 */
    customDisclaimer?: string;
    /** 是否包含详细建议 */
    includeDetailedSuggestion?: boolean;
  };
}

/**
 * 验证处方数据
 * @param data 待验证数据
 * @returns 验证结果
 */
function validatePrescriptions(data: unknown): { valid: boolean; error?: string; prescriptions?: Prescription[] } {
  if (!data) {
    return { valid: false, error: '请求体不能为空' };
  }

  const body = data as ReminderGenerateRequest;

  if (!body.prescriptions) {
    return { valid: false, error: '缺少 prescriptions 字段' };
  }

  if (!Array.isArray(body.prescriptions)) {
    return { valid: false, error: 'prescriptions 必须是数组' };
  }

  if (body.prescriptions.length === 0) {
    return { valid: false, error: 'prescriptions 数组不能为空' };
  }

  // 验证每条处方记录
  for (let i = 0; i < body.prescriptions.length; i++) {
    const p = body.prescriptions[i];
    const errors: string[] = [];

    if (!p.patientId) {
      errors.push('缺少 patientId');
    }
    if (!p.patientName) {
      errors.push('缺少 patientName');
    }
    if (!p.drugName) {
      errors.push('缺少 drugName');
    }
    if (!p.hospitalName) {
      errors.push('缺少 hospitalName');
    }
    if (!p.prescriptionDate) {
      errors.push('缺少 prescriptionDate');
    }

    // 验证日期格式
    if (p.prescriptionDate) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(p.prescriptionDate)) {
        errors.push('prescriptionDate 格式应为 YYYY-MM-DD');
      }
    }

    // 验证数量
    if (p.quantity !== undefined && (typeof p.quantity !== 'number' || p.quantity <= 0)) {
      errors.push('quantity 必须是正数');
    }

    if (errors.length > 0) {
      return {
        valid: false,
        error: `处方记录 [${i}] 验证失败: ${errors.join(', ')}`
      };
    }
  }

  return { valid: true, prescriptions: body.prescriptions };
}

/**
 * 生成唯一ID
 * @returns 唯一ID字符串
 */
function generateUniqueId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 8);
  return `reminder-${timestamp}-${randomPart}`;
}

/**
 * POST /api/reminder/generate
 * 生成提醒卡
 *
 * 请求体:
 * {
 *   "prescriptions": [
 *     {
 *       "patientId": "P001",
 *       "patientName": "张三",
 *       "drugName": "氨氯地平片",
 *       "atcCode": "C08CA01",
 *       "hospitalName": "市人民医院",
 *       "prescriptionDate": "2024-01-15",
 *       "quantity": 30
 *     },
 *     ...
 *   ],
 *   "config": {
 *     "timeWindowDays": 30,
 *     "atcMatchLevel": 4
 *   },
 *   "cardConfig": {
 *     "detectionSource": "XX医院医保办"
 *   }
 * }
 *
 * 响应:
 * {
 *   "success": true,
 *   "data": {
 *     "cardId": "reminder-xxx",
 *     "cards": [
 *       {
 *         "patientName": "张三",
 *         "patientId": "P001",
 *         "reminderDate": "2024-01-20",
 *         "timeWindowDays": 30,
 *         "duplicateItems": [...],
 *         "overallRiskLevel": "medium",
 *         "suggestion": "...",
 *         "disclaimer": "..."
 *       }
 *     ],
 *     "summaries": ["张三：检测到 3 项重复用药，风险等级：中风险，涉及 2 家医院"],
 *     "statistics": {
 *       "totalPatients": 1,
 *       "totalCards": 1,
 *       "riskDistribution": { "high": 0, "medium": 1, "low": 0 }
 *     }
 *   },
 *   "timestamp": "2024-01-20T10:30:00.000Z"
 * }
 */
router.post('/generate', (req: Request, res: Response, next: NextFunction) => {
  try {
    const startTime = Date.now();

    // 验证请求数据
    const validation = validatePrescriptions(req.body);
    if (!validation.valid) {
      const response: ApiResponse<null> = {
        success: false,
        error: validation.error,
        errorCode: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString()
      };
      res.status(400).json(response);
      return;
    }

    const body = req.body as ReminderGenerateRequest;
    const prescriptions = validation.prescriptions!;

    // 构建检测配置
    const timeWindowDays = body.config?.timeWindowDays || 30;
    const detectionConfig = {
      timeWindowDays,
      atcMatchLevel: body.config?.atcMatchLevel || 4,
      includeLowRisk: body.config?.includeLowRisk !== false
    };

    // 执行重复用药检测
    const detectionResults = detectDuplicates(prescriptions, timeWindowDays, detectionConfig);

    // 如果没有检测到重复用药
    if (detectionResults.length === 0) {
      const response: ApiResponse<{
        cardId: string;
        cards: ReminderCard[];
        summaries: string[];
        statistics: {
          totalPatients: number;
          totalCards: number;
          riskDistribution: { high: number; medium: number; low: number };
        };
        message: string;
      }> = {
        success: true,
        data: {
          cardId: '',
          cards: [],
          summaries: [],
          statistics: {
            totalPatients: new Set(prescriptions.map(p => p.patientId)).size,
            totalCards: 0,
            riskDistribution: { high: 0, medium: 0, low: 0 }
          },
          message: '未检测到重复用药风险'
        },
        timestamp: new Date().toISOString()
      };

      res.setHeader('X-Processing-Time-Ms', Date.now() - startTime);
      res.json(response);
      return;
    }

    // 生成提醒卡
    const cardConfig = {
      detectionSource: body.cardConfig?.detectionSource,
      customDisclaimer: body.cardConfig?.customDisclaimer,
      includeDetailedSuggestion: body.cardConfig?.includeDetailedSuggestion !== false
    };

    const cards = generateReminderCards(detectionResults, cardConfig);

    // 生成摘要
    const summaries = cards.map(card => getReminderCardSummary(card));

    // 统计风险分布
    const riskDistribution = {
      high: cards.filter(c => c.overallRiskLevel === RiskLevel.HIGH).length,
      medium: cards.filter(c => c.overallRiskLevel === RiskLevel.MEDIUM).length,
      low: cards.filter(c => c.overallRiskLevel === RiskLevel.LOW).length
    };

    // 生成唯一ID并存储提醒卡（用于PDF下载）
    const cardId = generateUniqueId();
    cards.forEach((card, index) => {
      const id = index === 0 ? cardId : `${cardId}-${index}`;
      reminderCardStore.set(id, { card, createdAt: new Date() });
    });

    // 清理过期的缓存（超过1小时）
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    for (const [id, entry] of reminderCardStore) {
      if (entry.createdAt < oneHourAgo) {
        reminderCardStore.delete(id);
      }
    }

    // 构建响应
    const response: ApiResponse<{
      cardId: string;
      cards: ReminderCard[];
      summaries: string[];
      statistics: {
        totalPatients: number;
        totalCards: number;
        riskDistribution: { high: number; medium: number; low: number };
      };
    }> = {
      success: true,
      data: {
        cardId,
        cards,
        summaries,
        statistics: {
          totalPatients: new Set(prescriptions.map(p => p.patientId)).size,
          totalCards: cards.length,
          riskDistribution
        }
      },
      timestamp: new Date().toISOString()
    };

    res.setHeader('X-Processing-Time-Ms', Date.now() - startTime);
    res.setHeader('X-Total-Prescriptions', prescriptions.length);
    res.setHeader('X-Cards-Count', cards.length);
    res.setHeader('X-Card-Id', cardId);

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/reminder/generate-text
 * 生成提醒卡文本格式
 *
 * 请求体格式同 /api/reminder/generate
 * 响应返回格式化后的文本内容
 */
router.post('/generate-text', (req: Request, res: Response, next: NextFunction) => {
  try {
    const startTime = Date.now();

    // 验证请求数据
    const validation = validatePrescriptions(req.body);
    if (!validation.valid) {
      const response: ApiResponse<null> = {
        success: false,
        error: validation.error,
        errorCode: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString()
      };
      res.status(400).json(response);
      return;
    }

    const body = req.body as ReminderGenerateRequest;
    const prescriptions = validation.prescriptions!;

    // 构建检测配置
    const timeWindowDays = body.config?.timeWindowDays || 30;
    const detectionConfig = {
      timeWindowDays,
      atcMatchLevel: body.config?.atcMatchLevel || 4,
      includeLowRisk: body.config?.includeLowRisk !== false
    };

    // 执行重复用药检测
    const detectionResults = detectDuplicates(prescriptions, timeWindowDays, detectionConfig);

    // 如果没有检测到重复用药
    if (detectionResults.length === 0) {
      const response: ApiResponse<{ text: string; message: string }> = {
        success: true,
        data: {
          text: '',
          message: '未检测到重复用药风险，无需生成提醒卡'
        },
        timestamp: new Date().toISOString()
      };
      res.json(response);
      return;
    }

    // 生成提醒卡
    const cardConfig = {
      detectionSource: body.cardConfig?.detectionSource,
      customDisclaimer: body.cardConfig?.customDisclaimer,
      includeDetailedSuggestion: body.cardConfig?.includeDetailedSuggestion !== false
    };

    const cards = generateReminderCards(detectionResults, cardConfig);

    // 格式化为文本
    const textContents = cards.map(card => formatReminderCardAsText(card));
    const combinedText = textContents.join('\n\n' + '='.repeat(50) + '\n\n');

    const response: ApiResponse<{ text: string; cardsCount: number }> = {
      success: true,
      data: {
        text: combinedText,
        cardsCount: cards.length
      },
      timestamp: new Date().toISOString()
    };

    res.setHeader('X-Processing-Time-Ms', Date.now() - startTime);
    res.setHeader('X-Cards-Count', cards.length);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/reminder/pdf/:id
 * 获取提醒卡PDF文件
 *
 * 路径参数:
 * - id: 提醒卡ID（由 /api/reminder/generate 返回）
 *
 * 查询参数:
 * - download: 是否下载（默认false，即在线预览）
 */
router.get('/pdf/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cardId = req.params.id as string;
    const download = req.query.download === 'true';

    // 查找提醒卡
    const entry = reminderCardStore.get(cardId);

    if (!entry) {
      const response: ApiResponse<null> = {
        success: false,
        error: '提醒卡不存在或已过期，请重新生成',
        errorCode: 'CARD_NOT_FOUND',
        timestamp: new Date().toISOString()
      };
      res.status(404).json(response);
      return;
    }

    const { card } = entry;

    // 生成PDF Buffer
    const pdfBuffer = await exportToPdfBuffer(card);

    // 设置响应头
    const filename = `用药提醒卡-${card.patientName}-${card.reminderDate}.pdf`;
    const encodedFilename = encodeURIComponent(filename);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', pdfBuffer.length);

    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedFilename}`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodedFilename}`);
    }

    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/reminder/:id
 * 获取提醒卡详情（JSON格式）
 */
router.get('/:id', (req: Request, res: Response, next: NextFunction) => {
  try {
    const cardId = req.params.id as string;

    // 查找提醒卡
    const entry = reminderCardStore.get(cardId);

    if (!entry) {
      const response: ApiResponse<null> = {
        success: false,
        error: '提醒卡不存在或已过期，请重新生成',
        errorCode: 'CARD_NOT_FOUND',
        timestamp: new Date().toISOString()
      };
      res.status(404).json(response);
      return;
    }

    const { card, createdAt } = entry;

    const response: ApiResponse<{
      card: ReminderCard;
      createdAt: string;
      expiresAt: string;
    }> = {
      success: true,
      data: {
        card,
        createdAt: createdAt.toISOString(),
        expiresAt: new Date(createdAt.getTime() + 60 * 60 * 1000).toISOString()
      },
      timestamp: new Date().toISOString()
    };

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/reminder/stats
 * 获取提醒卡服务统计信息
 */
router.get('/stats', (req: Request, res: Response) => {
  const response: ApiResponse<{
    cachedCards: number;
    capabilities: {
      maxPrescriptions: number;
      supportedFormats: string[];
      defaultTimeWindow: number;
      pdfSupport: boolean;
    };
  }> = {
    success: true,
    data: {
      cachedCards: reminderCardStore.size,
      capabilities: {
        maxPrescriptions: 10000,
        supportedFormats: ['json', 'text', 'pdf'],
        defaultTimeWindow: 30,
        pdfSupport: true
      }
    },
    timestamp: new Date().toISOString()
  };

  res.json(response);
});

/**
 * 错误处理中间件
 */
router.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('提醒卡接口错误:', err);

  const response: ApiResponse<null> = {
    success: false,
    error: err.message || '服务器内部错误',
    errorCode: 'INTERNAL_ERROR',
    timestamp: new Date().toISOString()
  };

  res.status(500).json(response);
});

export default router;
