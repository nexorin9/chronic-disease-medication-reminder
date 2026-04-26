/**
 * 药品ATC分类数据加载器
 * 加载药品ATC分类数据，提供查询接口
 */

import * as fs from 'fs';
import * as path from 'path';
import { DrugAtcCode } from '../types';

/**
 * ATC分类数据缓存
 */
let atcCodesCache: DrugAtcCode[] | null = null;

/**
 * 药品名称到ATC编码的映射缓存
 */
let drugNameMapCache: Map<string, DrugAtcCode> | null = null;

/**
 * ATC前缀到药品列表的映射缓存
 */
let atcPrefixMapCache: Map<string, DrugAtcCode[]> | null = null;

/**
 * 加载ATC分类数据
 * @param filePath ATC分类数据文件路径（JSON格式）
 * @returns 药品ATC分类数组
 */
export function loadAtcCodes(filePath: string): DrugAtcCode[] {
  try {
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`ATC分类数据文件不存在: ${filePath}`);
    }

    // 读取文件内容
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(fileContent);

    // 验证数据格式
    if (!data || !data.drugs || !Array.isArray(data.drugs)) {
      throw new Error('ATC分类数据格式无效: 缺少 drugs 数组');
    }

    // 验证每个药品数据
    const atcCodes: DrugAtcCode[] = [];
    for (const drug of data.drugs) {
      if (!drug.atcCode || !drug.drugName) {
        console.warn(`跳过无效药品数据: ${JSON.stringify(drug)}`);
        continue;
      }
      atcCodes.push(drug as DrugAtcCode);
    }

    // 更新缓存
    atcCodesCache = atcCodes;
    drugNameMapCache = null; // 清除依赖缓存
    atcPrefixMapCache = null;

    console.log(`成功加载 ${atcCodes.length} 条ATC分类数据`);
    return atcCodes;
  } catch (error) {
    if (error instanceof Error) {
      console.error(`加载ATC分类数据失败: ${error.message}`);
      throw error;
    }
    throw new Error('加载ATC分类数据时发生未知错误');
  }
}

/**
 * 获取缓存的ATC分类数据
 * 如果缓存为空，尝试从默认路径加载
 * @returns 药品ATC分类数组
 */
export function getAtcCodes(): DrugAtcCode[] {
  if (atcCodesCache) {
    return atcCodesCache;
  }

  // 尝试从默认路径加载
  const defaultPath = path.join(process.cwd(), 'data', 'drug-atc-codes.json');
  if (fs.existsSync(defaultPath)) {
    return loadAtcCodes(defaultPath);
  }

  throw new Error('ATC分类数据未加载，请先调用 loadAtcCodes()');
}

/**
 * 根据药品名称获取ATC编码信息
 * @param drugName 药品名称
 * @returns ATC编码信息，未找到返回 undefined
 */
export function getAtcCodeByDrugName(drugName: string): DrugAtcCode | undefined {
  const atcCodes = getAtcCodes();

  // 构建药品名称映射缓存
  if (!drugNameMapCache) {
    drugNameMapCache = new Map<string, DrugAtcCode>();
    for (const drug of atcCodes) {
      // 使用小写药品名称作为键，支持大小写不敏感查询
      drugNameMapCache.set(drug.drugName.toLowerCase(), drug);
    }
  }

  // 查询（大小写不敏感）
  return drugNameMapCache.get(drugName.toLowerCase());
}

/**
 * 根据ATC编码获取药品信息
 * @param atcCode ATC编码
 * @returns 药品信息，未找到返回 undefined
 */
export function getDrugByAtcCode(atcCode: string): DrugAtcCode | undefined {
  const atcCodes = getAtcCodes();
  return atcCodes.find(drug => drug.atcCode === atcCode);
}

/**
 * 根据ATC前缀获取药品列表
 * @param atcPrefix ATC编码前缀（如 "C08CA" 表示二氢吡啶衍生物）
 * @returns 匹配的药品列表
 */
export function getDrugsByAtcPrefix(atcPrefix: string): DrugAtcCode[] {
  const atcCodes = getAtcCodes();

  // 构建ATC前缀映射缓存
  if (!atcPrefixMapCache) {
    atcPrefixMapCache = new Map<string, DrugAtcCode[]>();
    for (const drug of atcCodes) {
      // 为每个可能的ATC前缀建立索引
      for (let len = 1; len <= drug.atcCode.length; len++) {
        const prefix = drug.atcCode.substring(0, len);
        if (!atcPrefixMapCache.has(prefix)) {
          atcPrefixMapCache.set(prefix, []);
        }
        atcPrefixMapCache.get(prefix)!.push(drug);
      }
    }
  }

  return atcPrefixMapCache.get(atcPrefix) || [];
}

/**
 * 根据ATC层级获取药品列表
 * @param atcLevel ATC层级编码（如 "C08CA" 表示ATC 4级）
 * @returns 匹配的药品列表
 */
export function getDrugsByAtcLevel(atcLevel: string): DrugAtcCode[] {
  return getDrugsByAtcPrefix(atcLevel);
}

/**
 * 检查两个ATC编码是否在同一层级
 * @param atc1 第一个ATC编码
 * @param atc2 第二个ATC编码
 * @param level 比较的层级（1-5）
 * @returns 是否在同一层级
 */
export function isSameAtcLevel(atc1: string, atc2: string, level: number): boolean {
  if (!atc1 || !atc2) {
    return false;
  }

  // ATC编码层级长度：1级=1字符，2级=3字符，3级=4字符，4级=5字符，5级=7字符
  const levelLengths: { [key: number]: number } = {
    1: 1,
    2: 3,
    3: 4,
    4: 5,
    5: 7
  };

  const compareLength = levelLengths[level];
  if (!compareLength) {
    return false;
  }

  // 比较指定层级的编码前缀
  const prefix1 = atc1.substring(0, compareLength);
  const prefix2 = atc2.substring(0, compareLength);

  return prefix1 === prefix2;
}

/**
 * 获取ATC编码的指定层级前缀
 * @param atcCode ATC编码
 * @param level 层级（1-5）
 * @returns 层级前缀
 */
export function getAtcLevelPrefix(atcCode: string, level: number): string {
  const levelLengths: { [key: number]: number } = {
    1: 1,
    2: 3,
    3: 4,
    4: 5,
    5: 7
  };

  const length = levelLengths[level];
  if (!length || !atcCode) {
    return '';
  }

  return atcCode.substring(0, length);
}

/**
 * 获取ATC编码的层级描述
 * @param drug 药品ATC信息
 * @param level 层级（1-5）
 * @returns 层级描述
 */
export function getAtcLevelDescription(drug: DrugAtcCode, level: number): string {
  switch (level) {
    case 1:
      return drug.atcLevel1;
    case 2:
      return drug.atcLevel2;
    case 3:
      return drug.atcLevel3;
    case 4:
      return drug.atcLevel4;
    case 5:
      return drug.atcLevel5;
    default:
      return '';
  }
}

/**
 * 搜索药品（支持模糊匹配）
 * @param keyword 搜索关键词
 * @param limit 返回结果数量限制
 * @returns 匹配的药品列表
 */
export function searchDrugs(keyword: string, limit: number = 10): DrugAtcCode[] {
  const atcCodes = getAtcCodes();
  const lowerKeyword = keyword.toLowerCase();

  const results: DrugAtcCode[] = [];
  for (const drug of atcCodes) {
    // 匹配药品名称或ATC编码
    if (
      drug.drugName.toLowerCase().includes(lowerKeyword) ||
      drug.atcCode.toLowerCase().includes(lowerKeyword) ||
      (drug.pharmacologicalCategory && drug.pharmacologicalCategory.toLowerCase().includes(lowerKeyword))
    ) {
      results.push(drug);
      if (results.length >= limit) {
        break;
      }
    }
  }

  return results;
}

/**
 * 清除缓存
 */
export function clearCache(): void {
  atcCodesCache = null;
  drugNameMapCache = null;
  atcPrefixMapCache = null;
}
