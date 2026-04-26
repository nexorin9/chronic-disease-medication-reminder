/**
 * 建议生成器模块
 * 根据重复用药检测结果生成患者可读的建议文本
 */

import {
  DuplicateResult,
  DuplicateItem,
  RiskLevel,
  Prescription
} from '../types';

/**
 * 建议生成配置
 */
interface SuggestionConfig {
  /** 是否包含详细说明 */
  includeDetails: boolean;
  /** 是否包含医院信息 */
  includeHospitalInfo: boolean;
  /** 是否包含日期信息 */
  includeDateInfo: boolean;
  /** 自定义建议模板 */
  customTemplates?: {
    high?: string;
    medium?: string;
    low?: string;
  };
}

/** 默认配置 */
const DEFAULT_SUGGESTION_CONFIG: SuggestionConfig = {
  includeDetails: true,
  includeHospitalInfo: true,
  includeDateInfo: true
};

/**
 * 生成建议文本
 * @param result 重复用药检测结果
 * @param config 建议生成配置
 * @returns 建议文本
 */
export function generateSuggestion(
  result: DuplicateResult,
  config: Partial<SuggestionConfig> = {}
): string {
  const cfg = { ...DEFAULT_SUGGESTION_CONFIG, ...config };
  const suggestions: string[] = [];

  // 根据风险等级生成主要建议
  const mainSuggestion = generateMainSuggestion(result.overallRiskLevel, cfg);
  suggestions.push(mainSuggestion);

  // 添加具体用药建议
  if (cfg.includeDetails) {
    const detailSuggestions = generateDetailSuggestions(result.duplicateItems, cfg);
    suggestions.push(...detailSuggestions);
  }

  // 添加跨院用药提醒
  const crossHospitalSuggestion = generateCrossHospitalSuggestion(result.duplicateItems);
  if (crossHospitalSuggestion) {
    suggestions.push(crossHospitalSuggestion);
  }

  // 添加注意事项
  const precautionSuggestion = generatePrecautionSuggestion(result.overallRiskLevel);
  suggestions.push(precautionSuggestion);

  return suggestions.join('\n\n');
}

/**
 * 根据风险等级生成主要建议
 * @param riskLevel 风险等级
 * @param config 配置
 * @returns 主要建议文本
 */
function generateMainSuggestion(
  riskLevel: RiskLevel,
  config: SuggestionConfig
): string {
  if (config.customTemplates) {
    switch (riskLevel) {
      case RiskLevel.HIGH:
        if (config.customTemplates.high) return config.customTemplates.high;
        break;
      case RiskLevel.MEDIUM:
        if (config.customTemplates.medium) return config.customTemplates.medium;
        break;
      case RiskLevel.LOW:
        if (config.customTemplates.low) return config.customTemplates.low;
        break;
    }
  }

  switch (riskLevel) {
    case RiskLevel.HIGH:
      return `【重要提醒】检测到高风险重复用药情况

建议您立即采取以下措施：
1. 尽快联系您的主治医生或前往就近医院咨询
2. 携带所有相关药品及处方记录
3. 在专业医生或药师指导下调整用药方案

请勿自行停药或调整剂量，以免影响治疗效果或产生不良反应。`;

    case RiskLevel.MEDIUM:
      return `【用药提醒】检测到可能存在的重复用药情况

建议您：
1. 下次就诊时，主动告知医生您正在使用的所有药品
2. 保留好所有处方记录，便于医生全面了解您的用药情况
3. 如有疑问，可咨询医院药房或医保办工作人员

跨院就诊时，请特别说明您在其他医院的用药情况。`;

    case RiskLevel.LOW:
      return `【温馨提示】检测到同类药品使用记录

请注意：
1. 观察用药后的身体反应，如有不适请及时就医
2. 定期复诊时，告知医生您的完整用药情况
3. 妥善保管处方记录，便于后续就诊参考

如有任何疑问，建议咨询专业医生或药师。`;

    default:
      return '请咨询专业医生或药师了解您的用药情况。';
  }
}

/**
 * 生成详细建议
 * @param duplicateItems 重复用药项数组
 * @param config 配置
 * @returns 详细建议文本数组
 */
function generateDetailSuggestions(
  duplicateItems: DuplicateItem[],
  config: SuggestionConfig
): string[] {
  const suggestions: string[] = [];

  // 按风险等级分组
  const highRiskItems = duplicateItems.filter(item => item.riskLevel === RiskLevel.HIGH);
  const mediumRiskItems = duplicateItems.filter(item => item.riskLevel === RiskLevel.MEDIUM);
  const lowRiskItems = duplicateItems.filter(item => item.riskLevel === RiskLevel.LOW);

  // 高风险项详细说明
  if (highRiskItems.length > 0) {
    const highRiskSuggestion = generateRiskItemSuggestions(highRiskItems, '高风险', config);
    suggestions.push(highRiskSuggestion);
  }

  // 中风险项详细说明
  if (mediumRiskItems.length > 0) {
    const mediumRiskSuggestion = generateRiskItemSuggestions(mediumRiskItems, '中风险', config);
    suggestions.push(mediumRiskSuggestion);
  }

  // 低风险项简要说明
  if (lowRiskItems.length > 0) {
    const drugNames = new Set<string>();
    for (const item of lowRiskItems) {
      for (const p of item.prescriptions) {
        drugNames.add(p.drugName);
      }
    }
    suggestions.push(`【低风险项】\n以下药品使用记录供您参考：${[...drugNames].join('、')}\n建议定期复诊时向医生说明。`);
  }

  return suggestions;
}

/**
 * 生成风险项建议
 * @param items 风险项数组
 * @param riskLabel 风险标签
 * @param config 配置
 * @returns 风险项建议文本
 */
function generateRiskItemSuggestions(
  items: DuplicateItem[],
  riskLabel: string,
  config: SuggestionConfig
): string {
  const lines: string[] = [];
  lines.push(`【${riskLabel}项】`);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const drugNames = [...new Set(item.prescriptions.map(p => p.drugName))];
    const hospitals = [...new Set(item.prescriptions.map(p => p.hospitalName))];

    lines.push(`\n${i + 1}. ${drugNames.length > 1 ? `${drugNames.length}种同类药品：${drugNames.join('、')}` : drugNames[0]}`);

    if (config.includeHospitalInfo && hospitals.length > 1) {
      lines.push(`   开药医院：${hospitals.join('、')}`);
    }

    if (config.includeDateInfo) {
      const dates = item.prescriptions.map(p => p.prescriptionDate);
      const uniqueDates = [...new Set(dates)].sort();
      if (uniqueDates.length > 0) {
        lines.push(`   开药日期：${uniqueDates.join('、')}`);
      }
    }

    // 添加风险说明
    if (item.riskDescription) {
      lines.push(`   说明：${item.riskDescription}`);
    }
  }

  return lines.join('\n');
}

/**
 * 生成跨院用药提醒
 * @param duplicateItems 重复用药项数组
 * @returns 跨院用药提醒文本（如有）
 */
function generateCrossHospitalSuggestion(duplicateItems: DuplicateItem[]): string {
  // 检查是否有跨院用药
  const crossHospitalItems = duplicateItems.filter(item => {
    const hospitals = new Set(item.prescriptions.map(p => p.hospitalName));
    return hospitals.size > 1;
  });

  if (crossHospitalItems.length === 0) {
    return '';
  }

  // 收集所有涉及的医院
  const allHospitals = new Set<string>();
  for (const item of crossHospitalItems) {
    for (const p of item.prescriptions) {
      allHospitals.add(p.hospitalName);
    }
  }

  return `【跨院用药提醒】
您在以下医院有用药记录：${[...allHospitals].join('、')}

为保障用药安全，建议您：
• 每次就诊时主动告知医生您在其他医院的用药情况
• 可通过医保电子凭证或医院小程序查询完整用药记录
• 如需调整用药，请在医生指导下进行`;
}

/**
 * 生成注意事项
 * @param riskLevel 风险等级
 * @returns 注意事项文本
 */
function generatePrecautionSuggestion(riskLevel: RiskLevel): string {
  const lines: string[] = [];
  lines.push('【注意事项】');

  switch (riskLevel) {
    case RiskLevel.HIGH:
      lines.push('• 请勿自行停药或调整剂量');
      lines.push('• 如出现不适症状，请立即就医');
      lines.push('• 保留所有药品包装和处方记录');
      lines.push('• 咨询时请携带医保卡和身份证');
      break;
    case RiskLevel.MEDIUM:
      lines.push('• 按医嘱规律用药，不要随意更改');
      lines.push('• 如有疑问可咨询医院药房或医保办');
      lines.push('• 定期复诊，及时更新用药记录');
      break;
    case RiskLevel.LOW:
      lines.push('• 注意观察用药反应');
      lines.push('• 定期复诊检查');
      lines.push('• 保持用药记录完整');
      break;
  }

  lines.push('\n免责声明：本提醒卡仅供参考，不构成医疗建议。如有疑问，请咨询专业医生或药师。');

  return lines.join('\n');
}

/**
 * 生成简短建议（用于提醒卡摘要）
 * @param result 重复用药检测结果
 * @returns 简短建议文本
 */
export function generateBriefSuggestion(result: DuplicateResult): string {
  const parts: string[] = [];

  switch (result.overallRiskLevel) {
    case RiskLevel.HIGH:
      parts.push('检测到高风险重复用药，建议立即咨询医生。');
      break;
    case RiskLevel.MEDIUM:
      parts.push('检测到可能存在的重复用药，建议就诊时告知医生。');
      break;
    case RiskLevel.LOW:
      parts.push('检测到同类药品使用记录，请注意观察用药反应。');
      break;
  }

  // 添加重复项数量
  const itemCount = result.duplicateItems.length;
  if (itemCount > 0) {
    parts.push(`共发现 ${itemCount} 组重复用药。`);
  }

  // 检查跨院
  const hasCrossHospital = result.duplicateItems.some(item => {
    const hospitals = new Set(item.prescriptions.map(p => p.hospitalName));
    return hospitals.size > 1;
  });

  if (hasCrossHospital) {
    parts.push('涉及跨院开药，请主动向医生说明。');
  }

  return parts.join('');
}

/**
 * 生成行动建议列表
 * @param result 重复用药检测结果
 * @returns 行动建议数组
 */
export function generateActionItems(result: DuplicateResult): string[] {
  const actions: string[] = [];

  switch (result.overallRiskLevel) {
    case RiskLevel.HIGH:
      actions.push('立即联系主治医生或前往医院咨询');
      actions.push('携带所有相关药品及处方记录');
      actions.push('在专业人员指导下调整用药方案');
      break;
    case RiskLevel.MEDIUM:
      actions.push('下次就诊时告知医生所有用药情况');
      actions.push('保留所有处方记录');
      actions.push('如有疑问咨询医院药房或医保办');
      break;
    case RiskLevel.LOW:
      actions.push('观察用药反应，如有不适及时就医');
      actions.push('定期复诊时告知医生用药情况');
      break;
  }

  // 检查跨院
  const hasCrossHospital = result.duplicateItems.some(item => {
    const hospitals = new Set(item.prescriptions.map(p => p.hospitalName));
    return hospitals.size > 1;
  });

  if (hasCrossHospital) {
    actions.push('跨院就诊时主动说明其他医院的用药情况');
  }

  return actions;
}

/**
 * 批量生成建议
 * @param results 重复用药检测结果数组
 * @param config 配置
 * @returns 建议文本数组
 */
export function generateSuggestions(
  results: DuplicateResult[],
  config: Partial<SuggestionConfig> = {}
): Array<{ patientId: string; patientName: string; suggestion: string }> {
  return results.map(result => ({
    patientId: result.patientId,
    patientName: result.patientName,
    suggestion: generateSuggestion(result, config)
  }));
}

/**
 * 生成患者友好的药品说明
 * @param prescription 处方记录
 * @returns 药品说明文本
 */
export function generateDrugDescription(prescription: Prescription): string {
  const parts: string[] = [];

  parts.push(prescription.drugName);

  if (prescription.specification) {
    parts.push(`（${prescription.specification}）`);
  }

  parts.push(` - ${prescription.hospitalName}`);
  parts.push(` ${prescription.prescriptionDate}`);

  if (prescription.dosage) {
    parts.push(` 用法：${prescription.dosage}`);
  }

  return parts.join('');
}
