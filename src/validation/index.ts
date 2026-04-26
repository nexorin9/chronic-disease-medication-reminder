/**
 * 验证模块导出
 */

export {
  // 接口
  ValidationResult,
  ValidationOptions,
  // 字段验证函数
  validateRequiredField,
  validateDateFormat,
  validateAtcCode,
  validatePatientId,
  validateQuantity,
  validateStringLength,
  // 数据验证函数
  validatePrescription,
  validatePrescriptions,
  validateDrugAtcCode,
  validateDetectionConfig,
  validateCliOptions,
  validateApiRequest,
  // 数据清洗函数
  cleanString,
  cleanAtcCode,
  cleanDateString,
  cleanPrescription,
  cleanPrescriptions,
  validateAndCleanPrescriptions,
  // 工具函数
  throwValidationError,
  createValidationReport
} from './validator';
