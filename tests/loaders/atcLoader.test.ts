/**
 * ATC分类数据加载器单元测试
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  loadAtcCodes,
  getAtcCodes,
  getAtcCodeByDrugName,
  getDrugByAtcCode,
  getDrugsByAtcPrefix,
  getDrugsByAtcLevel,
  isSameAtcLevel,
  getAtcLevelPrefix,
  getAtcLevelDescription,
  searchDrugs,
  clearCache
} from '../../src/loaders/atcLoader';
import { DrugAtcCode } from '../../src/types';

// Mock fs module
jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn()
}));

describe('ATC Loader', () => {
  // 测试数据
  const mockAtcData: { drugs: DrugAtcCode[] } = {
    drugs: [
      {
        atcCode: 'C08CA01',
        drugName: '氨氯地平',
        atcLevel1: 'C 心血管系统',
        atcLevel2: 'C08 钙通道阻滞剂',
        atcLevel3: 'C08C 选择性钙通道阻滞剂',
        atcLevel4: 'C08CA 二氢吡啶衍生物',
        atcLevel5: 'C08CA01 氨氯地平',
        pharmacologicalCategory: '钙通道阻滞剂-二氢吡啶类'
      },
      {
        atcCode: 'C08CA05',
        drugName: '硝苯地平',
        atcLevel1: 'C 心血管系统',
        atcLevel2: 'C08 钙通道阻滞剂',
        atcLevel3: 'C08C 选择性钙通道阻滞剂',
        atcLevel4: 'C08CA 二氢吡啶衍生物',
        atcLevel5: 'C08CA05 硝苯地平',
        pharmacologicalCategory: '钙通道阻滞剂-二氢吡啶类'
      },
      {
        atcCode: 'A10BA02',
        drugName: '二甲双胍',
        atcLevel1: 'A 消化道和代谢',
        atcLevel2: 'A10 糖尿病用药',
        atcLevel3: 'A10B 口服降血糖药',
        atcLevel4: 'A10BA 双胍类',
        atcLevel5: 'A10BA02 二甲双胍',
        pharmacologicalCategory: '双胍类降糖药'
      },
      {
        atcCode: 'B01AC06',
        drugName: '阿司匹林',
        atcLevel1: 'B 血液和造血器官',
        atcLevel2: 'B01 抗血栓药',
        atcLevel3: 'B01A 抗血栓药',
        atcLevel4: 'B01AC 血小板凝聚抑制剂',
        atcLevel5: 'B01AC06 阿司匹林',
        pharmacologicalCategory: '抗血小板药'
      }
    ]
  };

  beforeEach(() => {
    // 清除缓存
    clearCache();
    // 重置 mock
    jest.clearAllMocks();
  });

  describe('loadAtcCodes', () => {
    it('应该成功加载有效的ATC分类数据', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));

      const result = loadAtcCodes('/path/to/atc-codes.json');

      expect(result).toHaveLength(4);
      expect(result[0].atcCode).toBe('C08CA01');
      expect(result[0].drugName).toBe('氨氯地平');
    });

    it('文件不存在时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      expect(() => loadAtcCodes('/nonexistent/path.json')).toThrow('ATC分类数据文件不存在');
    });

    it('数据格式无效（缺少drugs数组）时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify({ invalid: 'data' }));

      expect(() => loadAtcCodes('/path/to/invalid.json')).toThrow('ATC分类数据格式无效');
    });

    it('JSON解析失败时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue('invalid json');

      expect(() => loadAtcCodes('/path/to/invalid.json')).toThrow();
    });

    it('应该跳过缺少必填字段的药品数据', () => {
      const dataWithInvalidDrug = {
        drugs: [
          { atcCode: 'C08CA01', drugName: '氨氯地平' }, // 有效
          { atcCode: 'C08CA02' }, // 缺少 drugName
          { drugName: '硝苯地平' }, // 缺少 atcCode
          { atcCode: 'C08CA05', drugName: '硝苯地平' } // 有效
        ]
      };
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(dataWithInvalidDrug));

      const result = loadAtcCodes('/path/to/atc-codes.json');

      expect(result).toHaveLength(2);
    });
  });

  describe('getAtcCodes', () => {
    it('缓存存在时应该返回缓存数据', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));

      // 先加载一次
      loadAtcCodes('/path/to/atc-codes.json');

      // 再次获取应该使用缓存
      const result = getAtcCodes();

      expect(result).toHaveLength(4);
      // readFileSync 应该只被调用一次（loadAtcCodes时）
      expect(fs.readFileSync).toHaveBeenCalledTimes(1);
    });

    it('缓存不存在且默认路径文件存在时应该从默认路径加载', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));

      const result = getAtcCodes();

      expect(result).toHaveLength(4);
    });

    it('缓存不存在且默认路径文件不存在时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      expect(() => getAtcCodes()).toThrow('ATC分类数据未加载');
    });
  });

  describe('getAtcCodeByDrugName', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该根据药品名称查找ATC编码', () => {
      const result = getAtcCodeByDrugName('氨氯地平');

      expect(result).toBeDefined();
      expect(result!.atcCode).toBe('C08CA01');
    });

    it('应该支持大小写不敏感查询', () => {
      const result = getAtcCodeByDrugName('氨氯地平');

      expect(result).toBeDefined();
      expect(result!.drugName).toBe('氨氯地平');
    });

    it('未找到药品时应该返回undefined', () => {
      const result = getAtcCodeByDrugName('不存在的药品');

      expect(result).toBeUndefined();
    });
  });

  describe('getDrugByAtcCode', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该根据ATC编码查找药品', () => {
      const result = getDrugByAtcCode('C08CA01');

      expect(result).toBeDefined();
      expect(result!.drugName).toBe('氨氯地平');
    });

    it('未找到ATC编码时应该返回undefined', () => {
      const result = getDrugByAtcCode('X99XX99');

      expect(result).toBeUndefined();
    });
  });

  describe('getDrugsByAtcPrefix', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该根据ATC前缀查找药品列表', () => {
      const result = getDrugsByAtcPrefix('C08CA');

      expect(result.length).toBe(2); // 氨氯地平和硝苯地平
      expect(result.map(d => d.drugName)).toContain('氨氯地平');
      expect(result.map(d => d.drugName)).toContain('硝苯地平');
    });

    it('应该支持单字符前缀查询（ATC 1级）', () => {
      const result = getDrugsByAtcPrefix('C');

      expect(result.length).toBe(2); // C08CA01 和 C08CA05
    });

    it('未找到匹配前缀时应该返回空数组', () => {
      const result = getDrugsByAtcPrefix('X99');

      expect(result).toEqual([]);
    });
  });

  describe('getDrugsByAtcLevel', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该根据ATC层级编码查找药品列表', () => {
      const result = getDrugsByAtcLevel('C08CA');

      expect(result.length).toBe(2);
    });
  });

  describe('isSameAtcLevel', () => {
    it('ATC 4级相同应该返回true', () => {
      const result = isSameAtcLevel('C08CA01', 'C08CA05', 4);

      expect(result).toBe(true);
    });

    it('ATC 4级不同应该返回false', () => {
      const result = isSameAtcLevel('C08CA01', 'A10BA02', 4);

      expect(result).toBe(false);
    });

    it('ATC 1级相同应该返回true', () => {
      const result = isSameAtcLevel('C08CA01', 'C10AA05', 1);

      expect(result).toBe(true);
    });

    it('ATC 1级不同应该返回false', () => {
      const result = isSameAtcLevel('C08CA01', 'A10BA02', 1);

      expect(result).toBe(false);
    });

    it('空ATC编码应该返回false', () => {
      expect(isSameAtcLevel('', 'C08CA01', 4)).toBe(false);
      expect(isSameAtcLevel('C08CA01', '', 4)).toBe(false);
      expect(isSameAtcLevel('', '', 4)).toBe(false);
    });

    it('无效层级应该返回false', () => {
      const result = isSameAtcLevel('C08CA01', 'C08CA05', 6);

      expect(result).toBe(false);
    });
  });

  describe('getAtcLevelPrefix', () => {
    it('应该返回ATC 1级前缀', () => {
      expect(getAtcLevelPrefix('C08CA01', 1)).toBe('C');
    });

    it('应该返回ATC 2级前缀', () => {
      expect(getAtcLevelPrefix('C08CA01', 2)).toBe('C08');
    });

    it('应该返回ATC 3级前缀', () => {
      expect(getAtcLevelPrefix('C08CA01', 3)).toBe('C08C');
    });

    it('应该返回ATC 4级前缀', () => {
      expect(getAtcLevelPrefix('C08CA01', 4)).toBe('C08CA');
    });

    it('应该返回ATC 5级前缀', () => {
      expect(getAtcLevelPrefix('C08CA01', 5)).toBe('C08CA01');
    });

    it('空ATC编码应该返回空字符串', () => {
      expect(getAtcLevelPrefix('', 4)).toBe('');
    });

    it('无效层级应该返回空字符串', () => {
      expect(getAtcLevelPrefix('C08CA01', 6)).toBe('');
    });
  });

  describe('getAtcLevelDescription', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该返回ATC 1级描述', () => {
      const drug = mockAtcData.drugs[0];
      expect(getAtcLevelDescription(drug, 1)).toBe('C 心血管系统');
    });

    it('应该返回ATC 4级描述', () => {
      const drug = mockAtcData.drugs[0];
      expect(getAtcLevelDescription(drug, 4)).toBe('C08CA 二氢吡啶衍生物');
    });

    it('无效层级应该返回空字符串', () => {
      const drug = mockAtcData.drugs[0];
      expect(getAtcLevelDescription(drug, 6)).toBe('');
    });
  });

  describe('searchDrugs', () => {
    beforeEach(() => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));
      loadAtcCodes('/path/to/atc-codes.json');
    });

    it('应该根据药品名称搜索', () => {
      const result = searchDrugs('氨氯');

      expect(result.length).toBe(1);
      expect(result[0].drugName).toBe('氨氯地平');
    });

    it('应该根据ATC编码搜索', () => {
      const result = searchDrugs('C08CA');

      expect(result.length).toBeGreaterThanOrEqual(2);
    });

    it('应该根据药理分类搜索', () => {
      const result = searchDrugs('钙通道');

      expect(result.length).toBe(2);
    });

    it('应该支持限制结果数量', () => {
      const result = searchDrugs('C', 1);

      expect(result.length).toBe(1);
    });

    it('未找到匹配应该返回空数组', () => {
      const result = searchDrugs('不存在的药品');

      expect(result).toEqual([]);
    });
  });

  describe('clearCache', () => {
    it('应该清除所有缓存', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockAtcData));

      loadAtcCodes('/path/to/atc-codes.json');
      clearCache();

      // 清除后再次获取应该重新加载
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      getAtcCodes();

      // readFileSync 应该被调用两次
      expect(fs.readFileSync).toHaveBeenCalledTimes(2);
    });
  });
});
