/**
 * 风险等级评估模块
 * 根据重复用药情况评估风险等级并生成风险说明
 */

import {
  DuplicateResult,
  DuplicateItem,
  RiskLevel,
  Prescription
} from '../types';
import { getAtcLevelPrefix, getDrugByAtcCode, getAtcLevelDescription } from '../loaders/atcLoader';

/**
 * 禁忌联用ATC分类对（示例数据）
 * 实际应用中应从专业数据库获取
 */
const CONTRAINDICATED_ATC_PAIRS: Array<[string, string, string]> = [
  // [ATC4前缀1, ATC4前缀2, 风险说明]
  ['C07A', 'C03C', 'β受体阻滞剂与袢利尿剂联用需监测电解质'],
  ['C09A', 'C08C', 'ACEI与钙通道阻滞剂联用需监测血压'],
  ['J01M', 'J01X', '喹诺酮类与糖肽类联用需监测肾功能'],
  // 可扩展更多禁忌联用规则
];

/**
 * 风险评估配置
 */
interface RiskAssessmentConfig {
  /** 高风险阈值（重复次数） */
  highRiskThreshold: number;
  /** 中风险阈值（重复次数） */
  mediumRiskThreshold: number;
  /** 是否启用禁忌联用检测 */
  enableContraindicationCheck: boolean;
}

/** 默认配置 */
const DEFAULT_ASSESSMENT_CONFIG: RiskAssessmentConfig = {
  highRiskThreshold: 3,
  mediumRiskThreshold: 2,
  enableContraindicationCheck: true
};

/**
 * 风险评估结果详情
 */
export interface RiskAssessmentDetail {
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 风险类型 */
  riskType: 'duplicate' | 'contraindication' | 'cross_hospital' | 'multiple';
  /** 风险说明 */
  description: string;
  /** 风险因素列表 */
  riskFactors: string[];
  /** 建议措施 */
  recommendations: string[];
}

/**
 * 评估重复用药结果的风险等级
 * @param result 重复用药检测结果
 * @param config 评估配置
 * @returns 风险等级
 */
export function assessRisk(
  result: DuplicateResult,
  config: Partial<RiskAssessmentConfig> = {}
): RiskLevel {
  const cfg = { ...DEFAULT_ASSESSMENT_CONFIG, ...config };

  // 检查是否有高风险项
  for (const item of result.duplicateItems) {
    const detail = assessDuplicateItemRisk(item, cfg);
    if (detail.riskLevel === RiskLevel.HIGH) {
      return RiskLevel.HIGH;
    }
  }

  // 检查禁忌联用
  if (cfg.enableContraindicationCheck) {
    const contraindications = detectContraindications(result.duplicateItems);
    if (contraindications.length > 0) {
      return RiskLevel.HIGH;
    }
  }

  // 检查是否有中风险项
  for (const item of result.duplicateItems) {
    if (item.riskLevel === RiskLevel.MEDIUM) {
      return RiskLevel.MEDIUM;
    }
  }

  // 检查重复项数量
  if (result.duplicateItems.length >= cfg.highRiskThreshold) {
    return RiskLevel.HIGH;
  }

  if (result.duplicateItems.length >= cfg.mediumRiskThreshold) {
    return RiskLevel.MEDIUM;
  }

  return RiskLevel.LOW;
}

/**
 * 评估单个重复用药项的风险等级
 * @param item 重复用药项
 * @param config 评估配置
 * @returns 风险评估详情
 */
export function assessDuplicateItemRisk(
  item: DuplicateItem,
  config: Partial<RiskAssessmentConfig> = {}
): RiskAssessmentDetail {
  const cfg = { ...DEFAULT_ASSESSMENT_CONFIG, ...config };
  const riskFactors: string[] = [];
  const recommendations: string[] = [];
  let riskLevel = RiskLevel.LOW;
  let riskType: RiskAssessmentDetail['riskType'] = 'duplicate';

  // 检查是否跨院
  const hospitals = new Set(item.prescriptions.map(p => p.hospitalName));
  const isCrossHospital = hospitals.size > 1;

  // 检查是否为不同药品
  const drugNames = new Set(item.prescriptions.map(p => p.drugName.toLowerCase()));
  const isDifferentDrug = drugNames.size > 1;

  // 检查重复次数
  const duplicateCount = item.prescriptions.length;

  // 风险因素分析
  if (isCrossHospital) {
    riskFactors.push(`跨${hospitals.size}家医院开药：${[...hospitals].join('、')}`);
    riskType = 'cross_hospital';
  }

  if (isDifferentDrug) {
    riskFactors.push(`同ATC ${item.matchLevel}级分类下${drugNames.size}种不同药品`);
  }

  if (duplicateCount >= cfg.highRiskThreshold) {
    riskFactors.push(`重复开药${duplicateCount}次`);
    riskLevel = RiskLevel.HIGH;
  } else if (duplicateCount >= cfg.mediumRiskThreshold) {
    riskFactors.push(`重复开药${duplicateCount}次`);
    // 此时 riskLevel 可能是 LOW，升级为 MEDIUM
    riskLevel = RiskLevel.MEDIUM;
  }

  // ATC层级风险评估
  if (item.matchLevel === 4) {
    // ATC 4级匹配：同类药品重复
    if (isCrossHospital && duplicateCount >= cfg.highRiskThreshold) {
      riskLevel = RiskLevel.HIGH;
    } else if (isCrossHospital || isDifferentDrug) {
      if (riskLevel === RiskLevel.LOW) {
        riskLevel = RiskLevel.MEDIUM;
      }
    }
  } else if (item.matchLevel === 3) {
    // ATC 3级匹配：同药理分类
    if (riskLevel === RiskLevel.LOW) {
      riskLevel = RiskLevel.LOW;
    }
  }

  // 生成风险说明
  const description = generateRiskDescription(item, riskLevel, isCrossHospital, isDifferentDrug);

  // 生成建议
  recommendations.push(...generateRecommendations(riskLevel, isCrossHospital, isDifferentDrug));

  return {
    riskLevel,
    riskType,
    description,
    riskFactors,
    recommendations
  };
}

/**
 * 检测禁忌联用
 * @param duplicateItems 重复用药项数组
 * @returns 禁忌联用警告列表
 */
export function detectContraindications(
  duplicateItems: DuplicateItem[]
): Array<{ atcPair: [string, string]; warning: string }> {
  const warnings: Array<{ atcPair: [string, string]; warning: string }> = [];

  // 收集所有ATC 4级前缀
  const atc4Prefixes = new Set<string>();
  for (const item of duplicateItems) {
    const prefix = getAtcLevelPrefix(item.atcCode, 4);
    if (prefix) {
      atc4Prefixes.add(prefix);
    }
  }

  // 检查禁忌联用对
  for (const [atc1, atc2, warning] of CONTRAINDICATED_ATC_PAIRS) {
    if (atc4Prefixes.has(atc1) && atc4Prefixes.has(atc2)) {
      warnings.push({
        atcPair: [atc1, atc2],
        warning
      });
    }
  }

  return warnings;
}

/**
 * 生成风险说明文本
 * @param item 重复用药项
 * @param riskLevel 风险等级
 * @param isCrossHospital 是否跨院
 * @param isDifferentDrug 是否不同药品
 * @returns 风险说明文本
 */
function generateRiskDescription(
  item: DuplicateItem,
  riskLevel: RiskLevel,
  isCrossHospital: boolean,
  isDifferentDrug: boolean
): string {
  const parts: string[] = [];

  // 获取药品信息
  const drugNames = [...new Set(item.prescriptions.map(p => p.drugName))];
  const hospitals = [...new Set(item.prescriptions.map(p => p.hospitalName))];

  // 风险等级标签
  const levelLabel = {
    [RiskLevel.HIGH]: '高风险',
    [RiskLevel.MEDIUM]: '中风险',
    [RiskLevel.LOW]: '低风险'
  };

  parts.push(`【${levelLabel[riskLevel]}】`);

  // 药品信息
  if (isDifferentDrug) {
    parts.push(`检测到 ${drugNames.length} 种同类药品：${drugNames.join('、')}。`);
  } else {
    parts.push(`检测到药品 "${drugNames[0]}" 重复开药。`);
  }

  // ATC分类信息
  const drugInfo = getDrugByAtcCode(item.atcCode);
  if (drugInfo) {
    const levelDesc = getAtcLevelDescription(drugInfo, item.matchLevel);
    if (levelDesc) {
      parts.push(`药理分类：${levelDesc}。`);
    }
  }

  // 跨院信息
  if (isCrossHospital) {
    parts.push(`涉及 ${hospitals.length} 家医院：${hospitals.join('、')}。`);
  }

  // 风险提示
  if (riskLevel === RiskLevel.HIGH) {
    parts.push('存在药物相互作用或过量风险，建议立即咨询医生。');
  } else if (riskLevel === RiskLevel.MEDIUM) {
    parts.push('可能影响治疗效果，建议就诊时告知医生。');
  } else {
    parts.push('请注意观察用药反应。');
  }

  return parts.join('');
}

/**
 * 生成建议措施
 * @param riskLevel 风险等级
 * @param isCrossHospital 是否跨院
 * @param isDifferentDrug 是否不同药品
 * @returns 建议措施列表
 */
function generateRecommendations(
  riskLevel: RiskLevel,
  isCrossHospital: boolean,
  isDifferentDrug: boolean
): string[] {
  const recommendations: string[] = [];

  switch (riskLevel) {
    case RiskLevel.HIGH:
      recommendations.push('建议立即咨询医生或药师');
      recommendations.push('携带所有相关药品及处方信息');
      recommendations.push('在专业人员指导下调整用药方案');
      break;
    case RiskLevel.MEDIUM:
      recommendations.push('下次就诊时告知医生您正在使用的所有药品');
      recommendations.push('保留所有处方记录以便医生参考');
      break;
    case RiskLevel.LOW:
      recommendations.push('注意观察用药反应，如有不适及时就医');
      recommendations.push('定期复诊，告知医生用药情况');
      break;
  }

  if (isCrossHospital) {
    recommendations.push('跨院就诊时主动说明其他医院的用药情况');
  }

  if (isDifferentDrug) {
    recommendations.push('确认是否需要同时使用多种同类药品');
  }

  return recommendations;
}

/**
 * 批量评估风险
 * @param results 重复用药检测结果数组
 * @param config 评估配置
 * @returns 风险评估结果数组
 */
export function assessRisks(
  results: DuplicateResult[],
  config: Partial<RiskAssessmentConfig> = {}
): Array<{ result: DuplicateResult; riskLevel: RiskLevel; details: RiskAssessmentDetail[] }> {
  return results.map(result => {
    const details = result.duplicateItems.map(item =>
      assessDuplicateItemRisk(item, config)
    );

    // 计算总体风险等级
    let overallRisk = RiskLevel.LOW;
    for (const detail of details) {
      if (detail.riskLevel === RiskLevel.HIGH) {
        overallRisk = RiskLevel.HIGH;
        break;
      }
      if (detail.riskLevel === RiskLevel.MEDIUM) {
        overallRisk = RiskLevel.MEDIUM;
      }
    }

    return {
      result,
      riskLevel: overallRisk,
      details
    };
  });
}

/**
 * 生成风险报告文本
 * @param result 重复用药检测结果
 * @param details 风险评估详情
 * @returns 风险报告文本
 */
export function generateRiskReport(
  result: DuplicateResult,
  details: RiskAssessmentDetail[]
): string {
  const lines: string[] = [];

  lines.push('=== 重复用药风险评估报告 ===');
  lines.push(`患者：${result.patientName}（ID: ${result.patientId}）`);
  lines.push(`检测时间：${result.detectionTime}`);
  lines.push(`时间窗口：${result.timeWindowDays} 天`);
  lines.push('');

  // 总体风险
  const levelLabel = {
    [RiskLevel.HIGH]: '高风险 ⚠️',
    [RiskLevel.MEDIUM]: '中风险 ⚡',
    [RiskLevel.LOW]: '低风险 ✓'
  };
  lines.push(`总体风险等级：${levelLabel[result.overallRiskLevel]}`);
  lines.push('');

  // 各项详情
  for (let i = 0; i < details.length; i++) {
    const detail = details[i];
    lines.push(`--- 重复项 ${i + 1} ---`);
    lines.push(detail.description);
    lines.push('');

    if (detail.riskFactors.length > 0) {
      lines.push('风险因素：');
      for (const factor of detail.riskFactors) {
        lines.push(`  • ${factor}`);
      }
      lines.push('');
    }

    if (detail.recommendations.length > 0) {
      lines.push('建议措施：');
      for (const rec of detail.recommendations) {
        lines.push(`  • ${rec}`);
      }
      lines.push('');
    }
  }

  // 禁忌联用检测
  const contraindications = detectContraindications(result.duplicateItems);
  if (contraindications.length > 0) {
    lines.push('=== 禁忌联用警告 ===');
    for (const c of contraindications) {
      lines.push(`  ⚠️ ${c.atcPair[0]} + ${c.atcPair[1]}: ${c.warning}`);
    }
    lines.push('');
  }

  lines.push('--- 免责声明 ---');
  lines.push('本检测结果仅供参考，不构成医疗建议。');
  lines.push('如有疑问，请咨询专业医生或药师。');

  return lines.join('\n');
}

/**
 * 获取风险等级的中文描述
 * @param level 风险等级
 * @returns 中文描述
 */
export function getRiskLevelLabel(level: RiskLevel): string {
  const labels = {
    [RiskLevel.HIGH]: '高风险',
    [RiskLevel.MEDIUM]: '中风险',
    [RiskLevel.LOW]: '低风险'
  };
  return labels[level];
}

/**
 * 获取风险等级的颜色代码（用于终端输出）
 * @param level 风险等级
 * @returns ANSI颜色代码
 */
export function getRiskLevelColor(level: RiskLevel): string {
  const colors = {
    [RiskLevel.HIGH]: '\x1b[31m', // 红色
    [RiskLevel.MEDIUM]: '\x1b[33m', // 黄色
    [RiskLevel.LOW]: '\x1b[32m' // 绿色
  };
  return colors[level];
}
