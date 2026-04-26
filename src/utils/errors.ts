/**
 * 统一错误处理模块
 * 定义自定义错误类、错误码和错误格式化函数
 */

/**
 * 错误码枚举
 */
export enum ErrorCode {
  // 数据加载错误 (1xxx)
  DATA_LOAD_ERROR = 'E1001',
  FILE_NOT_FOUND = 'E1002',
  INVALID_DATA_FORMAT = 'E1003',
  MISSING_REQUIRED_FIELD = 'E1004',
  PARSE_ERROR = 'E1005',

  // 检测错误 (2xxx)
  DETECTION_ERROR = 'E2001',
  INVALID_TIME_WINDOW = 'E2002',
  INVALID_ATC_LEVEL = 'E2003',
  NO_PRESCRIPTIONS = 'E2004',
  ATC_CODE_NOT_FOUND = 'E2005',

  // 导出错误 (3xxx)
  EXPORT_ERROR = 'E3001',
  PDF_GENERATION_ERROR = 'E3002',
  TEMPLATE_ERROR = 'E3003',
  OUTPUT_PATH_ERROR = 'E3004',

  // 配置错误 (4xxx)
  CONFIG_ERROR = 'E4001',
  INVALID_CONFIG_VALUE = 'E4002',
  MISSING_CONFIG = 'E4003',

  // API错误 (5xxx)
  API_ERROR = 'E5001',
  VALIDATION_ERROR = 'E5002',
  AUTHENTICATION_ERROR = 'E5003',
  RATE_LIMIT_ERROR = 'E5004',

  // 通用错误 (9xxx)
  UNKNOWN_ERROR = 'E9999',
  INTERNAL_ERROR = 'E9998'
}

/**
 * 错误严重程度
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * 基础应用错误类
 */
export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly severity: ErrorSeverity;
  public readonly timestamp: Date;
  public readonly context?: Record<string, unknown>;
  public readonly cause?: Error;

  constructor(
    message: string,
    code: ErrorCode = ErrorCode.UNKNOWN_ERROR,
    severity: ErrorSeverity = ErrorSeverity.MEDIUM,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.severity = severity;
    this.timestamp = new Date();
    this.context = context;
    this.cause = cause;

    // 保持正确的原型链
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /**
   * 转换为JSON格式
   */
  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      severity: this.severity,
      timestamp: this.timestamp.toISOString(),
      context: this.context,
      cause: this.cause?.message
    };
  }
}

/**
 * 数据加载错误
 */
export class DataLoadError extends AppError {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.DATA_LOAD_ERROR,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message, code, ErrorSeverity.HIGH, context, cause);
    this.name = 'DataLoadError';
  }

  /**
   * 文件不存在错误
   */
  static fileNotFound(filePath: string, cause?: Error): DataLoadError {
    return new DataLoadError(
      `数据文件不存在: ${filePath}`,
      ErrorCode.FILE_NOT_FOUND,
      { filePath },
      cause
    );
  }

  /**
   * 数据格式无效错误
   */
  static invalidFormat(filePath: string, reason: string, cause?: Error): DataLoadError {
    return new DataLoadError(
      `数据格式无效: ${filePath} - ${reason}`,
      ErrorCode.INVALID_DATA_FORMAT,
      { filePath, reason },
      cause
    );
  }

  /**
   * 缺少必填字段错误
   */
  static missingField(fieldName: string, recordIndex?: number, cause?: Error): DataLoadError {
    return new DataLoadError(
      `缺少必填字段: ${fieldName}${recordIndex !== undefined ? ` (记录索引: ${recordIndex})` : ''}`,
      ErrorCode.MISSING_REQUIRED_FIELD,
      { fieldName, recordIndex },
      cause
    );
  }

  /**
   * 解析错误
   */
  static parseError(filePath: string, cause?: Error): DataLoadError {
    return new DataLoadError(
      `解析数据文件失败: ${filePath}`,
      ErrorCode.PARSE_ERROR,
      { filePath },
      cause
    );
  }
}

/**
 * 检测错误
 */
export class DetectionError extends AppError {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.DETECTION_ERROR,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message, code, ErrorSeverity.MEDIUM, context, cause);
    this.name = 'DetectionError';
  }

  /**
   * 无效时间窗口错误
   */
  static invalidTimeWindow(days: number, cause?: Error): DetectionError {
    return new DetectionError(
      `无效的时间窗口天数: ${days}，必须为正整数`,
      ErrorCode.INVALID_TIME_WINDOW,
      { timeWindowDays: days },
      cause
    );
  }

  /**
   * 无效ATC层级错误
   */
  static invalidAtcLevel(level: number, cause?: Error): DetectionError {
    return new DetectionError(
      `无效的ATC层级: ${level}，必须为1-5之间的整数`,
      ErrorCode.INVALID_ATC_LEVEL,
      { atcLevel: level },
      cause
    );
  }

  /**
   * 无处方数据错误
   */
  static noPrescriptions(cause?: Error): DetectionError {
    return new DetectionError(
      '没有可检测的处方数据',
      ErrorCode.NO_PRESCRIPTIONS,
      undefined,
      cause
    );
  }

  /**
   * ATC编码未找到错误
   */
  static atcCodeNotFound(drugName: string, cause?: Error): DetectionError {
    return new DetectionError(
      `未找到药品的ATC编码: ${drugName}`,
      ErrorCode.ATC_CODE_NOT_FOUND,
      { drugName },
      cause
    );
  }
}

/**
 * 导出错误
 */
export class ExportError extends AppError {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.EXPORT_ERROR,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message, code, ErrorSeverity.MEDIUM, context, cause);
    this.name = 'ExportError';
  }

  /**
   * PDF生成错误
   */
  static pdfGeneration(outputPath: string, cause?: Error): ExportError {
    return new ExportError(
      `PDF生成失败: ${outputPath}`,
      ErrorCode.PDF_GENERATION_ERROR,
      { outputPath },
      cause
    );
  }

  /**
   * 模板错误
   */
  static templateError(templatePath: string, reason: string, cause?: Error): ExportError {
    return new ExportError(
      `模板处理失败: ${templatePath} - ${reason}`,
      ErrorCode.TEMPLATE_ERROR,
      { templatePath, reason },
      cause
    );
  }

  /**
   * 输出路径错误
   */
  static outputPathError(outputPath: string, cause?: Error): ExportError {
    return new ExportError(
      `输出路径无效或无法写入: ${outputPath}`,
      ErrorCode.OUTPUT_PATH_ERROR,
      { outputPath },
      cause
    );
  }
}

/**
 * 配置错误
 */
export class ConfigError extends AppError {
  constructor(
    message: string,
    code: ErrorCode = ErrorCode.CONFIG_ERROR,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message, code, ErrorSeverity.HIGH, context, cause);
    this.name = 'ConfigError';
  }

  /**
   * 无效配置值错误
   */
  static invalidValue(key: string, value: unknown, expectedType: string, cause?: Error): ConfigError {
    return new ConfigError(
      `配置值无效: ${key} 期望类型 ${expectedType}，实际值为 ${String(value)}`,
      ErrorCode.INVALID_CONFIG_VALUE,
      { key, value, expectedType },
      cause
    );
  }

  /**
   * 缺少配置错误
   */
  static missingConfig(key: string, cause?: Error): ConfigError {
    return new ConfigError(
      `缺少必要配置: ${key}`,
      ErrorCode.MISSING_CONFIG,
      { key },
      cause
    );
  }
}

/**
 * API错误
 */
export class ApiError extends AppError {
  public readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number = 500,
    code: ErrorCode = ErrorCode.API_ERROR,
    context?: Record<string, unknown>,
    cause?: Error
  ) {
    super(message, code, ErrorSeverity.MEDIUM, context, cause);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }

  /**
   * 验证错误
   */
  static validation(message: string, context?: Record<string, unknown>): ApiError {
    return new ApiError(
      message,
      400,
      ErrorCode.VALIDATION_ERROR,
      context
    );
  }

  /**
   * 认证错误
   */
  static authentication(message: string = '认证失败', cause?: Error): ApiError {
    return new ApiError(
      message,
      401,
      ErrorCode.AUTHENTICATION_ERROR,
      undefined,
      cause
    );
  }

  /**
   * 限流错误
   */
  static rateLimit(retryAfter?: number): ApiError {
    return new ApiError(
      '请求过于频繁，请稍后重试',
      429,
      ErrorCode.RATE_LIMIT_ERROR,
      { retryAfter }
    );
  }

  /**
   * 转换为JSON格式（包含HTTP状态码）
   */
  toJSON(): Record<string, unknown> {
    return {
      ...super.toJSON(),
      statusCode: this.statusCode
    };
  }
}

/**
 * 错误格式化选项
 */
export interface ErrorFormatOptions {
  /** 是否包含堆栈信息 */
  includeStack?: boolean;
  /** 是否包含上下文信息 */
  includeContext?: boolean;
  /** 是否包含原因错误 */
  includeCause?: boolean;
  /** 是否使用颜色 */
  useColor?: boolean;
}

/**
 * ANSI颜色代码
 */
const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m'
};

/**
 * 格式化错误为字符串
 * @param error 错误对象
 * @param options 格式化选项
 * @returns 格式化后的字符串
 */
export function formatError(
  error: Error | AppError,
  options: ErrorFormatOptions = {}
): string {
  const {
    includeStack = false,
    includeContext = true,
    includeCause = true,
    useColor = false
  } = options;

  const lines: string[] = [];

  // 错误名称和消息
  const errorName = error instanceof AppError ? error.name : 'Error';
  const colorStart = useColor ? COLORS.red : '';
  const colorEnd = useColor ? COLORS.reset : '';

  lines.push(`${colorStart}[${errorName}]${colorEnd} ${error.message}`);

  // 应用错误额外信息
  if (error instanceof AppError) {
    // 错误码
    const codeColor = useColor ? COLORS.cyan : '';
    lines.push(`  错误码: ${codeColor}${error.code}${colorEnd}`);

    // 严重程度
    const severityColor = error.severity === ErrorSeverity.CRITICAL || error.severity === ErrorSeverity.HIGH
      ? (useColor ? COLORS.red : '')
      : (useColor ? COLORS.yellow : '');
    lines.push(`  严重程度: ${severityColor}${error.severity}${colorEnd}`);

    // 时间戳
    lines.push(`  时间: ${error.timestamp.toISOString()}`);

    // 上下文信息
    if (includeContext && error.context && Object.keys(error.context).length > 0) {
      lines.push('  上下文:');
      for (const [key, value] of Object.entries(error.context)) {
        lines.push(`    ${key}: ${JSON.stringify(value)}`);
      }
    }

    // 原因错误
    if (includeCause && error.cause) {
      const causeColor = useColor ? COLORS.gray : '';
      lines.push(`  原因: ${causeColor}${error.cause.message}${colorEnd}`);
    }
  }

  // 堆栈信息
  if (includeStack && error.stack) {
    const stackColor = useColor ? COLORS.gray : '';
    lines.push(`\n${stackColor}堆栈信息:${colorEnd}`);
    lines.push(error.stack);
  }

  return lines.join('\n');
}

/**
 * 格式化错误为JSON
 * @param error 错误对象
 * @returns JSON对象
 */
export function errorToJson(error: Error | AppError): Record<string, unknown> {
  if (error instanceof AppError) {
    return error.toJSON();
  }

  return {
    name: error.name,
    message: error.message,
    code: ErrorCode.UNKNOWN_ERROR,
    timestamp: new Date().toISOString()
  };
}

/**
 * 格式化错误为API响应格式
 * @param error 错误对象
 * @returns API响应对象
 */
export function errorToApiResponse(error: Error | AppError): {
  success: false;
  error: string;
  errorCode: string;
  timestamp: string;
  details?: Record<string, unknown>;
} {
  if (error instanceof AppError) {
    return {
      success: false,
      error: error.message,
      errorCode: error.code,
      timestamp: error.timestamp.toISOString(),
      details: error.context
    };
  }

  return {
    success: false,
    error: error.message || '未知错误',
    errorCode: ErrorCode.UNKNOWN_ERROR,
    timestamp: new Date().toISOString()
  };
}

/**
 * 获取错误的HTTP状态码
 * @param error 错误对象
 * @returns HTTP状态码
 */
export function getErrorStatusCode(error: Error | AppError): number {
  if (error instanceof ApiError) {
    return error.statusCode;
  }

  if (error instanceof DataLoadError) {
    return 400; // Bad Request
  }

  if (error instanceof ConfigError) {
    return 500; // Internal Server Error
  }

  if (error instanceof DetectionError) {
    return 400; // Bad Request
  }

  if (error instanceof ExportError) {
    return 500; // Internal Server Error
  }

  return 500; // Internal Server Error
}

/**
 * 判断是否为应用错误
 * @param error 错误对象
 * @returns 是否为应用错误
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/**
 * 包装异步函数，捕获错误并转换为应用错误
 * @param fn 异步函数
 * @param errorClass 错误类
 * @param message 错误消息
 * @returns 包装后的函数
 */
export function wrapAsync<T extends (...args: unknown[]) => Promise<unknown>>(
  fn: T,
  errorClass: typeof AppError = AppError,
  message?: string
): T {
  return (async (...args: Parameters<T>) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      const causeError = error instanceof Error ? error : undefined;
      throw new errorClass(
        message || (causeError?.message || '操作失败'),
        ErrorCode.INTERNAL_ERROR,
        ErrorSeverity.MEDIUM,
        undefined,
        causeError
      );
    }
  }) as T;
}

/**
 * 错误处理中间件工厂（用于Express）
 * @param options 选项
 * @returns 错误处理中间件
 */
export function createErrorHandler(options: ErrorFormatOptions = {}) {
  return (
    err: Error,
    req: { method: string; url: string },
    res: {
      status: (code: number) => { json: (body: unknown) => void };
      setHeader: (name: string, value: unknown) => void;
    },
    next: (err?: unknown) => void
  ): void => {
    // 记录错误日志
    console.error(formatError(err, { ...options, includeStack: true }));

    // 获取HTTP状态码
    const statusCode = getErrorStatusCode(err);

    // 设置响应头
    res.setHeader('X-Error-Code', err instanceof AppError ? err.code : ErrorCode.UNKNOWN_ERROR);

    // 发送响应
    res.status(statusCode).json(errorToApiResponse(err));
  };
}

/**
 * 尝试执行函数，捕获错误
 * @param fn 要执行的函数
 * @param fallback 失败时的回退值
 * @returns 执行结果或回退值
 */
export async function tryOr<T>(
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/**
 * 尝试执行同步函数，捕获错误
 * @param fn 要执行的函数
 * @param fallback 失败时的回退值
 * @returns 执行结果或回退值
 */
export function tryOrSync<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
