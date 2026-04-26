/**
 * 模板引擎模块
 * 支持简单的模板变量替换和条件渲染
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * 模板数据类型
 */
export type TemplateData = Record<string, unknown>;

/**
 * 模板引擎配置
 */
export interface TemplateEngineConfig {
  /** 左分隔符 */
  leftDelimiter: string;
  /** 右分隔符 */
  rightDelimiter: string;
  /** 是否移除空行 */
  removeEmptyLines: boolean;
  /** 是否移除多余空白 */
  trimWhitespace: boolean;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: TemplateEngineConfig = {
  leftDelimiter: '{{',
  rightDelimiter: '}}',
  removeEmptyLines: false,
  trimWhitespace: false
};

/**
 * 模板引擎类
 */
export class TemplateEngine {
  private config: TemplateEngineConfig;

  constructor(config: Partial<TemplateEngineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 渲染模板
   * @param template 模板字符串
   * @param data 数据对象
   * @returns 渲染后的字符串
   */
  render(template: string, data: TemplateData): string {
    let result = template;

    // 处理条件块 {{#if condition}}...{{/if}}
    result = this.processConditionals(result, data);

    // 处理循环块 {{#each array}}...{{/each}}
    result = this.processLoops(result, data);

    // 处理简单变量替换 {{variable}}
    result = this.processVariables(result, data);

    // 后处理
    if (this.config.removeEmptyLines) {
      result = this.removeEmptyLines(result);
    }

    if (this.config.trimWhitespace) {
      result = this.trimLines(result);
    }

    return result;
  }

  /**
   * 从文件加载并渲染模板
   * @param templatePath 模板文件路径
   * @param data 数据对象
   * @returns 渲染后的字符串
   */
  renderFile(templatePath: string, data: TemplateData): string {
    const absolutePath = path.isAbsolute(templatePath)
      ? templatePath
      : path.resolve(process.cwd(), templatePath);

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`模板文件不存在: ${absolutePath}`);
    }

    const template = fs.readFileSync(absolutePath, 'utf-8');
    return this.render(template, data);
  }

  /**
   * 处理条件块
   * @param template 模板字符串
   * @param data 数据对象
   * @returns 处理后的字符串
   */
  private processConditionals(template: string, data: TemplateData): string {
    let result = template;
    const { leftDelimiter, rightDelimiter } = this.config;

    // 匹配 {{#if variable}}...{{/if}} 模式
    const ifPattern = new RegExp(
      `${this.escapeRegex(leftDelimiter)}#if\\s+(\\w+)${this.escapeRegex(rightDelimiter)}([\\s\\S]*?)${this.escapeRegex(leftDelimiter)}/if${this.escapeRegex(rightDelimiter)}`,
      'g'
    );

    result = result.replace(ifPattern, (_, variableName: string, content: string) => {
      const value = this.getNestedValue(data, variableName);
      const condition = this.evaluateCondition(value);
      return condition ? content : '';
    });

    return result;
  }

  /**
   * 处理循环块
   * @param template 模板字符串
   * @param data 数据对象
   * @returns 处理后的字符串
   */
  private processLoops(template: string, data: TemplateData): string {
    let result = template;
    const { leftDelimiter, rightDelimiter } = this.config;

    // 匹配 {{#each array}}...{{/each}} 模式
    const eachPattern = new RegExp(
      `${this.escapeRegex(leftDelimiter)}#each\\s+(\\w+)${this.escapeRegex(rightDelimiter)}([\\s\\S]*?)${this.escapeRegex(leftDelimiter)}/each${this.escapeRegex(rightDelimiter)}`,
      'g'
    );

    result = result.replace(eachPattern, (_, arrayName: string, itemTemplate: string) => {
      const array = this.getNestedValue(data, arrayName);

      if (!Array.isArray(array) || array.length === 0) {
        return '';
      }

      // 为每个数组项渲染模板
      const renderedItems = array.map((item, index) => {
        // 创建包含当前项数据的上下文
        const itemData: TemplateData = {
          ...data,
          ...item,
          '@index': index,
          '@first': index === 0,
          '@last': index === array.length - 1
        };

        // 处理条件块（在循环内部）
        let rendered = this.processConditionals(itemTemplate, itemData);
        // 处理变量替换
        rendered = this.processVariables(rendered, itemData);

        return rendered;
      });

      return renderedItems.join('');
    });

    return result;
  }

  /**
   * 处理简单变量替换
   * @param template 模板字符串
   * @param data 数据对象
   * @returns 处理后的字符串
   */
  private processVariables(template: string, data: TemplateData): string {
    let result = template;
    const { leftDelimiter, rightDelimiter } = this.config;

    // 匹配 {{variable}} 模式
    const varPattern = new RegExp(
      `${this.escapeRegex(leftDelimiter)}(\\w+)${this.escapeRegex(rightDelimiter)}`,
      'g'
    );

    result = result.replace(varPattern, (_, variableName: string) => {
      const value = this.getNestedValue(data, variableName);

      if (value === undefined || value === null) {
        return '';
      }

      if (typeof value === 'object') {
        return JSON.stringify(value);
      }

      return String(value);
    });

    return result;
  }

  /**
   * 获取嵌套值（支持点号路径）
   * @param data 数据对象
   * @param path 路径字符串
   * @returns 值
   */
  private getNestedValue(data: TemplateData, path: string): unknown {
    const keys = path.split('.');
    let value: unknown = data;

    for (const key of keys) {
      if (value === null || value === undefined) {
        return undefined;
      }

      if (typeof value === 'object') {
        value = (value as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }

    return value;
  }

  /**
   * 评估条件值
   * @param value 值
   * @returns 布尔结果
   */
  private evaluateCondition(value: unknown): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      return value !== 0;
    }

    if (typeof value === 'string') {
      return value.length > 0;
    }

    if (Array.isArray(value)) {
      return value.length > 0;
    }

    return value !== null && value !== undefined;
  }

  /**
   * 转义正则表达式特殊字符
   * @param str 字符串
   * @returns 转义后的字符串
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * 移除空行
   * @param str 字符串
   * @returns 处理后的字符串
   */
  private removeEmptyLines(str: string): string {
    return str
      .split('\n')
      .filter(line => line.trim().length > 0)
      .join('\n');
  }

  /**
   * 移除每行首尾空白
   * @param str 字符串
   * @returns 处理后的字符串
   */
  private trimLines(str: string): string {
    return str
      .split('\n')
      .map(line => line.trim())
      .join('\n');
  }
}

/**
 * 默认模板引擎实例
 */
const defaultEngine = new TemplateEngine();

/**
 * 渲染模板（使用默认配置）
 * @param template 模板字符串
 * @param data 数据对象
 * @returns 渲染后的字符串
 */
export function renderTemplate(template: string, data: TemplateData): string {
  return defaultEngine.render(template, data);
}

/**
 * 从文件加载并渲染模板（使用默认配置）
 * @param templatePath 模板文件路径
 * @param data 数据对象
 * @returns 渲染后的字符串
 */
export function renderTemplateFile(templatePath: string, data: TemplateData): string {
  return defaultEngine.renderFile(templatePath, data);
}

/**
 * 创建模板引擎实例
 * @param config 配置选项
 * @returns 模板引擎实例
 */
export function createTemplateEngine(config: Partial<TemplateEngineConfig> = {}): TemplateEngine {
  return new TemplateEngine(config);
}
