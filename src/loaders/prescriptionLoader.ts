/**
 * 处方数据加载器
 * 加载处方数据，支持JSON和CSV格式
 */

import * as fs from 'fs';
import * as path from 'path';
import { Prescription } from '../types';

/**
 * 处方数据缓存
 */
let prescriptionsCache: Prescription[] | null = null;

/**
 * 必填字段列表
 */
const REQUIRED_FIELDS: (keyof Prescription)[] = [
  'patientId',
  'patientName',
  'drugName',
  'atcCode',
  'hospitalName',
  'prescriptionDate',
  'quantity'
];

/**
 * 验证处方数据
 * @param prescription 处方记录
 * @param index 记录索引（用于错误提示）
 * @returns 验证结果 { valid: boolean, errors: string[] }
 */
export function validatePrescription(prescription: Partial<Prescription>, index: number): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 检查必填字段
  for (const field of REQUIRED_FIELDS) {
    if (prescription[field] === undefined || prescription[field] === null || prescription[field] === '') {
      errors.push(`记录 #${index + 1}: 缺少必填字段 "${field}"`);
    }
  }

  // 验证数量为正数
  if (prescription.quantity !== undefined && prescription.quantity <= 0) {
    errors.push(`记录 #${index + 1}: 数量必须大于0`);
  }

  // 验证日期格式
  if (prescription.prescriptionDate) {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(prescription.prescriptionDate)) {
      errors.push(`记录 #${index + 1}: 日期格式无效 "${prescription.prescriptionDate}"，应为 YYYY-MM-DD`);
    } else {
      // 验证日期是否有效
      const date = new Date(prescription.prescriptionDate);
      if (isNaN(date.getTime())) {
        errors.push(`记录 #${index + 1}: 无效日期 "${prescription.prescriptionDate}"`);
      }
    }
  }

  // 验证ATC编码格式（基本验证）
  if (prescription.atcCode) {
    const atcRegex = /^[A-Z]\d{2}[A-Z]{2}\d{2}$/;
    if (!atcRegex.test(prescription.atcCode)) {
      console.warn(`记录 #${index + 1}: ATC编码格式可能不正确 "${prescription.atcCode}"`);
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * 从JSON文件加载处方数据
 * @param filePath JSON文件路径
 * @param strict 是否严格模式（严格模式下验证失败会抛出错误）
 * @returns 处方记录数组
 */
export function loadPrescriptionsFromJson(filePath: string, strict: boolean = false): Prescription[] {
  try {
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`处方数据文件不存在: ${filePath}`);
    }

    // 读取文件内容
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(fileContent);

    // 获取处方数组（支持两种格式：直接数组或 { prescriptions: [...] }）
    let prescriptions: Prescription[];
    if (Array.isArray(data)) {
      prescriptions = data;
    } else if (data && data.prescriptions && Array.isArray(data.prescriptions)) {
      prescriptions = data.prescriptions;
    } else {
      throw new Error('处方数据格式无效: 应为数组或包含 prescriptions 数组的对象');
    }

    // 验证每条处方数据
    const validPrescriptions: Prescription[] = [];
    const allErrors: string[] = [];

    for (let i = 0; i < prescriptions.length; i++) {
      const prescription = prescriptions[i];
      const validation = validatePrescription(prescription, i);

      if (validation.valid) {
        // 清洗数据：去除字符串字段两端空格
        const cleanedPrescription: Prescription = {
          patientId: String(prescription.patientId).trim(),
          patientName: String(prescription.patientName).trim(),
          drugName: String(prescription.drugName).trim(),
          atcCode: String(prescription.atcCode).trim().toUpperCase(),
          hospitalName: String(prescription.hospitalName).trim(),
          prescriptionDate: String(prescription.prescriptionDate).trim(),
          quantity: Number(prescription.quantity),
          specification: prescription.specification ? String(prescription.specification).trim() : undefined,
          dosage: prescription.dosage ? String(prescription.dosage).trim() : undefined,
          department: prescription.department ? String(prescription.department).trim() : undefined,
          doctorName: prescription.doctorName ? String(prescription.doctorName).trim() : undefined,
          prescriptionId: prescription.prescriptionId ? String(prescription.prescriptionId).trim() : undefined,
          diagnosis: prescription.diagnosis ? String(prescription.diagnosis).trim() : undefined
        };
        validPrescriptions.push(cleanedPrescription);
      } else {
        allErrors.push(...validation.errors);
        if (!strict) {
          console.warn(`跳过无效处方记录 #${i + 1}: ${validation.errors.join(', ')}`);
        }
      }
    }

    // 严格模式下，有任何错误都抛出异常
    if (strict && allErrors.length > 0) {
      throw new Error(`处方数据验证失败:\n${allErrors.join('\n')}`);
    }

    // 更新缓存
    prescriptionsCache = validPrescriptions;

    console.log(`成功加载 ${validPrescriptions.length} 条处方记录${allErrors.length > 0 ? `，跳过 ${allErrors.length} 条无效记录` : ''}`);
    return validPrescriptions;
  } catch (error) {
    if (error instanceof Error) {
      console.error(`加载处方数据失败: ${error.message}`);
      throw error;
    }
    throw new Error('加载处方数据时发生未知错误');
  }
}

/**
 * 从CSV文件加载处方数据
 * @param filePath CSV文件路径
 * @param delimiter 分隔符（默认逗号）
 * @param strict 是否严格模式
 * @returns 处方记录数组
 */
export function loadPrescriptionsFromCsv(filePath: string, delimiter: string = ',', strict: boolean = false): Prescription[] {
  try {
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`处方数据文件不存在: ${filePath}`);
    }

    // 读取文件内容
    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const lines = fileContent.split(/\r?\n/).filter(line => line.trim());

    if (lines.length < 2) {
      throw new Error('CSV文件至少需要包含标题行和一行数据');
    }

    // 解析标题行
    const headers = parseCsvLine(lines[0], delimiter);
    const headerMap: { [key: string]: number } = {};
    headers.forEach((header, index) => {
      headerMap[header.trim().toLowerCase()] = index;
    });

    // 字段名映射（支持中英文字段名）
    const fieldMapping: { [key: string]: keyof Prescription } = {
      'patientid': 'patientId',
      '患者id': 'patientId',
      '患者编号': 'patientId',
      'patientname': 'patientName',
      '患者姓名': 'patientName',
      'drugname': 'drugName',
      '药品名称': 'drugName',
      '药品名': 'drugName',
      'atccode': 'atcCode',
      'atc编码': 'atcCode',
      'atc': 'atcCode',
      'hospitalname': 'hospitalName',
      '医院名称': 'hospitalName',
      '医院': 'hospitalName',
      'prescriptiondate': 'prescriptionDate',
      '开方日期': 'prescriptionDate',
      '处方日期': 'prescriptionDate',
      '日期': 'prescriptionDate',
      'quantity': 'quantity',
      '数量': 'quantity',
      'specification': 'specification',
      '规格': 'specification',
      'dosage': 'dosage',
      '用法用量': 'dosage',
      'department': 'department',
      '科室': 'department',
      'doctorname': 'doctorName',
      '医生姓名': 'doctorName',
      '医生': 'doctorName',
      'prescriptionid': 'prescriptionId',
      '处方编号': 'prescriptionId',
      'diagnosis': 'diagnosis',
      '诊断': 'diagnosis'
    };

    // 解析数据行
    const prescriptions: Prescription[] = [];
    const allErrors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const values = parseCsvLine(lines[i], delimiter);

      // 构建处方对象
      const prescription: Partial<Prescription> = {};

      for (const [header, index] of Object.entries(headerMap)) {
        const fieldName = fieldMapping[header.toLowerCase()];
        if (fieldName && values[index] !== undefined) {
          const value = values[index].trim();
          if (fieldName === 'quantity') {
            prescription[fieldName] = Number(value);
          } else {
            (prescription as any)[fieldName] = value;
          }
        }
      }

      // 验证处方数据
      const validation = validatePrescription(prescription, i - 1);

      if (validation.valid) {
        // 清洗数据
        const cleanedPrescription: Prescription = {
          patientId: String(prescription.patientId).trim(),
          patientName: String(prescription.patientName).trim(),
          drugName: String(prescription.drugName).trim(),
          atcCode: String(prescription.atcCode).trim().toUpperCase(),
          hospitalName: String(prescription.hospitalName).trim(),
          prescriptionDate: String(prescription.prescriptionDate).trim(),
          quantity: Number(prescription.quantity),
          specification: prescription.specification ? String(prescription.specification).trim() : undefined,
          dosage: prescription.dosage ? String(prescription.dosage).trim() : undefined,
          department: prescription.department ? String(prescription.department).trim() : undefined,
          doctorName: prescription.doctorName ? String(prescription.doctorName).trim() : undefined,
          prescriptionId: prescription.prescriptionId ? String(prescription.prescriptionId).trim() : undefined,
          diagnosis: prescription.diagnosis ? String(prescription.diagnosis).trim() : undefined
        };
        prescriptions.push(cleanedPrescription);
      } else {
        allErrors.push(...validation.errors);
        if (!strict) {
          console.warn(`跳过无效CSV行 #${i + 1}: ${validation.errors.join(', ')}`);
        }
      }
    }

    // 严格模式下，有任何错误都抛出异常
    if (strict && allErrors.length > 0) {
      throw new Error(`CSV处方数据验证失败:\n${allErrors.join('\n')}`);
    }

    // 更新缓存
    prescriptionsCache = prescriptions;

    console.log(`成功从CSV加载 ${prescriptions.length} 条处方记录${allErrors.length > 0 ? `，跳过 ${allErrors.length} 条无效记录` : ''}`);
    return prescriptions;
  } catch (error) {
    if (error instanceof Error) {
      console.error(`加载CSV处方数据失败: ${error.message}`);
      throw error;
    }
    throw new Error('加载CSV处方数据时发生未知错误');
  }
}

/**
 * 解析CSV行（处理引号包裹的字段）
 * @param line CSV行
 * @param delimiter 分隔符
 * @returns 字段数组
 */
function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // 转义的引号
        current += '"';
        i++;
      } else {
        // 切换引号状态
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      // 分隔符
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  // 添加最后一个字段
  result.push(current);

  return result;
}

/**
 * 自动检测文件格式并加载处方数据
 * @param filePath 文件路径
 * @param strict 是否严格模式
 * @returns 处方记录数组
 */
export function loadPrescriptions(filePath: string, strict: boolean = false): Prescription[] {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.json':
      return loadPrescriptionsFromJson(filePath, strict);
    case '.csv':
      return loadPrescriptionsFromCsv(filePath, ',', strict);
    default:
      throw new Error(`不支持的文件格式: ${ext}，仅支持 .json 和 .csv`);
  }
}

/**
 * 获取缓存的处方数据
 * 如果缓存为空，尝试从默认路径加载
 * @returns 处方记录数组
 */
export function getPrescriptions(): Prescription[] {
  if (prescriptionsCache) {
    return prescriptionsCache;
  }

  // 尝试从默认路径加载
  const defaultPath = path.join(process.cwd(), 'data', 'sample-prescriptions.json');
  if (fs.existsSync(defaultPath)) {
    return loadPrescriptionsFromJson(defaultPath);
  }

  throw new Error('处方数据未加载，请先调用 loadPrescriptions() 或 loadPrescriptionsFromJson()');
}

/**
 * 按患者ID筛选处方
 * @param prescriptions 处方数组
 * @param patientId 患者ID
 * @returns 筛选后的处方数组
 */
export function filterByPatientId(prescriptions: Prescription[], patientId: string): Prescription[] {
  return prescriptions.filter(p => p.patientId === patientId);
}

/**
 * 按医院名称筛选处方
 * @param prescriptions 处方数组
 * @param hospitalName 医院名称
 * @returns 筛选后的处方数组
 */
export function filterByHospital(prescriptions: Prescription[], hospitalName: string): Prescription[] {
  return prescriptions.filter(p => p.hospitalName === hospitalName);
}

/**
 * 按时间范围筛选处方
 * @param prescriptions 处方数组
 * @param startDate 开始日期（YYYY-MM-DD）
 * @param endDate 结束日期（YYYY-MM-DD）
 * @returns 筛选后的处方数组
 */
export function filterByDateRange(prescriptions: Prescription[], startDate: string, endDate: string): Prescription[] {
  const start = new Date(startDate);
  const end = new Date(endDate);

  return prescriptions.filter(p => {
    const date = new Date(p.prescriptionDate);
    return date >= start && date <= end;
  });
}

/**
 * 按ATC编码前缀筛选处方
 * @param prescriptions 处方数组
 * @param atcPrefix ATC编码前缀
 * @returns 筛选后的处方数组
 */
export function filterByAtcPrefix(prescriptions: Prescription[], atcPrefix: string): Prescription[] {
  const prefix = atcPrefix.toUpperCase();
  return prescriptions.filter(p => p.atcCode.toUpperCase().startsWith(prefix));
}

/**
 * 获取所有患者ID列表
 * @param prescriptions 处方数组
 * @returns 患者ID数组（去重）
 */
export function getPatientIds(prescriptions: Prescription[]): string[] {
  const patientIds = new Set<string>();
  prescriptions.forEach(p => patientIds.add(p.patientId));
  return Array.from(patientIds);
}

/**
 * 获取所有医院名称列表
 * @param prescriptions 处方数组
 * @returns 医院名称数组（去重）
 */
export function getHospitalNames(prescriptions: Prescription[]): string[] {
  const hospitals = new Set<string>();
  prescriptions.forEach(p => hospitals.add(p.hospitalName));
  return Array.from(hospitals);
}

/**
 * 按患者分组处方
 * @param prescriptions 处方数组
 * @returns 患者ID到处方数组的映射
 */
export function groupByPatient(prescriptions: Prescription[]): Map<string, Prescription[]> {
  const groups = new Map<string, Prescription[]>();

  for (const prescription of prescriptions) {
    const patientId = prescription.patientId;
    if (!groups.has(patientId)) {
      groups.set(patientId, []);
    }
    groups.get(patientId)!.push(prescription);
  }

  return groups;
}

/**
 * 清除缓存
 */
export function clearCache(): void {
  prescriptionsCache = null;
}
