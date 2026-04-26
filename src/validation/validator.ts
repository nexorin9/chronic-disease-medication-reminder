/**
 * 输入数据验证和清洗模块
 * 提供处方数据、ATC编码、日期格式等的验证功能
 */

import { Prescription, DrugAtcCode, DetectionConfig, CliOptions, OutputFormat } from '../types';
import { ErrorCode, DataLoadError, ApiError } from '../utils/errors';

/**
 * 验证结果接口
 */
export interface ValidationResult {
  /** 是否验证通过 */
  valid: boolean;
  /** 错误信息列表 */
  errors: string[];
  /** 警告信息列表 */
  warnings: string[];
}

/**
 * 验证选项接口
 */
export interface ValidationOptions {
  /** 是否严格模式（严格模式下警告也视为错误） */
  strict?: boolean;
  /** 是否自动清洗数据 */
  autoClean?: boolean;
  /** 是否允许未来的日期 */
  allowFutureDate?: boolean;
  /** 最大日期范围（天数） */
  maxDateRange?: number;
}

/**
 * 默认验证选项
 */
const DEFAULT_OPTIONS: ValidationOptions = {
  strict: false,
  autoClean: true,
  allowFutureDate: false,
  maxDateRange: 365
};

/**
 * ATC编码正则表达式（7位格式：字母+2数字+2字母+2数字）
 */
const ATC_CODE_REGEX = /^[A-Z]\d{2}[A-Z]{2}\d{2}$/;

/**
 * 日期正则表达式（YYYY-MM-DD）
 */
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 患者ID正则表达式（字母、数字、下划线、短横线）
 */
const PATIENT_ID_REGEX = /^[\w\-]+$/;

/**
 * 创建验证结果
 * @param valid 是否通过
 * @param errors 错误列表
 * @param warnings 警告列表
 * @returns 验证结果
 */
function createResult(valid: boolean, errors: string[] = [], warnings: string[] = []): ValidationResult {
  return { valid, errors, warnings };
}

/**
 * 验证必填字段
 * @param value 字段值
 * @param fieldName 字段名称
 * @param index 记录索引（可选）
 * @returns 错误信息，如果验证通过则为null
 */
export function validateRequiredField(value: unknown, fieldName: string, index?: number): string | null {
  if (value === undefined || value === null || value === '') {
    const prefix = index !== undefined ? `记录 #${index + 1}: ` : '';
    return `${prefix}缺少必填字段 "${fieldName}"`;
  }
  return null;
}

/**
 * 验证日期格式
 * @param dateStr 日期字符串
 * @param options 验证选项
 * @returns 验证结果
 */
export function validateDateFormat(dateStr: string, options: ValidationOptions = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // 检查格式
  if (!DATE_REGEX.test(dateStr)) {
    errors.push(`日期格式无效 "${dateStr}"，应为 YYYY-MM-DD 格式`);
    return createResult(false, errors, warnings);
  }

  // 检查日期是否有效
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    errors.push(`无效日期 "${dateStr}"`);
    return createResult(false, errors, warnings);
  }

  // 检查是否为未来日期
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (!opts.allowFutureDate && date > today) {
    if (opts.strict) {
      errors.push(`日期 "${dateStr}" 为未来日期`);
    } else {
      warnings.push(`日期 "${dateStr}" 为未来日期，请确认`);
    }
  }

  // 检查日期范围
  if (opts.maxDateRange) {
    const minDate = new Date(today);
    minDate.setDate(minDate.getDate() - opts.maxDateRange);
    if (date < minDate) {
      warnings.push(`日期 "${dateStr}" 超出 ${opts.maxDateRange} 天范围，请确认数据准确性`);
    }
  }

  return createResult(errors.length === 0, errors, warnings);
}

/**
 * 验证ATC编码格式
 * @param atcCode ATC编码
 * @param options 验证选项
 * @returns 验证结果
 */
export function validateAtcCode(atcCode: string, options: ValidationOptions = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (!atcCode) {
    errors.push('ATC编码为空');
    return createResult(false, errors, warnings);
  }

  // 清洗：转大写、去除空格
  const cleanedCode = atcCode.trim().toUpperCase();

  // 检查长度
  if (cleanedCode.length !== 7) {
    errors.push(`ATC编码长度不正确 "${atcCode}"，应为7位字符`);
    return createResult(false, errors, warnings);
  }

  // 检查格式
  if (!ATC_CODE_REGEX.test(cleanedCode)) {
    if (opts.strict) {
      errors.push(`ATC编码格式不正确 "${atcCode}"，应为 字母+2数字+2字母+2数字 格式`);
    } else {
      warnings.push(`ATC编码格式可能不正确 "${atcCode}"，应为 字母+2数字+2字母+2数字 格式`);
    }
  }

  return createResult(errors.length === 0, errors, warnings);
}

/**
 * 验证患者ID格式
 * @param patientId 患者ID
 * @returns 验证结果
 */
export function validatePatientId(patientId: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!patientId) {
    errors.push('患者ID为空');
    return createResult(false, errors, warnings);
  }

  const cleaned = patientId.trim();

  // 检查长度
  if (cleaned.length < 1 || cleaned.length > 50) {
    errors.push(`患者ID长度不正确 "${patientId}"，应为1-50个字符`);
    return createResult(false, errors, warnings);
  }

  // 检查格式（允许字母、数字、下划线、短横线）
  if (!PATIENT_ID_REGEX.test(cleaned)) {
    warnings.push(`患者ID "${patientId}" 包含特殊字符，建议使用字母、数字、下划线、短横线`);
  }

  return createResult(true, errors, warnings);
}

/**
 * 验证数量字段
 * @param quantity 数量
 * @param fieldName 字段名称
 * @returns 验证结果
 */
export function validateQuantity(quantity: number, fieldName: string = '数量'): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (quantity === undefined || quantity === null) {
    errors.push(`${fieldName}为空`);
    return createResult(false, errors, warnings);
  }

  if (typeof quantity !== 'number' || isNaN(quantity)) {
    errors.push(`${fieldName}不是有效数字`);
    return createResult(false, errors, warnings);
  }

  if (quantity <= 0) {
    errors.push(`${fieldName}必须大于0，当前值: ${quantity}`);
    return createResult(false, errors, warnings);
  }

  if (quantity > 1000) {
    warnings.push(`${fieldName}值较大 (${quantity})，请确认是否正确`);
  }

  return createResult(true, errors, warnings);
}

/**
 * 验证字符串字段长度
 * @param value 字符串值
 * @param fieldName 字段名称
 * @param maxLength 最大长度
 * @param required 是否必填
 * @returns 验证结果
 */
export function validateStringLength(
  value: string | undefined,
  fieldName: string,
  maxLength: number,
  required: boolean = false
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!value) {
    if (required) {
      errors.push(`缺少必填字段 "${fieldName}"`);
    }
    return createResult(!required, errors, warnings);
  }

  if (value.length > maxLength) {
    warnings.push(`字段 "${fieldName}" 长度超过 ${maxLength} 字符，将被截断`);
  }

  return createResult(true, errors, warnings);
}

/**
 * 清洗字符串：去除两端空格、统一空白字符
 * @param value 字符串值
 * @returns 清洗后的字符串
 */
export function cleanString(value: string | undefined): string {
  if (!value) return '';
  // 去除两端空格，将多个空白字符替换为单个空格
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * 清洗ATC编码：转大写、去除空格
 * @param atcCode ATC编码
 * @returns 清洗后的ATC编码
 */
export function cleanAtcCode(atcCode: string): string {
  return atcCode.trim().toUpperCase().replace(/\s/g, '');
}

/**
 * 清洗日期字符串：标准化为 YYYY-MM-DD 格式
 * @param dateStr 日期字符串
 * @returns 清洗后的日期字符串
 */
export function cleanDateString(dateStr: string): string {
  const cleaned = dateStr.trim();
  // 尝试解析并重新格式化
  const date = new Date(cleaned);
  if (!isNaN(date.getTime())) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return cleaned;
}

/**
 * 验证单条处方数据
 * @param prescription 处方记录
 * @param index 记录索引
 * @param options 验证选项
 * @returns 验证结果
 */
export function validatePrescription(
  prescription: Partial<Prescription>,
  index: number,
  options: ValidationOptions = {}
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const prefix = `记录 #${index + 1}: `;

  // 验证必填字段
  const requiredFields: (keyof Prescription)[] = [
    'patientId',
    'patientName',
    'drugName',
    'atcCode',
    'hospitalName',
    'prescriptionDate',
    'quantity'
  ];

  for (const field of requiredFields) {
    const error = validateRequiredField(prescription[field], field, index);
    if (error) errors.push(error);
  }

  // 验证患者ID
  if (prescription.patientId) {
    const result = validatePatientId(prescription.patientId);
    result.errors.forEach(e => errors.push(prefix + e));
    result.warnings.forEach(w => warnings.push(prefix + w));
  }

  // 验证日期格式
  if (prescription.prescriptionDate) {
    const result = validateDateFormat(prescription.prescriptionDate, opts);
    result.errors.forEach(e => errors.push(prefix + e));
    result.warnings.forEach(w => warnings.push(prefix + w));
  }

  // 验证ATC编码
  if (prescription.atcCode) {
    const result = validateAtcCode(prescription.atcCode, opts);
    result.errors.forEach(e => errors.push(prefix + e));
    result.warnings.forEach(w => warnings.push(prefix + w));
  }

  // 验证数量
  if (prescription.quantity !== undefined) {
    const result = validateQuantity(prescription.quantity);
    result.errors.forEach(e => errors.push(prefix + e));
    result.warnings.forEach(w => warnings.push(prefix + w));
  }

  // 验证可选字段长度
  const optionalFields: { field: keyof Prescription; maxLength: number }[] = [
    { field: 'patientName', maxLength: 50 },
    { field: 'drugName', maxLength: 100 },
    { field: 'hospitalName', maxLength: 100 },
    { field: 'specification', maxLength: 50 },
    { field: 'dosage', maxLength: 100 },
    { field: 'department', maxLength: 50 },
    { field: 'doctorName', maxLength: 50 },
    { field: 'diagnosis', maxLength: 200 }
  ];

  for (const { field, maxLength } of optionalFields) {
    const value = prescription[field] as string | undefined;
    if (value) {
      const result = validateStringLength(value, field, maxLength);
      result.warnings.forEach(w => warnings.push(prefix + w));
    }
  }

  // 严格模式下，警告也视为错误
  const valid = opts.strict ? (errors.length === 0 && warnings.length === 0) : (errors.length === 0);

  return createResult(valid, errors, warnings);
}

/**
 * 验证处方数据数组
 * @param prescriptions 处方数组
 * @param options 验证选项
 * @returns 验证结果
 */
export function validatePrescriptions(
  prescriptions: Partial<Prescription>[],
  options: ValidationOptions = {}
): ValidationResult {
  const allErrors: string[] = [];
  const allWarnings: string[] = [];
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (!Array.isArray(prescriptions)) {
    allErrors.push('处方数据不是数组');
    return createResult(false, allErrors, allWarnings);
  }

  if (prescriptions.length === 0) {
    allWarnings.push('处方数据为空数组');
    return createResult(true, allErrors, allWarnings);
  }

  for (let i = 0; i < prescriptions.length; i++) {
    const result = validatePrescription(prescriptions[i], i, opts);
    allErrors.push(...result.errors);
    allWarnings.push(...result.warnings);
  }

  const valid = opts.strict ? (allErrors.length === 0 && allWarnings.length === 0) : (allErrors.length === 0);

  return createResult(valid, allErrors, allWarnings);
}

/**
 * 清洗单条处方数据
 * @param prescription 处方记录
 * @returns 清洗后的处方记录
 */
export function cleanPrescription(prescription: Partial<Prescription>): Prescription {
  return {
    patientId: cleanString(prescription.patientId) || '',
    patientName: cleanString(prescription.patientName) || '',
    drugName: cleanString(prescription.drugName) || '',
    atcCode: cleanAtcCode(prescription.atcCode || ''),
    hospitalName: cleanString(prescription.hospitalName) || '',
    prescriptionDate: cleanDateString(prescription.prescriptionDate || ''),
    quantity: Number(prescription.quantity) || 0,
    specification: prescription.specification ? cleanString(prescription.specification) : undefined,
    dosage: prescription.dosage ? cleanString(prescription.dosage) : undefined,
    department: prescription.department ? cleanString(prescription.department) : undefined,
    doctorName: prescription.doctorName ? cleanString(prescription.doctorName) : undefined,
    prescriptionId: prescription.prescriptionId ? cleanString(prescription.prescriptionId) : undefined,
    diagnosis: prescription.diagnosis ? cleanString(prescription.diagnosis) : undefined
  };
}

/**
 * 清洗处方数据数组
 * @param prescriptions 处方数组
 * @returns 清洗后的处方数组
 */
export function cleanPrescriptions(prescriptions: Partial<Prescription>[]): Prescription[] {
  return prescriptions.map(cleanPrescription);
}

/**
 * 验证并清洗处方数据
 * @param prescriptions 处方数组
 * @param options 验证选项
 * @returns 验证结果和清洗后的数据
 */
export function validateAndCleanPrescriptions(
  prescriptions: Partial<Prescription>[],
  options: ValidationOptions = {}
): { validation: ValidationResult; cleaned: Prescription[] } {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const validation = validatePrescriptions(prescriptions, opts);

  // 过滤无效记录
  const cleaned: Prescription[] = [];
  for (let i = 0; i < prescriptions.length; i++) {
    const result = validatePrescription(prescriptions[i], i, opts);
    if (result.valid) {
      cleaned.push(opts.autoClean ? cleanPrescription(prescriptions[i]) : prescriptions[i] as Prescription);
    }
  }

  return { validation, cleaned };
}

/**
 * 验证药品ATC分类数据
 * @param drug 药品ATC分类
 * @param index 记录索引
 * @returns 验证结果
 */
export function validateDrugAtcCode(drug: Partial<DrugAtcCode>, index: number): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const prefix = `药品 #${index + 1}: `;

  // 验证必填字段
  if (!drug.atcCode) {
    errors.push(`${prefix}缺少ATC编码`);
  } else {
    const result = validateAtcCode(drug.atcCode);
    result.errors.forEach(e => errors.push(prefix + e));
    result.warnings.forEach(w => warnings.push(prefix + w));
  }

  if (!drug.drugName) {
    errors.push(`${prefix}缺少药品名称`);
  }

  // 验证层级描述
  const levels = ['atcLevel1', 'atcLevel2', 'atcLevel3', 'atcLevel4', 'atcLevel5'] as const;
  for (const level of levels) {
    if (!drug[level]) {
      warnings.push(`${prefix}缺少 ${level} 描述`);
    }
  }

  return createResult(errors.length === 0, errors, warnings);
}

/**
 * 验证检测配置
 * @param config 检测配置
 * @returns 验证结果
 */
export function validateDetectionConfig(config: Partial<DetectionConfig>): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 时间窗口
  if (config.timeWindowDays !== undefined) {
    if (typeof config.timeWindowDays !== 'number' || config.timeWindowDays <= 0) {
      errors.push(`时间窗口必须为正数，当前值: ${config.timeWindowDays}`);
    } else if (config.timeWindowDays > 365) {
      warnings.push(`时间窗口较大 (${config.timeWindowDays} 天)，可能影响性能`);
    }
  }

  // ATC匹配级别
  if (config.atcMatchLevel !== undefined) {
    if (typeof config.atcMatchLevel !== 'number' || config.atcMatchLevel < 1 || config.atcMatchLevel > 5) {
      errors.push(`ATC匹配级别必须为1-5之间的整数，当前值: ${config.atcMatchLevel}`);
    }
  }

  // 风险阈值
  if (config.highRiskThreshold !== undefined) {
    if (typeof config.highRiskThreshold !== 'number' || config.highRiskThreshold < 1) {
      errors.push(`高风险阈值必须为正整数，当前值: ${config.highRiskThreshold}`);
    }
  }

  if (config.mediumRiskThreshold !== undefined) {
    if (typeof config.mediumRiskThreshold !== 'number' || config.mediumRiskThreshold < 1) {
      errors.push(`中风险阈值必须为正整数，当前值: ${config.mediumRiskThreshold}`);
    }
  }

  return createResult(errors.length === 0, errors, warnings);
}

/**
 * 验证CLI选项
 * @param options CLI选项
 * @returns 验证结果
 */
export function validateCliOptions(options: Partial<CliOptions>): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 验证时间窗口
  if (options.timeWindow !== undefined) {
    if (typeof options.timeWindow !== 'number' || options.timeWindow <= 0) {
      errors.push(`时间窗口必须为正数，当前值: ${options.timeWindow}`);
    }
  }

  // 验证ATC级别
  if (options.atcLevel !== undefined) {
    if (typeof options.atcLevel !== 'number' || options.atcLevel < 1 || options.atcLevel > 5) {
      errors.push(`ATC级别必须为1-5之间的整数，当前值: ${options.atcLevel}`);
    }
  }

  // 验证输出格式
  if (options.format !== undefined) {
    const validFormats = [OutputFormat.PDF, OutputFormat.TXT, OutputFormat.JSON];
    if (!validFormats.includes(options.format)) {
      errors.push(`无效的输出格式: ${options.format}，支持: pdf, txt, json`);
    }
  }

  return createResult(errors.length === 0, errors, warnings);
}

/**
 * 验证API请求数据
 * @param data 请求数据
 * @param schema 数据模式描述
 * @returns 验证结果
 */
export function validateApiRequest(
  data: unknown,
  schema: { type: 'array' | 'object'; required?: boolean }
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (data === undefined || data === null) {
    if (schema.required) {
      errors.push('请求数据为空');
    }
    return createResult(!schema.required, errors, warnings);
  }

  if (schema.type === 'array' && !Array.isArray(data)) {
    errors.push('请求数据应为数组');
    return createResult(false, errors, warnings);
  }

  if (schema.type === 'object' && (typeof data !== 'object' || Array.isArray(data))) {
    errors.push('请求数据应为对象');
    return createResult(false, errors, warnings);
  }

  return createResult(true, errors, warnings);
}

/**
 * 抛出验证错误（用于API）
 * @param validation 验证结果
 * @throws ApiError
 */
export function throwValidationError(validation: ValidationResult): void {
  if (!validation.valid) {
    throw ApiError.validation(
      validation.errors.join('; '),
      { errors: validation.errors, warnings: validation.warnings }
    );
  }
}

/**
 * 创建验证报告
 * @param validation 验证结果
 * @returns 格式化的报告字符串
 */
export function createValidationReport(validation: ValidationResult): string {
  const lines: string[] = [];

  lines.push('=== 数据验证报告 ===');
  lines.push(`状态: ${validation.valid ? '✓ 通过' : '✗ 失败'}`);
  lines.push('');

  if (validation.errors.length > 0) {
    lines.push(`错误 (${validation.errors.length}):`);
    validation.errors.forEach(e => lines.push(`  - ${e}`));
    lines.push('');
  }

  if (validation.warnings.length > 0) {
    lines.push(`警告 (${validation.warnings.length}):`);
    validation.warnings.forEach(w => lines.push(`  - ${w}`));
    lines.push('');
  }

  if (validation.errors.length === 0 && validation.warnings.length === 0) {
    lines.push('数据完全有效，无错误或警告。');
  }

  return lines.join('\n');
}
