/**
 * 日志模块 - 统一日志记录
 * 支持不同日志级别、输出到文件和控制台
 */

import * as fs from 'fs';
import * as path from 'path';
import { LoggingConfig } from '../config/loader';

/**
 * 日志级别枚举
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3
}

/**
 * 日志级别标签映射
 */
const LOG_LEVEL_LABELS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR'
};

/**
 * 日志级别颜色映射（ANSI颜色码）
 */
const LOG_LEVEL_COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '\x1b[36m',  // 青色
  [LogLevel.INFO]: '\x1b[32m',   // 绿色
  [LogLevel.WARN]: '\x1b[33m',   // 黄色
  [LogLevel.ERROR]: '\x1b[31m'   // 红色
};

/**
 * ANSI重置码
 */
const ANSI_RESET = '\x1b[0m';

/**
 * 日志条目接口
 */
export interface LogEntry {
  /** 时间戳 */
  timestamp: Date;
  /** 日志级别 */
  level: LogLevel;
  /** 日志消息 */
  message: string;
  /** 上下文信息 */
  context?: string;
  /** 额外数据 */
  data?: any;
}

/**
 * 日志格式化选项
 */
export interface LogFormatOptions {
  /** 是否使用颜色 */
  useColor: boolean;
  /** 时间戳格式 */
  timestampFormat: 'iso' | 'locale' | 'custom';
  /** 自定义时间戳格式函数 */
  customTimestampFormat?: (date: Date) => string;
  /** 是否包含上下文 */
  includeContext: boolean;
  /** 是否包含数据 */
  includeData: boolean;
}

/**
 * 默认日志格式化选项
 */
const DEFAULT_FORMAT_OPTIONS: LogFormatOptions = {
  useColor: true,
  timestampFormat: 'iso',
  includeContext: true,
  includeData: true
};

/**
 * 日志器类
 */
export class Logger {
  private config: LoggingConfig;
  private formatOptions: LogFormatOptions;
  private logBuffer: LogEntry[] = [];
  private currentFileSize: number = 0;
  private currentFileIndex: number = 0;
  private logDir: string = '';
  private logFileName: string = '';

  /**
   * 构造函数
   * @param config 日志配置
   * @param formatOptions 格式化选项（可选）
   */
  constructor(config: LoggingConfig, formatOptions?: Partial<LogFormatOptions>) {
    this.config = config;
    this.formatOptions = { ...DEFAULT_FORMAT_OPTIONS, ...formatOptions };

    // 初始化日志文件
    if (this.config.file && this.config.filePath) {
      this.initLogFile();
    }
  }

  /**
   * 初始化日志文件
   */
  private initLogFile(): void {
    const logPath = path.resolve(this.config.filePath);
    this.logDir = path.dirname(logPath);
    this.logFileName = path.basename(logPath);

    // 创建日志目录
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }

    // 检查现有日志文件大小
    const fullPath = path.join(this.logDir, this.logFileName);
    if (fs.existsSync(fullPath)) {
      const stats = fs.statSync(fullPath);
      this.currentFileSize = stats.size;
    }
  }

  /**
   * 获取日志级别枚举值
   * @param level 日志级别字符串
   * @returns 日志级别枚举值
   */
  private getLogLevel(level: string): LogLevel {
    switch (level.toLowerCase()) {
      case 'debug':
        return LogLevel.DEBUG;
      case 'info':
        return LogLevel.INFO;
      case 'warn':
        return LogLevel.WARN;
      case 'error':
        return LogLevel.ERROR;
      default:
        return LogLevel.INFO;
    }
  }

  /**
   * 检查是否应该输出该级别的日志
   * @param level 日志级别
   * @returns 是否应该输出
   */
  private shouldLog(level: LogLevel): boolean {
    const configLevel = this.getLogLevel(this.config.level);
    return level >= configLevel;
  }

  /**
   * 格式化时间戳
   * @param date 日期对象
   * @returns 格式化后的时间戳字符串
   */
  private formatTimestamp(date: Date): string {
    switch (this.formatOptions.timestampFormat) {
      case 'iso':
        return date.toISOString();
      case 'locale':
        return date.toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        });
      case 'custom':
        return this.formatOptions.customTimestampFormat
          ? this.formatOptions.customTimestampFormat(date)
          : date.toISOString();
      default:
        return date.toISOString();
    }
  }

  /**
   * 格式化日志条目
   * @param entry 日志条目
   * @param useColor 是否使用颜色
   * @returns 格式化后的日志字符串
   */
  private formatEntry(entry: LogEntry, useColor: boolean = false): string {
    const timestamp = this.formatTimestamp(entry.timestamp);
    const levelLabel = LOG_LEVEL_LABELS[entry.level];

    let levelDisplay: string;
    if (useColor) {
      const color = LOG_LEVEL_COLORS[entry.level];
      levelDisplay = `${color}[${levelLabel}]${ANSI_RESET}`;
    } else {
      levelDisplay = `[${levelLabel}]`;
    }

    let message = `${timestamp} ${levelDisplay}`;

    if (this.formatOptions.includeContext && entry.context) {
      message += ` [${entry.context}]`;
    }

    message += ` ${entry.message}`;

    if (this.formatOptions.includeData && entry.data !== undefined) {
      if (typeof entry.data === 'object') {
        message += ` ${JSON.stringify(entry.data)}`;
      } else {
        message += ` ${entry.data}`;
      }
    }

    return message;
  }

  /**
   * 写入日志到文件
   * @param entry 日志条目
   */
  private writeToFile(entry: LogEntry): void {
    if (!this.config.file || !this.config.filePath) {
      return;
    }

    const logLine = this.formatEntry(entry, false) + '\n';
    const logBytes = Buffer.byteLength(logLine, 'utf-8');

    // 检查是否需要轮转日志文件
    if (this.currentFileSize + logBytes > this.config.maxFileSize) {
      this.rotateLogFile();
    }

    const fullPath = path.join(this.logDir, this.logFileName);
    fs.appendFileSync(fullPath, logLine, 'utf-8');
    this.currentFileSize += logBytes;
  }

  /**
   * 轮转日志文件
   */
  private rotateLogFile(): void {
    const baseName = path.parse(this.logFileName).name;
    const ext = path.parse(this.logFileName).ext;

    // 删除最旧的日志文件
    const oldestFile = path.join(this.logDir, `${baseName}.${this.config.maxFiles}${ext}`);
    if (fs.existsSync(oldestFile)) {
      fs.unlinkSync(oldestFile);
    }

    // 重命名现有日志文件
    for (let i = this.config.maxFiles - 1; i >= 1; i--) {
      const oldFile = path.join(this.logDir, `${baseName}.${i}${ext}`);
      const newFile = path.join(this.logDir, `${baseName}.${i + 1}${ext}`);
      if (fs.existsSync(oldFile)) {
        fs.renameSync(oldFile, newFile);
      }
    }

    // 重命名当前日志文件
    const currentFile = path.join(this.logDir, this.logFileName);
    if (fs.existsSync(currentFile)) {
      const firstBackup = path.join(this.logDir, `${baseName}.1${ext}`);
      fs.renameSync(currentFile, firstBackup);
    }

    // 重置文件大小
    this.currentFileSize = 0;
  }

  /**
   * 输出日志
   * @param level 日志级别
   * @param message 日志消息
   * @param context 上下文信息（可选）
   * @param data 额外数据（可选）
   */
  private log(level: LogLevel, message: string, context?: string, data?: any): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const entry: LogEntry = {
      timestamp: new Date(),
      level,
      message,
      context,
      data
    };

    // 输出到控制台
    if (this.config.console) {
      const formattedMessage = this.formatEntry(entry, this.formatOptions.useColor);
      switch (level) {
        case LogLevel.DEBUG:
        case LogLevel.INFO:
          console.log(formattedMessage);
          break;
        case LogLevel.WARN:
          console.warn(formattedMessage);
          break;
        case LogLevel.ERROR:
          console.error(formattedMessage);
          break;
      }
    }

    // 输出到文件
    if (this.config.file) {
      this.writeToFile(entry);
    }

    // 添加到缓冲区
    this.logBuffer.push(entry);
  }

  /**
   * 记录调试级别日志
   * @param message 日志消息
   * @param context 上下文信息（可选）
   * @param data 额外数据（可选）
   */
  debug(message: string, context?: string, data?: any): void {
    this.log(LogLevel.DEBUG, message, context, data);
  }

  /**
   * 记录信息级别日志
   * @param message 日志消息
   * @param context 上下文信息（可选）
   * @param data 额外数据（可选）
   */
  info(message: string, context?: string, data?: any): void {
    this.log(LogLevel.INFO, message, context, data);
  }

  /**
   * 记录警告级别日志
   * @param message 日志消息
   * @param context 上下文信息（可选）
   * @param data 额外数据（可选）
   */
  warn(message: string, context?: string, data?: any): void {
    this.log(LogLevel.WARN, message, context, data);
  }

  /**
   * 记录错误级别日志
   * @param message 日志消息
   * @param context 上下文信息（可选）
   * @param data 额外数据（可选）
   */
  error(message: string, context?: string, data?: any): void {
    this.log(LogLevel.ERROR, message, context, data);
  }

  /**
   * 获取日志缓冲区
   * @returns 日志条目数组
   */
  getLogBuffer(): LogEntry[] {
    return [...this.logBuffer];
  }

  /**
   * 清空日志缓冲区
   */
  clearBuffer(): void {
    this.logBuffer = [];
  }

  /**
   * 更新日志配置
   * @param config 新的日志配置
   */
  updateConfig(config: Partial<LoggingConfig>): void {
    this.config = { ...this.config, ...config };

    // 如果文件路径改变，重新初始化日志文件
    if (config.filePath && config.file) {
      this.initLogFile();
    }
  }

  /**
   * 创建子日志器（带固定上下文）
   * @param context 上下文名称
   * @returns 子日志器对象
   */
  child(context: string): ChildLogger {
    return new ChildLogger(this, context);
  }
}

/**
 * 子日志器类（带固定上下文）
 */
export class ChildLogger {
  private logger: Logger;
  private context: string;

  constructor(logger: Logger, context: string) {
    this.logger = logger;
    this.context = context;
  }

  debug(message: string, data?: any): void {
    this.logger.debug(message, this.context, data);
  }

  info(message: string, data?: any): void {
    this.logger.info(message, this.context, data);
  }

  warn(message: string, data?: any): void {
    this.logger.warn(message, this.context, data);
  }

  error(message: string, data?: any): void {
    this.logger.error(message, this.context, data);
  }
}

/**
 * 默认日志配置
 */
const DEFAULT_LOGGING_CONFIG: LoggingConfig = {
  level: 'info',
  console: true,
  file: false,
  filePath: 'logs/app.log',
  maxFileSize: 10 * 1024 * 1024,
  maxFiles: 5
};

// 全局日志器实例
let globalLogger: Logger | null = null;

/**
 * 获取全局日志器实例
 * @param config 日志配置（可选）
 * @returns 日志器实例
 */
export function getLogger(config?: LoggingConfig): Logger {
  if (!globalLogger) {
    globalLogger = new Logger(config || DEFAULT_LOGGING_CONFIG);
  }
  return globalLogger;
}

/**
 * 重置全局日志器实例
 */
export function resetLogger(): void {
  globalLogger = null;
}

/**
 * 创建新的日志器实例
 * @param config 日志配置
 * @param formatOptions 格式化选项（可选）
 * @returns 日志器实例
 */
export function createLogger(
  config: LoggingConfig,
  formatOptions?: Partial<LogFormatOptions>
): Logger {
  return new Logger(config, formatOptions);
}

/**
 * 快捷日志函数
 */
export const log = {
  debug: (message: string, context?: string, data?: any) => getLogger().debug(message, context, data),
  info: (message: string, context?: string, data?: any) => getLogger().info(message, context, data),
  warn: (message: string, context?: string, data?: any) => getLogger().warn(message, context, data),
  error: (message: string, context?: string, data?: any) => getLogger().error(message, context, data)
};
