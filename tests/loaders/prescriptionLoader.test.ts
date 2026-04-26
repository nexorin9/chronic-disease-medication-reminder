/**
 * 处方数据加载器单元测试
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  loadPrescriptionsFromJson,
  loadPrescriptionsFromCsv,
  loadPrescriptions,
  validatePrescription,
  getPrescriptions,
  filterByPatientId,
  filterByHospital,
  filterByDateRange,
  filterByAtcPrefix,
  getPatientIds,
  getHospitalNames,
  groupByPatient,
  clearCache
} from '../../src/loaders/prescriptionLoader';
import { Prescription } from '../../src/types';

// Mock fs module
jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn()
}));

// Mock path module
jest.mock('path', () => ({
  extname: jest.fn(),
  join: jest.fn()
}));

describe('Prescription Loader', () => {
  // 测试数据
  const mockPrescriptions: Prescription[] = [
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-20',
      quantity: 30
    },
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '硝苯地平片',
      atcCode: 'C08CA05',
      hospitalName: '医院B',
      prescriptionDate: '2026-04-25',
      quantity: 30
    },
    {
      patientId: 'P002',
      patientName: '李四',
      drugName: '二甲双胍片',
      atcCode: 'A10BA02',
      hospitalName: '医院A',
      prescriptionDate: '2026-04-15',
      quantity: 60
    },
    {
      patientId: 'P003',
      patientName: '王五',
      drugName: '阿司匹林肠溶片',
      atcCode: 'B01AC06',
      hospitalName: '医院C',
      prescriptionDate: '2026-04-10',
      quantity: 30
    }
  ];

  beforeEach(() => {
    clearCache();
    jest.clearAllMocks();
  });

  describe('validatePrescription', () => {
    it('有效处方应该通过验证', () => {
      const prescription: Partial<Prescription> = {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026-04-20',
        quantity: 30
      };

      const result = validatePrescription(prescription, 0);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('缺少必填字段应该验证失败', () => {
      const prescription: Partial<Prescription> = {
        patientId: 'P001',
        drugName: '氨氯地平片'
        // 缺少其他必填字段
      };

      const result = validatePrescription(prescription, 0);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('数量小于等于0应该验证失败', () => {
      const prescription: Partial<Prescription> = {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026-04-20',
        quantity: 0
      };

      const result = validatePrescription(prescription, 0);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('数量必须大于0'))).toBe(true);
    });

    it('日期格式无效应该验证失败', () => {
      const prescription: Partial<Prescription> = {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026/04/20', // 错误格式
        quantity: 30
      };

      const result = validatePrescription(prescription, 0);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('日期格式无效'))).toBe(true);
    });

    it('正确日期格式应该通过验证', () => {
      const prescription: Partial<Prescription> = {
        patientId: 'P001',
        patientName: '张三',
        drugName: '氨氯地平片',
        atcCode: 'C08CA01',
        hospitalName: '医院A',
        prescriptionDate: '2026-04-20',
        quantity: 30
      };

      const result = validatePrescription(prescription, 0);

      expect(result.valid).toBe(true);
    });
  });

  describe('loadPrescriptionsFromJson', () => {
    it('应该成功加载JSON格式的处方数据（数组格式）', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockPrescriptions));

      const result = loadPrescriptionsFromJson('/path/to/prescriptions.json');

      expect(result).toHaveLength(4);
      expect(result[0].patientId).toBe('P001');
      expect(result[0].drugName).toBe('氨氯地平片');
    });

    it('应该成功加载JSON格式的处方数据（对象格式）', () => {
      const wrappedData = { prescriptions: mockPrescriptions };
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(wrappedData));

      const result = loadPrescriptionsFromJson('/path/to/prescriptions.json');

      expect(result).toHaveLength(4);
    });

    it('文件不存在时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      expect(() => loadPrescriptionsFromJson('/nonexistent/path.json')).toThrow('处方数据文件不存在');
    });

    it('数据格式无效时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify({ invalid: 'data' }));

      expect(() => loadPrescriptionsFromJson('/path/to/invalid.json')).toThrow('处方数据格式无效');
    });

    it('严格模式下无效数据应该抛出错误', () => {
      const invalidPrescriptions = [
        { patientId: 'P001' } // 缺少必填字段
      ];
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(invalidPrescriptions));

      expect(() => loadPrescriptionsFromJson('/path/to/prescriptions.json', true)).toThrow('处方数据验证失败');
    });

    it('非严格模式下应该跳过无效数据', () => {
      const mixedPrescriptions = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '医院A',
          prescriptionDate: '2026-04-20',
          quantity: 30
        },
        { patientId: 'P002' } // 无效记录
      ];
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mixedPrescriptions));

      const result = loadPrescriptionsFromJson('/path/to/prescriptions.json', false);

      expect(result).toHaveLength(1);
    });

    it('应该清洗数据（去除空格、统一大小写）', () => {
      const dirtyPrescriptions = [
        {
          patientId: '  P001  ',
          patientName: '  张三  ',
          drugName: '  氨氯地平片  ',
          atcCode: '  c08ca01  ', // 小写
          hospitalName: '  医院A  ',
          prescriptionDate: '2026-04-20', // 日期格式正确
          quantity: 30
        }
      ];
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(dirtyPrescriptions));

      const result = loadPrescriptionsFromJson('/path/to/prescriptions.json');

      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
      expect(result[0].patientName).toBe('张三');
      expect(result[0].drugName).toBe('氨氯地平片');
      expect(result[0].atcCode).toBe('C08CA01'); // 大写
      expect(result[0].hospitalName).toBe('医院A');
    });
  });

  describe('loadPrescriptionsFromCsv', () => {
    it('应该成功加载CSV格式的处方数据', () => {
      const csvContent = `patientId,patientName,drugName,atcCode,hospitalName,prescriptionDate,quantity
P001,张三,氨氯地平片,C08CA01,医院A,2026-04-20,30
P002,李四,二甲双胍片,A10BA02,医院B,2026-04-25,60`;
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(csvContent);

      const result = loadPrescriptionsFromCsv('/path/to/prescriptions.csv');

      expect(result).toHaveLength(2);
      expect(result[0].patientId).toBe('P001');
      expect(result[1].patientId).toBe('P002');
    });

    it('应该支持中文字段名', () => {
      const csvContent = `患者ID,患者姓名,药品名称,ATC编码,医院名称,开方日期,数量
P001,张三,氨氯地平片,C08CA01,医院A,2026-04-20,30`;
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(csvContent);

      const result = loadPrescriptionsFromCsv('/path/to/prescriptions.csv');

      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
    });

    it('文件不存在时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      expect(() => loadPrescriptionsFromCsv('/nonexistent/path.csv')).toThrow('处方数据文件不存在');
    });

    it('CSV文件只有标题行时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue('patientId,patientName,drugName');

      expect(() => loadPrescriptionsFromCsv('/path/to/empty.csv')).toThrow('CSV文件至少需要包含标题行和一行数据');
    });

    it('应该处理引号包裹的字段', () => {
      const csvContent = `patientId,patientName,drugName,atcCode,hospitalName,prescriptionDate,quantity
"P001","张三","氨氯地平片","C08CA01","医院A","2026-04-20",30`;
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(csvContent);

      const result = loadPrescriptionsFromCsv('/path/to/prescriptions.csv');

      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
    });

    it('应该支持自定义分隔符', () => {
      const csvContent = `patientId;patientName;drugName;atcCode;hospitalName;prescriptionDate;quantity
P001;张三;氨氯地平片;C08CA01;医院A;2026-04-20;30`;
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(csvContent);

      const result = loadPrescriptionsFromCsv('/path/to/prescriptions.csv', ';');

      expect(result).toHaveLength(1);
      expect(result[0].patientId).toBe('P001');
    });
  });

  describe('loadPrescriptions', () => {
    it('应该根据文件扩展名自动选择加载方式', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockPrescriptions));
      (path.extname as jest.Mock).mockReturnValue('.json');

      const result = loadPrescriptions('/path/to/prescriptions.json');

      expect(result).toHaveLength(4);
    });

    it('不支持的文件格式应该抛出错误', () => {
      (path.extname as jest.Mock).mockReturnValue('.xml');

      expect(() => loadPrescriptions('/path/to/prescriptions.xml')).toThrow('不支持的文件格式');
    });
  });

  describe('getPrescriptions', () => {
    it('缓存存在时应该返回缓存数据', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockPrescriptions));

      loadPrescriptionsFromJson('/path/to/prescriptions.json');
      const result = getPrescriptions();

      expect(result).toHaveLength(4);
    });

    it('缓存不存在且默认路径文件存在时应该从默认路径加载', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockPrescriptions));
      (path.join as jest.Mock).mockReturnValue('/default/path/prescriptions.json');

      const result = getPrescriptions();

      expect(result).toHaveLength(4);
    });

    it('缓存不存在且默认路径文件不存在时应该抛出错误', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);
      (path.join as jest.Mock).mockReturnValue('/default/path/prescriptions.json');

      expect(() => getPrescriptions()).toThrow('处方数据未加载');
    });
  });

  describe('filterByPatientId', () => {
    it('应该按患者ID筛选处方', () => {
      const result = filterByPatientId(mockPrescriptions, 'P001');

      expect(result).toHaveLength(2);
      expect(result.every(p => p.patientId === 'P001')).toBe(true);
    });

    it('未找到患者时应该返回空数组', () => {
      const result = filterByPatientId(mockPrescriptions, 'P999');

      expect(result).toEqual([]);
    });
  });

  describe('filterByHospital', () => {
    it('应该按医院名称筛选处方', () => {
      const result = filterByHospital(mockPrescriptions, '医院A');

      expect(result).toHaveLength(2);
      expect(result.every(p => p.hospitalName === '医院A')).toBe(true);
    });

    it('未找到医院时应该返回空数组', () => {
      const result = filterByHospital(mockPrescriptions, '医院Z');

      expect(result).toEqual([]);
    });
  });

  describe('filterByDateRange', () => {
    it('应该按日期范围筛选处方', () => {
      const result = filterByDateRange(mockPrescriptions, '2026-04-15', '2026-04-20');

      expect(result).toHaveLength(2); // 2026-04-15 和 2026-04-20
    });

    it('日期范围外应该返回空数组', () => {
      const result = filterByDateRange(mockPrescriptions, '2026-05-01', '2026-05-31');

      expect(result).toEqual([]);
    });
  });

  describe('filterByAtcPrefix', () => {
    it('应该按ATC编码前缀筛选处方', () => {
      const result = filterByAtcPrefix(mockPrescriptions, 'C08CA');

      expect(result).toHaveLength(2); // C08CA01 和 C08CA05
    });

    it('应该支持大小写不敏感', () => {
      const result = filterByAtcPrefix(mockPrescriptions, 'c08ca');

      expect(result).toHaveLength(2);
    });
  });

  describe('getPatientIds', () => {
    it('应该返回去重的患者ID列表', () => {
      const result = getPatientIds(mockPrescriptions);

      expect(result).toHaveLength(3);
      expect(result).toContain('P001');
      expect(result).toContain('P002');
      expect(result).toContain('P003');
    });
  });

  describe('getHospitalNames', () => {
    it('应该返回去重的医院名称列表', () => {
      const result = getHospitalNames(mockPrescriptions);

      expect(result).toHaveLength(3);
      expect(result).toContain('医院A');
      expect(result).toContain('医院B');
      expect(result).toContain('医院C');
    });
  });

  describe('groupByPatient', () => {
    it('应该按患者分组处方', () => {
      const result = groupByPatient(mockPrescriptions);

      expect(result.size).toBe(3);
      expect(result.get('P001')).toHaveLength(2);
      expect(result.get('P002')).toHaveLength(1);
      expect(result.get('P003')).toHaveLength(1);
    });

    it('空数组应该返回空Map', () => {
      const result = groupByPatient([]);

      expect(result.size).toBe(0);
    });
  });

  describe('clearCache', () => {
    it('应该清除缓存', () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockPrescriptions));

      loadPrescriptionsFromJson('/path/to/prescriptions.json');
      clearCache();

      // 清除后再次获取应该重新加载
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (path.join as jest.Mock).mockReturnValue('/default/path/prescriptions.json');
      getPrescriptions();

      // readFileSync 应该被调用两次
      expect(fs.readFileSync).toHaveBeenCalledTimes(2);
    });
  });
});
