/**
 * 配置模块 - 配置加载器
 * 支持从JSON文件和环境变量加载配置
 */

import * as fs from 'fs';
import * as path from 'path';
import { DetectionConfig, OutputFormat } from '../types';

/**
 * 应用配置接口
 */
export interface AppConfig {
  /** 检测配置 */
  detection: DetectionConfig;
  /** 输出配置 */
  output: OutputConfig;
  /** 提醒卡配置 */
  reminderCard: ReminderCardConfig;
  /** API配置 */
  api: ApiConfig;
  /** 推送配置 */
  push: PushServiceConfig;
  /** 日志配置 */
  logging: LoggingConfig;
  /** 数据配置 */
  data: DataConfig;
}

/**
 * 输出配置接口
 */
export interface OutputConfig {
  /** 默认输出格式 */
  defaultFormat: OutputFormat;
  /** 输出目录 */
  outputDir: string;
  /** 文件名模式 */
  fileNamePattern: string;
  /** 日期格式 */
  dateFormat: string;
}

/**
 * 提醒卡配置接口
 */
export interface ReminderCardConfig {
  /** 检测机构名称 */
  detectionSource: string;
  /** 免责声明 */
  disclaimer: string;
  /** 是否显示医院Logo */
  showHospitalLogo: boolean;
  /** 是否显示二维码 */
  showQrCode: boolean;
}

/**
 * API配置接口
 */
export interface ApiConfig {
  /** 服务端口 */
  port: number;
  /** 服务主机 */
  host: string;
  /** CORS配置 */
  cors: CorsConfig;
  /** 请求体解析配置 */
  bodyParser: BodyParserConfig;
  /** 日志配置 */
  logging: ApiLoggingConfig;
  /** 认证配置 */
  auth?: AuthConfig;
}

/**
 * 认证配置接口
 */
export interface AuthConfig {
  /** 是否启用认证 */
  enabled: boolean;
  /** API Key 列表 */
  apiKeys: string[];
  /** IP 白名单 */
  ipWhitelist: string[];
  /** 是否跳过健康检查接口 */
  skipHealthCheck: boolean;
  /** 是否跳过 OPTIONS 请求 */
  skipOptions: boolean;
  /** API Key 请求头名称 */
  apiKeyHeader: string;
  /** 认证失败时的自定义消息 */
  unauthorizedMessage: string;
  /** 是否记录认证日志 */
  logAuth: boolean;
}

/**
 * CORS配置接口
 */
export interface CorsConfig {
  /** 是否启用CORS */
  enabled: boolean;
  /** 允许的来源 */
  origins: string[];
  /** 允许的方法 */
  methods: string[];
  /** 允许的头部 */
  allowedHeaders: string[];
}

/**
 * 请求体解析配置接口
 */
export interface BodyParserConfig {
  /** JSON大小限制 */
  jsonLimit: string;
  /** URL编码大小限制 */
  urlEncodedLimit: string;
}

/**
 * API日志配置接口
 */
export interface ApiLoggingConfig {
  /** 是否启用日志 */
  enabled: boolean;
  /** 日志格式 */
  format: string;
}

/**
 * 推送服务配置接口
 */
export interface PushServiceConfig {
  /** 是否启用推送 */
  enabled: boolean;
  /** 推送提供商 */
  provider: string;
  /** 应用ID */
  appId: string;
  /** 应用密钥 */
  appSecret: string;
  /** 模板ID */
  templateId: string;
  /** 推送URL */
  pushUrl: string;
  /** 日志目录 */
  logDir: string;
  /** 是否模拟延迟 */
  simulateDelay: boolean;
  /** 模拟成功率 */
  simulateSuccessRate: number;
}

/**
 * 日志配置接口
 */
export interface LoggingConfig {
  /** 日志级别 */
  level: 'debug' | 'info' | 'warn' | 'error';
  /** 是否输出到控制台 */
  console: boolean;
  /** 是否输出到文件 */
  file: boolean;
  /** 日志文件路径 */
  filePath: string;
  /** 最大文件大小（字节） */
  maxFileSize: number;
  /** 最大文件数量 */
  maxFiles: number;
}

/**
 * 数据配置接口
 */
export interface DataConfig {
  /** 处方数据路径 */
  prescriptionsPath: string;
  /** ATC分类数据路径 */
  atcCodesPath: string;
  /** 是否启用缓存 */
  cacheEnabled: boolean;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: AppConfig = {
  detection: {
    timeWindowDays: 30,
    atcMatchLevel: 4,
    includeLowRisk: true,
    highRiskThreshold: 3,
    mediumRiskThreshold: 2
  },
  output: {
    defaultFormat: OutputFormat.PDF,
    outputDir: 'output',
    fileNamePattern: 'reminder-{patientId}-{date}',
    dateFormat: 'YYYY-MM-DD'
  },
  reminderCard: {
    detectionSource: '门特慢病重复用药检测系统',
    disclaimer: '本提醒卡仅供参考，不构成医疗建议。如有疑问，请咨询专业医生或药师。',
    showHospitalLogo: false,
    showQrCode: false
  },
  api: {
    port: 3999,
    host: '0.0.0.0',
    cors: {
      enabled: true,
      origins: ['*'],
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key']
    },
    bodyParser: {
      jsonLimit: '10mb',
      urlEncodedLimit: '10mb'
    },
    logging: {
      enabled: true,
      format: 'combined'
    },
    auth: {
      enabled: false,
      apiKeys: [],
      ipWhitelist: [],
      skipHealthCheck: true,
      skipOptions: true,
      apiKeyHeader: 'X-API-Key',
      unauthorizedMessage: '未授权访问',
      logAuth: true
    }
  },
  push: {
    enabled: false,
    provider: 'wechat',
    appId: '',
    appSecret: '',
    templateId: '',
    pushUrl: '',
    logDir: 'logs/push',
    simulateDelay: true,
    simulateSuccessRate: 0.9
  },
  logging: {
    level: 'info',
    console: true,
    file: false,
    filePath: 'logs/app.log',
    maxFileSize: 10 * 1024 * 1024,
    maxFiles: 5
  },
  data: {
    prescriptionsPath: 'data/sample-prescriptions.json',
    atcCodesPath: 'data/drug-atc-codes.json',
    cacheEnabled: true
  }
};

/**
 * 配置加载器类
 */
export class ConfigLoader {
  private config: AppConfig;
  private configPath: string;

  /**
   * 构造函数
   * @param configPath 配置文件路径（可选）
   */
  constructor(configPath?: string) {
    this.configPath = configPath || this.findConfigFile();
    this.config = this.loadConfig();
  }

  /**
   * 查找配置文件
   * @returns 配置文件路径
   */
  private findConfigFile(): string {
    // 按优先级查找配置文件
    const configFiles = [
      path.resolve(process.cwd(), 'config/local.json'),
      path.resolve(process.cwd(), 'config/default.json'),
      path.resolve(__dirname, '../../config/default.json')
    ];

    for (const filePath of configFiles) {
      if (fs.existsSync(filePath)) {
        return filePath;
      }
    }

    // 未找到配置文件，使用默认配置
    return '';
  }

  /**
   * 加载配置
   * @returns 应用配置
   */
  private loadConfig(): AppConfig {
    // 从默认配置开始
    let config = { ...DEFAULT_CONFIG };

    // 尝试加载配置文件
    if (this.configPath && fs.existsSync(this.configPath)) {
      try {
        const fileContent = fs.readFileSync(this.configPath, 'utf-8');
        const fileConfig = JSON.parse(fileContent);
        config = this.mergeConfig(config, fileConfig);
      } catch (error) {
        console.warn(`加载配置文件失败: ${this.configPath}`, error);
      }
    }

    // 应用环境变量覆盖
    config = this.applyEnvOverrides(config);

    return config;
  }

  /**
   * 深度合并配置
   * @param target 目标配置
   * @param source 源配置
   * @returns 合并后的配置
   */
  private mergeConfig(target: any, source: any): any {
    const result = { ...target };

    for (const key in source) {
      if (source.hasOwnProperty(key)) {
        if (
          typeof source[key] === 'object' &&
          source[key] !== null &&
          !Array.isArray(source[key]) &&
          typeof target[key] === 'object' &&
          target[key] !== null &&
          !Array.isArray(target[key])
        ) {
          result[key] = this.mergeConfig(target[key], source[key]);
        } else {
          result[key] = source[key];
        }
      }
    }

    return result;
  }

  /**
   * 应用环境变量覆盖
   * @param config 配置对象
   * @returns 覆盖后的配置
   */
  private applyEnvOverrides(config: AppConfig): AppConfig {
    const result = { ...config };

    // 检测配置
    if (process.env.TIME_WINDOW_DAYS) {
      result.detection.timeWindowDays = parseInt(process.env.TIME_WINDOW_DAYS, 10);
    }
    if (process.env.ATC_MATCH_LEVEL) {
      result.detection.atcMatchLevel = parseInt(process.env.ATC_MATCH_LEVEL, 10);
    }
    if (process.env.INCLUDE_LOW_RISK) {
      result.detection.includeLowRisk = process.env.INCLUDE_LOW_RISK === 'true';
    }
    if (process.env.HIGH_RISK_THRESHOLD) {
      result.detection.highRiskThreshold = parseInt(process.env.HIGH_RISK_THRESHOLD, 10);
    }
    if (process.env.MEDIUM_RISK_THRESHOLD) {
      result.detection.mediumRiskThreshold = parseInt(process.env.MEDIUM_RISK_THRESHOLD, 10);
    }

    // 输出配置
    if (process.env.OUTPUT_FORMAT) {
      result.output.defaultFormat = process.env.OUTPUT_FORMAT as OutputFormat;
    }
    if (process.env.OUTPUT_DIR) {
      result.output.outputDir = process.env.OUTPUT_DIR;
    }

    // API配置
    if (process.env.API_PORT) {
      result.api.port = parseInt(process.env.API_PORT, 10);
    }
    if (process.env.API_HOST) {
      result.api.host = process.env.API_HOST;
    }

    // 认证配置
    if (process.env.AUTH_ENABLED) {
      result.api.auth = result.api.auth || {} as AuthConfig;
      result.api.auth.enabled = process.env.AUTH_ENABLED === 'true';
    }
    if (process.env.AUTH_API_KEYS) {
      result.api.auth = result.api.auth || {} as AuthConfig;
      result.api.auth.apiKeys = process.env.AUTH_API_KEYS.split(',').map(k => k.trim());
    }
    if (process.env.AUTH_IP_WHITELIST) {
      result.api.auth = result.api.auth || {} as AuthConfig;
      result.api.auth.ipWhitelist = process.env.AUTH_IP_WHITELIST.split(',').map(ip => ip.trim());
    }

    // 推送配置
    if (process.env.PUSH_ENABLED) {
      result.push.enabled = process.env.PUSH_ENABLED === 'true';
    }
    if (process.env.PUSH_APP_ID) {
      result.push.appId = process.env.PUSH_APP_ID;
    }
    if (process.env.PUSH_APP_SECRET) {
      result.push.appSecret = process.env.PUSH_APP_SECRET;
    }
    if (process.env.PUSH_TEMPLATE_ID) {
      result.push.templateId = process.env.PUSH_TEMPLATE_ID;
    }

    // 日志配置
    if (process.env.LOG_LEVEL) {
      result.logging.level = process.env.LOG_LEVEL as LoggingConfig['level'];
    }
    if (process.env.LOG_FILE) {
      result.logging.file = process.env.LOG_FILE === 'true';
    }
    if (process.env.LOG_FILE_PATH) {
      result.logging.filePath = process.env.LOG_FILE_PATH;
    }

    // 数据配置
    if (process.env.PRESCRIPTIONS_PATH) {
      result.data.prescriptionsPath = process.env.PRESCRIPTIONS_PATH;
    }
    if (process.env.ATC_CODES_PATH) {
      result.data.atcCodesPath = process.env.ATC_CODES_PATH;
    }

    return result;
  }

  /**
   * 获取完整配置
   * @returns 应用配置
   */
  getConfig(): AppConfig {
    return { ...this.config };
  }

  /**
   * 获取检测配置
   * @returns 检测配置
   */
  getDetectionConfig(): DetectionConfig {
    return { ...this.config.detection };
  }

  /**
   * 获取输出配置
   * @returns 输出配置
   */
  getOutputConfig(): OutputConfig {
    return { ...this.config.output };
  }

  /**
   * 获取提醒卡配置
   * @returns 提醒卡配置
   */
  getReminderCardConfig(): ReminderCardConfig {
    return { ...this.config.reminderCard };
  }

  /**
   * 获取API配置
   * @returns API配置
   */
  getApiConfig(): ApiConfig {
    return { ...this.config.api };
  }

  /**
   * 获取推送配置
   * @returns 推送配置
   */
  getPushConfig(): PushServiceConfig {
    return { ...this.config.push };
  }

  /**
   * 获取日志配置
   * @returns 日志配置
   */
  getLoggingConfig(): LoggingConfig {
    return { ...this.config.logging };
  }

  /**
   * 获取数据配置
   * @returns 数据配置
   */
  getDataConfig(): DataConfig {
    return { ...this.config.data };
  }

  /**
   * 重新加载配置
   */
  reload(): void {
    this.config = this.loadConfig();
  }

  /**
   * 获取配置文件路径
   * @returns 配置文件路径
   */
  getConfigPath(): string {
    return this.configPath;
  }
}

// 全局配置实例
let globalConfig: ConfigLoader | null = null;

/**
 * 获取全局配置实例
 * @param configPath 配置文件路径（可选）
 * @returns 配置加载器实例
 */
export function getConfig(configPath?: string): ConfigLoader {
  if (!globalConfig) {
    globalConfig = new ConfigLoader(configPath);
  }
  return globalConfig;
}

/**
 * 重置全局配置实例
 */
export function resetConfig(): void {
  globalConfig = null;
}

/**
 * 获取默认配置
 * @returns 默认配置
 */
export function getDefaultConfig(): AppConfig {
  return { ...DEFAULT_CONFIG };
}
