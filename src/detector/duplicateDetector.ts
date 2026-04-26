/**
 * 重复用药检测规则引擎
 * 基于ATC分类和时间窗口检测重复用药
 */

import {
  Prescription,
  DuplicateResult,
  DuplicateItem,
  RiskLevel,
  DetectionConfig
} from '../types';
import { isSameAtcLevel, getAtcLevelPrefix, getAtcLevelDescription, getDrugByAtcCode } from '../loaders/atcLoader';

/**
 * 默认检测配置
 */
const DEFAULT_CONFIG: DetectionConfig = {
  timeWindowDays: 30,
  atcMatchLevel: 4,
  includeLowRisk: true,
  highRiskThreshold: 3,
  mediumRiskThreshold: 2
};

/**
 * 重复用药检测器类
 */
export class DuplicateDetector {
  private config: DetectionConfig;

  constructor(config?: Partial<DetectionConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 检测重复用药
   * @param prescriptions 处方记录数组
   * @param timeWindowDays 时间窗口（天数）
   * @returns 重复用药检测结果数组
   */
  detectDuplicates(prescriptions: Prescription[], timeWindowDays?: number): DuplicateResult[] {
    const windowDays = timeWindowDays ?? this.config.timeWindowDays;
    const results: DuplicateResult[] = [];

    // 按患者分组处理
    const patientGroups = this.groupByPatient(prescriptions);

    for (const [patientId, patientPrescriptions] of patientGroups) {
      // 按时间窗口筛选
      const recentPrescriptions = this.filterByTimeWindow(patientPrescriptions, windowDays);

      if (recentPrescriptions.length < 2) {
        continue; // 处方数量不足，无法检测重复
      }

      // 检测重复用药
      const duplicateItems = this.findDuplicates(recentPrescriptions);

      if (duplicateItems.length > 0) {
        // 计算总风险等级
        const overallRiskLevel = this.calculateOverallRisk(duplicateItems);

        // 生成建议
        const suggestion = this.generateSuggestion(duplicateItems, overallRiskLevel);

        // 获取患者姓名（从第一条处方记录）
        const patientName = patientPrescriptions[0]?.patientName || '未知';

        results.push({
          patientId,
          patientName,
          detectionTime: new Date().toISOString(),
          timeWindowDays: windowDays,
          duplicateItems,
          overallRiskLevel,
          suggestion,
          detectionNote: `检测到 ${duplicateItems.length} 组重复用药，时间窗口: ${windowDays} 天`
        });
      }
    }

    return results;
  }

  /**
   * 按患者分组处方
   * @param prescriptions 处方记录数组
   * @returns 患者ID到处方数组的映射
   */
  private groupByPatient(prescriptions: Prescription[]): Map<string, Prescription[]> {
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
   * 按时间窗口筛选处方
   * @param prescriptions 处方记录数组
   * @param windowDays 时间窗口（天数）
   * @param referenceDate 参考日期（默认为当前日期）
   * @returns 筛选后的处方数组
   */
  filterByTimeWindow(
    prescriptions: Prescription[],
    windowDays: number,
    referenceDate?: Date
  ): Prescription[] {
    const refDate = referenceDate || new Date();
    const windowStart = new Date(refDate);
    windowStart.setDate(windowStart.getDate() - windowDays);

    return prescriptions.filter(prescription => {
      const prescriptionDate = new Date(prescription.prescriptionDate);
      return prescriptionDate >= windowStart && prescriptionDate <= refDate;
    });
  }

  /**
   * 检查两个日期是否在时间窗口内
   * @param date1 第一个日期
   * @param date2 第二个日期
   * @param windowDays 时间窗口（天数）
   * @returns 是否在时间窗口内
   */
  isInTimeWindow(date1: Date, date2: Date, windowDays: number): boolean {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= windowDays;
  }

  /**
   * 查找重复用药
   * @param prescriptions 处方记录数组
   * @returns 重复用药项数组
   */
  private findDuplicates(prescriptions: Prescription[]): DuplicateItem[] {
    const duplicateItems: DuplicateItem[] = [];
    const processedPairs = new Set<string>();

    // 按ATC 4级分类检测重复
    const atc4Groups = new Map<string, Prescription[]>();

    for (const prescription of prescriptions) {
      const atc4Prefix = getAtcLevelPrefix(prescription.atcCode, 4);
      if (!atc4Prefix) continue;

      if (!atc4Groups.has(atc4Prefix)) {
        atc4Groups.set(atc4Prefix, []);
      }
      atc4Groups.get(atc4Prefix)!.push(prescription);
    }

    // 检查每个ATC 4级分组
    for (const [atc4Prefix, groupPrescriptions] of atc4Groups) {
      // 只有多于1条处方才可能重复
      if (groupPrescriptions.length < 2) continue;

      // 检查是否来自不同医院（跨院重复用药）
      const hospitals = new Set(groupPrescriptions.map(p => p.hospitalName));
      const isCrossHospital = hospitals.size > 1;

      // 检查是否为不同药品（同ATC4级但不同药品）
      const drugNames = new Set(groupPrescriptions.map(p => p.drugName.toLowerCase()));
      const isDifferentDrug = drugNames.size > 1;

      // 只有跨院或不同药品才标记为重复
      if (isCrossHospital || isDifferentDrug) {
        // 按药品名称细分
        const drugGroups = new Map<string, Prescription[]>();
        for (const p of groupPrescriptions) {
          const key = p.drugName.toLowerCase();
          if (!drugGroups.has(key)) {
            drugGroups.set(key, []);
          }
          drugGroups.get(key)!.push(p);
        }

        // 如果有多种不同药品在同一ATC4级，标记为重复
        if (drugGroups.size > 1) {
          const riskLevel = this.assessRiskByAtcLevel(4, groupPrescriptions.length, isCrossHospital);
          const riskDescription = this.generateRiskDescription(4, groupPrescriptions, isCrossHospital);

          // 创建唯一标识，避免重复添加
          const pairKey = atc4Prefix;
          if (!processedPairs.has(pairKey)) {
            processedPairs.add(pairKey);

            duplicateItems.push({
              drugName: `${drugGroups.size} 种同类药品`,
              atcCode: atc4Prefix,
              matchLevel: 4,
              prescriptions: groupPrescriptions,
              riskLevel,
              riskDescription
            });
          }
        } else if (isCrossHospital) {
          // 同一药品但跨院开药
          const riskLevel = RiskLevel.MEDIUM;
          const riskDescription = `同一药品 "${groupPrescriptions[0].drugName}" 在 ${hospitals.size} 家医院开具`;

          const pairKey = `${atc4Prefix}-cross`;
          if (!processedPairs.has(pairKey)) {
            processedPairs.add(pairKey);

            duplicateItems.push({
              drugName: groupPrescriptions[0].drugName,
              atcCode: atc4Prefix,
              matchLevel: 4,
              prescriptions: groupPrescriptions,
              riskLevel,
              riskDescription
            });
          }
        }
      }
    }

    // 按风险等级排序（高风险在前）
    duplicateItems.sort((a, b) => {
      const riskOrder = { [RiskLevel.HIGH]: 0, [RiskLevel.MEDIUM]: 1, [RiskLevel.LOW]: 2 };
      return riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    });

    return duplicateItems;
  }

  /**
   * 根据ATC层级评估风险等级
   * @param atcLevel ATC匹配层级
   * @param duplicateCount 重复次数
   * @param isCrossHospital 是否跨院
   * @returns 风险等级
   */
  private assessRiskByAtcLevel(atcLevel: number, duplicateCount: number, isCrossHospital: boolean): RiskLevel {
    // ATC 4级匹配 + 跨院 + 多次重复 = 高风险
    if (atcLevel === 4 && isCrossHospital && duplicateCount >= this.config.highRiskThreshold) {
      return RiskLevel.HIGH;
    }

    // ATC 4级匹配 + 跨院 = 中风险
    if (atcLevel === 4 && isCrossHospital) {
      return RiskLevel.MEDIUM;
    }

    // ATC 4级匹配 + 多次重复 = 中风险
    if (atcLevel === 4 && duplicateCount >= this.config.mediumRiskThreshold) {
      return RiskLevel.MEDIUM;
    }

    // ATC 4级匹配 = 低风险
    if (atcLevel === 4) {
      return RiskLevel.LOW;
    }

    // ATC 3级匹配 = 低风险
    if (atcLevel === 3) {
      return RiskLevel.LOW;
    }

    return RiskLevel.LOW;
  }

  /**
   * 生成风险说明
   * @param atcLevel ATC匹配层级
   * @param prescriptions 处方记录数组
   * @param isCrossHospital 是否跨院
   * @returns 风险说明文本
   */
  private generateRiskDescription(atcLevel: number, prescriptions: Prescription[], isCrossHospital: boolean): string {
    const drugNames = [...new Set(prescriptions.map(p => p.drugName))];
    const hospitals = [...new Set(prescriptions.map(p => p.hospitalName))];

    let description = `检测到 ${drugNames.length} 种药品属于同一ATC ${atcLevel}级分类：${drugNames.join('、')}。`;

    if (isCrossHospital) {
      description += ` 涉及 ${hospitals.length} 家医院：${hospitals.join('、')}。`;
    }

    // 获取ATC分类描述
    const atcPrefix = getAtcLevelPrefix(prescriptions[0].atcCode, atcLevel);
    const drugInfo = getDrugByAtcCode(prescriptions[0].atcCode);
    if (drugInfo) {
      const levelDescription = getAtcLevelDescription(drugInfo, atcLevel);
      if (levelDescription) {
        description += ` 药理分类：${levelDescription}。`;
      }
    }

    return description;
  }

  /**
   * 计算总风险等级
   * @param duplicateItems 重复用药项数组
   * @returns 总风险等级
   */
  private calculateOverallRisk(duplicateItems: DuplicateItem[]): RiskLevel {
    if (duplicateItems.some(item => item.riskLevel === RiskLevel.HIGH)) {
      return RiskLevel.HIGH;
    }
    if (duplicateItems.some(item => item.riskLevel === RiskLevel.MEDIUM)) {
      return RiskLevel.MEDIUM;
    }
    return RiskLevel.LOW;
  }

  /**
   * 生成建议文本
   * @param duplicateItems 重复用药项数组
   * @param overallRiskLevel 总风险等级
   * @returns 建议文本
   */
  private generateSuggestion(duplicateItems: DuplicateItem[], overallRiskLevel: RiskLevel): string {
    const suggestions: string[] = [];

    switch (overallRiskLevel) {
      case RiskLevel.HIGH:
        suggestions.push('【重要提醒】检测到高风险重复用药，建议立即咨询医生或药师。');
        suggestions.push('请携带所有相关药品及处方信息，由专业人员评估用药方案。');
        break;
      case RiskLevel.MEDIUM:
        suggestions.push('【提醒】检测到可能存在的重复用药。');
        suggestions.push('建议下次就诊时告知医生您正在使用的所有药品，包括其他医院开具的药品。');
        break;
      case RiskLevel.LOW:
        suggestions.push('【提示】检测到同类药品使用记录。');
        suggestions.push('请注意观察用药反应，如有不适请及时就医。');
        break;
    }

    // 添加具体建议
    const crossHospitalItems = duplicateItems.filter(item =>
      new Set(item.prescriptions.map(p => p.hospitalName)).size > 1
    );

    if (crossHospitalItems.length > 0) {
      suggestions.push('跨院开药时，请主动向医生说明您在其他医院的用药情况。');
    }

    return suggestions.join('\n');
  }

  /**
   * 更新检测配置
   * @param config 新的配置（部分）
   */
  updateConfig(config: Partial<DetectionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 获取当前配置
   * @returns 当前检测配置
   */
  getConfig(): DetectionConfig {
    return { ...this.config };
  }

  /**
   * 按ATC层级检测重复用药
   * @param prescriptions 处方记录数组
   * @param atcLevel ATC匹配层级（1-5，默认4）
   * @returns 重复用药检测结果数组
   */
  findDuplicatesByAtc(prescriptions: Prescription[], atcLevel: number = 4): DuplicateResult[] {
    const results: DuplicateResult[] = [];

    // 按患者分组处理
    const patientGroups = this.groupByPatient(prescriptions);

    for (const [patientId, patientPrescriptions] of patientGroups) {
      if (patientPrescriptions.length < 2) {
        continue; // 处方数量不足，无法检测重复
      }

      // 按ATC层级检测重复
      const duplicateItems = this.findDuplicatesAtLevel(patientPrescriptions, atcLevel);

      if (duplicateItems.length > 0) {
        // 计算总风险等级
        const overallRiskLevel = this.calculateOverallRisk(duplicateItems);

        // 生成建议
        const suggestion = this.generateSuggestion(duplicateItems, overallRiskLevel);

        // 获取患者姓名（从第一条处方记录）
        const patientName = patientPrescriptions[0]?.patientName || '未知';

        results.push({
          patientId,
          patientName,
          detectionTime: new Date().toISOString(),
          timeWindowDays: this.config.timeWindowDays,
          duplicateItems,
          overallRiskLevel,
          suggestion,
          detectionNote: `检测到 ${duplicateItems.length} 组ATC ${atcLevel}级重复用药`
        });
      }
    }

    return results;
  }

  /**
   * 在指定ATC层级查找重复用药
   * @param prescriptions 处方记录数组
   * @param atcLevel ATC层级（1-5）
   * @returns 重复用药项数组
   */
  private findDuplicatesAtLevel(prescriptions: Prescription[], atcLevel: number): DuplicateItem[] {
    const duplicateItems: DuplicateItem[] = [];
    const processedPairs = new Set<string>();

    // 过滤掉ATC编码缺失的处方
    const validPrescriptions = prescriptions.filter(p => p.atcCode && p.atcCode.length > 0);

    if (validPrescriptions.length < 2) {
      return []; // 有效处方不足
    }

    // 按ATC层级分组
    const atcGroups = new Map<string, Prescription[]>();

    for (const prescription of validPrescriptions) {
      const atcPrefix = getAtcLevelPrefix(prescription.atcCode, atcLevel);
      if (!atcPrefix) {
        // ATC编码长度不足，跳过
        continue;
      }

      if (!atcGroups.has(atcPrefix)) {
        atcGroups.set(atcPrefix, []);
      }
      atcGroups.get(atcPrefix)!.push(prescription);
    }

    // 检查每个ATC分组
    for (const [atcPrefix, groupPrescriptions] of atcGroups) {
      // 只有多于1条处方才可能重复
      if (groupPrescriptions.length < 2) continue;

      // 检查是否来自不同医院（跨院重复用药）
      const hospitals = new Set(groupPrescriptions.map(p => p.hospitalName));
      const isCrossHospital = hospitals.size > 1;

      // 检查是否为不同药品
      const drugNames = new Set(groupPrescriptions.map(p => p.drugName.toLowerCase()));
      const isDifferentDrug = drugNames.size > 1;

      // 只有跨院或不同药品才标记为重复
      if (isCrossHospital || isDifferentDrug) {
        const riskLevel = this.assessRiskByAtcLevel(atcLevel, groupPrescriptions.length, isCrossHospital);
        const riskDescription = this.generateRiskDescription(atcLevel, groupPrescriptions, isCrossHospital);

        // 创建唯一标识，避免重复添加
        const pairKey = `${atcLevel}-${atcPrefix}`;
        if (!processedPairs.has(pairKey)) {
          processedPairs.add(pairKey);

          duplicateItems.push({
            drugName: isDifferentDrug ? `${drugNames.size} 种同类药品` : groupPrescriptions[0].drugName,
            atcCode: atcPrefix,
            matchLevel: atcLevel,
            prescriptions: groupPrescriptions,
            riskLevel,
            riskDescription
          });
        }
      }
    }

    // 按风险等级排序（高风险在前）
    duplicateItems.sort((a, b) => {
      const riskOrder = { [RiskLevel.HIGH]: 0, [RiskLevel.MEDIUM]: 1, [RiskLevel.LOW]: 2 };
      return riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    });

    return duplicateItems;
  }
}

/**
 * 创建默认检测器实例
 */
export function createDetector(config?: Partial<DetectionConfig>): DuplicateDetector {
  return new DuplicateDetector(config);
}

/**
 * 快捷检测函数
 * @param prescriptions 处方记录数组
 * @param timeWindowDays 时间窗口（天数）
 * @param config 检测配置
 * @returns 重复用药检测结果数组
 */
export function detectDuplicates(
  prescriptions: Prescription[],
  timeWindowDays?: number,
  config?: Partial<DetectionConfig>
): DuplicateResult[] {
  const detector = new DuplicateDetector(config);
  return detector.detectDuplicates(prescriptions, timeWindowDays);
}
