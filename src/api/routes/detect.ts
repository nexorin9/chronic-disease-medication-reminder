/**
 * 检测接口路由
 * POST /api/detect - 检测重复用药
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  Prescription,
  DuplicateResult,
  ApiResponse,
  DetectionConfig
} from '../../types';
import { detectDuplicates, createDetector } from '../../detector/duplicateDetector';
import { loadPrescriptionsFromJson } from '../../loaders/prescriptionLoader';

const router = Router();

/**
 * 检测请求接口
 */
interface DetectRequest {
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
    /** 高风险阈值，默认3 */
    highRiskThreshold?: number;
    /** 中风险阈值，默认2 */
    mediumRiskThreshold?: number;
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

  const body = data as DetectRequest;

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
 * 构建检测配置
 * @param config 用户提供的配置
 * @returns 检测配置
 */
function buildDetectionConfig(config?: DetectRequest['config']): Partial<DetectionConfig> {
  if (!config) {
    return {};
  }

  const detectionConfig: Partial<DetectionConfig> = {};

  if (typeof config.timeWindowDays === 'number' && config.timeWindowDays > 0) {
    detectionConfig.timeWindowDays = config.timeWindowDays;
  }

  if (typeof config.atcMatchLevel === 'number' && config.atcMatchLevel >= 1 && config.atcMatchLevel <= 5) {
    detectionConfig.atcMatchLevel = config.atcMatchLevel;
  }

  if (typeof config.includeLowRisk === 'boolean') {
    detectionConfig.includeLowRisk = config.includeLowRisk;
  }

  if (typeof config.highRiskThreshold === 'number' && config.highRiskThreshold > 0) {
    detectionConfig.highRiskThreshold = config.highRiskThreshold;
  }

  if (typeof config.mediumRiskThreshold === 'number' && config.mediumRiskThreshold > 0) {
    detectionConfig.mediumRiskThreshold = config.mediumRiskThreshold;
  }

  return detectionConfig;
}

/**
 * POST /api/detect
 * 检测重复用药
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
 *   }
 * }
 *
 * 响应:
 * {
 *   "success": true,
 *   "data": [
 *     {
 *       "patientId": "P001",
 *       "patientName": "张三",
 *       "detectionTime": "2024-01-20T10:30:00.000Z",
 *       "timeWindowDays": 30,
 *       "duplicateItems": [...],
 *       "overallRiskLevel": "medium",
 *       "suggestion": "..."
 *     }
 *   ],
 *   "timestamp": "2024-01-20T10:30:00.000Z"
 * }
 */
router.post('/', (req: Request, res: Response, next: NextFunction) => {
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

    const body = req.body as DetectRequest;
    const prescriptions = validation.prescriptions!;

    // 构建检测配置
    const detectionConfig = buildDetectionConfig(body.config);
    const timeWindowDays = detectionConfig.timeWindowDays || 30;

    // 执行检测
    const results = detectDuplicates(prescriptions, timeWindowDays, detectionConfig);

    // 构建响应
    const response: ApiResponse<DuplicateResult[]> = {
      success: true,
      data: results,
      timestamp: new Date().toISOString()
    };

    // 添加处理信息到响应头
    res.setHeader('X-Processing-Time-Ms', Date.now() - startTime);
    res.setHeader('X-Total-Prescriptions', prescriptions.length);
    res.setHeader('X-Results-Count', results.length);

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/detect/batch
 * 批量检测（支持多个患者分组）
 *
 * 请求体格式同 /api/detect
 * 响应包含更详细的统计信息
 */
router.post('/batch', (req: Request, res: Response, next: NextFunction) => {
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

    const body = req.body as DetectRequest;
    const prescriptions = validation.prescriptions!;

    // 构建检测配置
    const detectionConfig = buildDetectionConfig(body.config);
    const timeWindowDays = detectionConfig.timeWindowDays || 30;

    // 执行检测
    const results = detectDuplicates(prescriptions, timeWindowDays, detectionConfig);

    // 统计信息
    const patientIds = new Set(prescriptions.map(p => p.patientId));
    const hospitalNames = new Set(prescriptions.map(p => p.hospitalName));
    const highRiskCount = results.filter(r => r.overallRiskLevel === 'high').length;
    const mediumRiskCount = results.filter(r => r.overallRiskLevel === 'medium').length;
    const lowRiskCount = results.filter(r => r.overallRiskLevel === 'low').length;

    // 构建响应
    const response: ApiResponse<DuplicateResult[]> & {
      statistics: {
        totalPatients: number;
        totalHospitals: number;
        totalPrescriptions: number;
        resultsCount: number;
        riskDistribution: {
          high: number;
          medium: number;
          low: number;
        };
      };
    } = {
      success: true,
      data: results,
      timestamp: new Date().toISOString(),
      statistics: {
        totalPatients: patientIds.size,
        totalHospitals: hospitalNames.size,
        totalPrescriptions: prescriptions.length,
        resultsCount: results.length,
        riskDistribution: {
          high: highRiskCount,
          medium: mediumRiskCount,
          low: lowRiskCount
        }
      }
    };

    res.setHeader('X-Processing-Time-Ms', Date.now() - startTime);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/detect/stats
 * 获取检测统计信息（基于示例数据）
 */
router.get('/stats', (req: Request, res: Response) => {
  // 返回检测能力说明
  const response: ApiResponse<{
    capabilities: {
      maxPrescriptions: number;
      supportedFormats: string[];
      defaultTimeWindow: number;
      supportedAtcLevels: number[];
    };
    defaultConfig: DetectionConfig;
  }> = {
    success: true,
    data: {
      capabilities: {
        maxPrescriptions: 10000,
        supportedFormats: ['json', 'csv'],
        defaultTimeWindow: 30,
        supportedAtcLevels: [1, 2, 3, 4, 5]
      },
      defaultConfig: {
        timeWindowDays: 30,
        atcMatchLevel: 4,
        includeLowRisk: true,
        highRiskThreshold: 3,
        mediumRiskThreshold: 2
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
  console.error('检测接口错误:', err);

  const response: ApiResponse<null> = {
    success: false,
    error: err.message || '服务器内部错误',
    errorCode: 'INTERNAL_ERROR',
    timestamp: new Date().toISOString()
  };

  res.status(500).json(response);
});

export default router;
