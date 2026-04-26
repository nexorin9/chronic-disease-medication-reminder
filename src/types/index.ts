/**
 * 门特慢病跨院重复用药提醒卡生成器 - 核心数据类型定义
 */

/**
 * 风险等级枚举
 */
export enum RiskLevel {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low'
}

/**
 * 处方记录接口
 */
export interface Prescription {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 药品名称 */
  drugName: string;
  /** ATC编码（药品解剖治疗化学分类编码） */
  atcCode: string;
  /** 开方医院名称 */
  hospitalName: string;
  /** 开方日期 */
  prescriptionDate: string;
  /** 药品数量 */
  quantity: number;
  /** 药品规格 */
  specification?: string;
  /** 用法用量 */
  dosage?: string;
  /** 开方科室 */
  department?: string;
  /** 医生姓名 */
  doctorName?: string;
  /** 处方编号 */
  prescriptionId?: string;
  /** 诊断信息 */
  diagnosis?: string;
}

/**
 * 药品ATC分类接口
 */
export interface DrugAtcCode {
  /** ATC编码 */
  atcCode: string;
  /** 药品名称 */
  drugName: string;
  /** ATC 1级分类（解剖主组） */
  atcLevel1: string;
  /** ATC 2级分类（治疗主组） */
  atcLevel2: string;
  /** ATC 3级分类（治疗/药理子组） */
  atcLevel3: string;
  /** ATC 4级分类（化学/治疗/药理子组） */
  atcLevel4: string;
  /** ATC 5级分类（化学物质） */
  atcLevel5: string;
  /** 药理分类描述 */
  pharmacologicalCategory?: string;
}

/**
 * 重复用药项接口
 */
export interface DuplicateItem {
  /** 药品名称 */
  drugName: string;
  /** ATC编码 */
  atcCode: string;
  /** 匹配级别（ATC层级） */
  matchLevel: number;
  /** 历史处方列表 */
  prescriptions: Prescription[];
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 风险说明 */
  riskDescription: string;
}

/**
 * 重复用药检测结果接口
 */
export interface DuplicateResult {
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 检测时间 */
  detectionTime: string;
  /** 时间窗口（天数） */
  timeWindowDays: number;
  /** 重复用药项列表 */
  duplicateItems: DuplicateItem[];
  /** 总风险等级 */
  overallRiskLevel: RiskLevel;
  /** 建议文本 */
  suggestion: string;
  /** 检测说明 */
  detectionNote?: string;
}

/**
 * 提醒卡药品项接口
 */
export interface ReminderDrugItem {
  /** 药品名称 */
  drugName: string;
  /** 开方医院 */
  hospitalName: string;
  /** 开方日期 */
  prescriptionDate: string;
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 风险说明 */
  riskDescription: string;
}

/**
 * 提醒卡接口
 */
export interface ReminderCard {
  /** 患者姓名 */
  patientName: string;
  /** 患者ID */
  patientId: string;
  /** 提醒日期 */
  reminderDate: string;
  /** 时间窗口（天数） */
  timeWindowDays: number;
  /** 重复用药项列表 */
  duplicateItems: ReminderDrugItem[];
  /** 总风险等级 */
  overallRiskLevel: RiskLevel;
  /** 建议文本 */
  suggestion: string;
  /** 免责声明 */
  disclaimer: string;
  /** 检测机构 */
  detectionSource?: string;
}

/**
 * 检测配置接口
 */
export interface DetectionConfig {
  /** 时间窗口（天数） */
  timeWindowDays: number;
  /** ATC匹配级别（默认4级） */
  atcMatchLevel: number;
  /** 是否包含低风险项 */
  includeLowRisk: boolean;
  /** 高风险阈值（重复次数） */
  highRiskThreshold: number;
  /** 中风险阈值（重复次数） */
  mediumRiskThreshold: number;
}

/**
 * 输出格式枚举
 */
export enum OutputFormat {
  PDF = 'pdf',
  TXT = 'txt',
  JSON = 'json'
}

/**
 * CLI选项接口
 */
export interface CliOptions {
  /** 输入文件路径 */
  input?: string;
  /** 输出目录 */
  output?: string;
  /** 输出格式 */
  format: OutputFormat;
  /** 时间窗口（天数） */
  timeWindow: number;
  /** ATC匹配级别 */
  atcLevel: number;
  /** 是否批量处理 */
  batch?: boolean;
  /** 是否详细输出 */
  verbose?: boolean;
}

/**
 * API响应接口
 */
export interface ApiResponse<T> {
  /** 是否成功 */
  success: boolean;
  /** 响应数据 */
  data?: T;
  /** 错误信息 */
  error?: string;
  /** 错误码 */
  errorCode?: string;
  /** 响应时间 */
  timestamp: string;
}

/**
 * 推送配置接口
 */
export interface PushConfig {
  /** 应用ID */
  appId: string;
  /** 应用密钥 */
  appSecret: string;
  /** 模板ID */
  templateId: string;
  /** 推送URL */
  pushUrl?: string;
}

/**
 * 推送结果接口
 */
export interface PushResult {
  /** 是否成功 */
  success: boolean;
  /** 消息ID */
  messageId?: string;
  /** 错误信息 */
  error?: string;
  /** 推送时间 */
  pushTime: string;
}