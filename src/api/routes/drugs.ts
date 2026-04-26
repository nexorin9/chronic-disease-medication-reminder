/**
 * 药品查询接口路由
 * GET /api/drugs - 获取药品列表
 * GET /api/drugs/:atcCode - 按ATC编码查询药品
 * GET /api/drugs/search - 按名称搜索药品
 */

import { Router, Request, Response, NextFunction } from 'express';
import {
  DrugAtcCode,
  ApiResponse
} from '../../types';
import {
  getAtcCodes,
  getDrugByAtcCode,
  getDrugsByAtcPrefix,
  searchDrugs,
  getAtcLevelPrefix
} from '../../loaders/atcLoader';

const router = Router();

/**
 * 药品列表查询参数
 */
interface DrugsQueryParams {
  /** 页码，默认1 */
  page?: string;
  /** 每页数量，默认20，最大100 */
  limit?: string;
  /** ATC分类前缀过滤 */
  atcPrefix?: string;
  /** 药理分类过滤 */
  category?: string;
}

/**
 * 药品搜索查询参数
 */
interface DrugSearchParams {
  /** 搜索关键词（药品名称或ATC编码） */
  name?: string;
  /** 返回结果数量限制，默认10，最大50 */
  limit?: string;
}

/**
 * ATC分类层级信息
 */
interface AtcLevelInfo {
  level: number;
  code: string;
  name: string;
}

/**
 * 药品详情（包含ATC层级信息）
 */
interface DrugDetail extends DrugAtcCode {
  atcLevels: AtcLevelInfo[];
}

/**
 * 构建ATC层级信息
 * @param drug 药品ATC信息
 * @returns ATC层级信息数组
 */
function buildAtcLevels(drug: DrugAtcCode): AtcLevelInfo[] {
  const levels: AtcLevelInfo[] = [];

  if (drug.atcLevel1) {
    levels.push({
      level: 1,
      code: getAtcLevelPrefix(drug.atcCode, 1),
      name: drug.atcLevel1
    });
  }

  if (drug.atcLevel2) {
    levels.push({
      level: 2,
      code: getAtcLevelPrefix(drug.atcCode, 2),
      name: drug.atcLevel2
    });
  }

  if (drug.atcLevel3) {
    levels.push({
      level: 3,
      code: getAtcLevelPrefix(drug.atcCode, 3),
      name: drug.atcLevel3
    });
  }

  if (drug.atcLevel4) {
    levels.push({
      level: 4,
      code: getAtcLevelPrefix(drug.atcCode, 4),
      name: drug.atcLevel4
    });
  }

  if (drug.atcLevel5) {
    levels.push({
      level: 5,
      code: drug.atcCode,
      name: drug.atcLevel5
    });
  }

  return levels;
}

/**
 * 构建药品详情
 * @param drug 药品ATC信息
 * @returns 药品详情
 */
function buildDrugDetail(drug: DrugAtcCode): DrugDetail {
  return {
    ...drug,
    atcLevels: buildAtcLevels(drug)
  };
}

/**
 * GET /api/drugs
 * 获取药品列表（支持分页和过滤）
 *
 * 查询参数:
 * - page: 页码，默认1
 * - limit: 每页数量，默认20，最大100
 * - atcPrefix: ATC分类前缀过滤
 * - category: 药理分类过滤
 *
 * 响应:
 * {
 *   "success": true,
 *   "data": {
 *     "drugs": [...],
 *     "pagination": {
 *       "page": 1,
 *       "limit": 20,
 *       "total": 64,
 *       "totalPages": 4
 *     }
 *   },
 *   "timestamp": "..."
 * }
 */
router.get('/', (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = req.query as DrugsQueryParams;

    // 解析分页参数
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '20', 10)));

    // 获取药品数据
    let drugs = getAtcCodes();

    // 按ATC前缀过滤
    if (query.atcPrefix) {
      drugs = getDrugsByAtcPrefix(query.atcPrefix.toUpperCase());
    }

    // 按药理分类过滤
    if (query.category) {
      const categoryLower = query.category.toLowerCase();
      drugs = drugs.filter(drug =>
        drug.pharmacologicalCategory &&
        drug.pharmacologicalCategory.toLowerCase().includes(categoryLower)
      );
    }

    // 计算分页
    const total = drugs.length;
    const totalPages = Math.ceil(total / limit);
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedDrugs = drugs.slice(startIndex, endIndex);

    // 构建响应
    const response: ApiResponse<{
      drugs: DrugAtcCode[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
      };
    }> = {
      success: true,
      data: {
        drugs: paginatedDrugs,
        pagination: {
          page,
          limit,
          total,
          totalPages
        }
      },
      timestamp: new Date().toISOString()
    };

    res.setHeader('X-Total-Count', total);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/drugs/search
 * 按药品名称或ATC编码搜索
 *
 * 查询参数:
 * - name: 搜索关键词（必需）
 * - limit: 返回结果数量限制，默认10，最大50
 *
 * 响应:
 * {
 *   "success": true,
 *   "data": {
 *     "keyword": "氨氯地平",
 *     "drugs": [...],
 *     "count": 5
 *   },
 *   "timestamp": "..."
 * }
 */
router.get('/search', (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = req.query as DrugSearchParams;

    // 验证搜索关键词
    if (!query.name || query.name.trim().length === 0) {
      const response: ApiResponse<null> = {
        success: false,
        error: '缺少搜索关键词 name 参数',
        errorCode: 'MISSING_KEYWORD',
        timestamp: new Date().toISOString()
      };
      res.status(400).json(response);
      return;
    }

    // 解析限制参数
    const limit = Math.min(50, Math.max(1, parseInt(query.limit || '10', 10)));
    const keyword = query.name.trim();

    // 执行搜索
    const drugs = searchDrugs(keyword, limit);

    // 构建响应
    const response: ApiResponse<{
      keyword: string;
      drugs: DrugAtcCode[];
      count: number;
    }> = {
      success: true,
      data: {
        keyword,
        drugs,
        count: drugs.length
      },
      timestamp: new Date().toISOString()
    };

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/drugs/:atcCode
 * 按ATC编码获取药品详情
 *
 * 路径参数:
 * - atcCode: ATC编码（如 C08CA01）
 *
 * 响应:
 * {
 *   "success": true,
 *   "data": {
 *     "atcCode": "C08CA01",
 *     "drugName": "氨氯地平",
 *     "atcLevel1": "心血管系统",
 *     "atcLevel2": "钙通道阻滞剂",
 *     "atcLevel3": "选择性钙通道阻滞剂",
 *     "atcLevel4": "二氢吡啶衍生物",
 *     "atcLevel5": "氨氯地平",
 *     "pharmacologicalCategory": "钙通道阻滞剂",
 *     "atcLevels": [
 *       { "level": 1, "code": "C", "name": "心血管系统" },
 *       { "level": 2, "code": "C08", "name": "钙通道阻滞剂" },
 *       ...
 *     ]
 *   },
 *   "timestamp": "..."
 * }
 */
router.get('/:atcCode', (req: Request, res: Response, next: NextFunction) => {
  try {
    const atcCodeParam = req.params.atcCode;
    const atcCode = (typeof atcCodeParam === 'string' ? atcCodeParam : String(atcCodeParam)).toUpperCase();

    // 验证ATC编码格式
    if (!atcCode || atcCode.length < 1) {
      const response: ApiResponse<null> = {
        success: false,
        error: 'ATC编码格式无效',
        errorCode: 'INVALID_ATC_CODE',
        timestamp: new Date().toISOString()
      };
      res.status(400).json(response);
      return;
    }

    // 查询药品
    const drug = getDrugByAtcCode(atcCode);

    if (!drug) {
      const response: ApiResponse<null> = {
        success: false,
        error: `未找到ATC编码为 ${atcCode} 的药品`,
        errorCode: 'DRUG_NOT_FOUND',
        timestamp: new Date().toISOString()
      };
      res.status(404).json(response);
      return;
    }

    // 构建药品详情
    const drugDetail = buildDrugDetail(drug);

    // 构建响应
    const response: ApiResponse<DrugDetail> = {
      success: true,
      data: drugDetail,
      timestamp: new Date().toISOString()
    };

    res.json(response);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/drugs/stats
 * 获取药品数据库统计信息
 */
router.get('/stats/overview', (req: Request, res: Response) => {
  try {
    const drugs = getAtcCodes();

    // 统计ATC 1级分类
    const atc1Categories = new Map<string, { code: string; name: string; count: number }>();
    for (const drug of drugs) {
      const code = getAtcLevelPrefix(drug.atcCode, 1);
      if (code && drug.atcLevel1) {
        const existing = atc1Categories.get(code);
        if (existing) {
          existing.count++;
        } else {
          atc1Categories.set(code, { code, name: drug.atcLevel1, count: 1 });
        }
      }
    }

    // 统计药理分类
    const pharmacologicalCategories = new Map<string, number>();
    for (const drug of drugs) {
      if (drug.pharmacologicalCategory) {
        const count = pharmacologicalCategories.get(drug.pharmacologicalCategory) || 0;
        pharmacologicalCategories.set(drug.pharmacologicalCategory, count + 1);
      }
    }

    const response: ApiResponse<{
      totalDrugs: number;
      atc1Categories: Array<{ code: string; name: string; count: number }>;
      topPharmacologicalCategories: Array<{ name: string; count: number }>;
    }> = {
      success: true,
      data: {
        totalDrugs: drugs.length,
        atc1Categories: Array.from(atc1Categories.values()).sort((a, b) => b.count - a.count),
        topPharmacologicalCategories: Array.from(pharmacologicalCategories.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
      },
      timestamp: new Date().toISOString()
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : '获取统计信息失败',
      errorCode: 'STATS_ERROR',
      timestamp: new Date().toISOString()
    };
    res.status(500).json(response);
  }
});

/**
 * 错误处理中间件
 */
router.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('药品查询接口错误:', err);

  const response: ApiResponse<null> = {
    success: false,
    error: err.message || '服务器内部错误',
    errorCode: 'INTERNAL_ERROR',
    timestamp: new Date().toISOString()
  };

  res.status(500).json(response);
});

export default router;
