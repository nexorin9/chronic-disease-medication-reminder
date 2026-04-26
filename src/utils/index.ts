/**
 * 工具模块导出
 */

export {
  Logger,
  ChildLogger,
  LogLevel,
  LogEntry,
  LogFormatOptions,
  getLogger,
  resetLogger,
  createLogger,
  log
} from './logger';

export {
  // 错误类
  AppError,
  DataLoadError,
  DetectionError,
  ExportError,
  ConfigError,
  ApiError,
  // 错误码
  ErrorCode,
  // 错误严重程度
  ErrorSeverity,
  // 格式化函数
  formatError,
  errorToJson,
  errorToApiResponse,
  getErrorStatusCode,
  isAppError,
  // 工具函数
  wrapAsync,
  createErrorHandler,
  tryOr,
  tryOrSync,
  // 类型
  ErrorFormatOptions
} from './errors';

export {
  // 索引器
  PrescriptionIndexer,
  PrescriptionIndex,
  // 优化检测器
  OptimizedDuplicateDetector,
  // 内存监控
  MemoryMonitor,
  MemoryStats,
  // 性能测量
  PerformanceTimer,
  PerformanceMetrics,
  // 批量处理
  BatchProcessor,
  BatchResult,
  // 流式处理
  StreamingJsonParser,
  StreamConfig,
  // LRU缓存
  LRUCache,
  // 便捷函数
  createOptimizedDetector,
  getMemoryStats,
  measurePerformance
} from './performance';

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
} from '../validation';
