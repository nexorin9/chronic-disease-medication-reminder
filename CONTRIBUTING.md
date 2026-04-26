# 贡献指南

感谢您对门特慢病跨院重复用药提醒卡生成器项目的关注！本文档将帮助您了解如何为项目做出贡献。

## 目录

- [行为准则](#行为准则)
- [如何贡献](#如何贡献)
- [开发环境设置](#开发环境设置)
- [代码风格规范](#代码风格规范)
- [提交信息规范](#提交信息规范)
- [测试要求](#测试要求)
- [Pull Request 流程](#pull-request-流程)
- [发布流程](#发布流程)

## 行为准则

- 尊重所有贡献者
- 保持专业和建设性的讨论
- 接受建设性批评
- 关注对社区最有利的事情

## 如何贡献

### 报告 Bug

如果您发现了 Bug，请通过 [GitHub Issues](../../issues) 提交报告。提交时请包含：

1. **Bug 描述**：清晰简洁地描述问题
2. **复现步骤**：详细的复现步骤
3. **预期行为**：您期望发生什么
4. **实际行为**：实际发生了什么
5. **环境信息**：
   - Node.js 版本 (`node -v`)
   - npm 版本 (`npm -v`)
   - 操作系统
6. **日志/截图**：如有相关日志或截图，请附上

### 提出新功能

欢迎提出新功能建议！请在 Issue 中详细描述：

1. **功能描述**：您希望实现什么功能
2. **使用场景**：这个功能解决什么问题
3. **实现思路**：如果您有实现思路，请分享

### 提交代码

1. Fork 本仓库
2. 创建功能分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'feat: add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

## 开发环境设置

### 环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0
- Git

### 安装步骤

```bash
# 克隆仓库
git clone https://github.com/your-username/chronic-disease-medication-reminder.git
cd chronic-disease-medication-reminder

# 安装依赖
npm install

# 构建项目
npm run build

# 运行测试
npm test
```

### 项目结构

```
chronic-disease-medication-reminder/
├── src/
│   ├── types/          # 类型定义
│   ├── loaders/        # 数据加载器
│   ├── detector/       # 检测引擎
│   ├── generator/      # 提醒卡生成器
│   ├── export/         # 输出模块
│   ├── push/           # 推送服务
│   ├── cli/            # CLI 工具
│   ├── api/            # Web API
│   ├── config/         # 配置加载
│   ├── validation/     # 输入验证
│   └── utils/          # 工具函数
├── tests/              # 测试文件
├── data/               # 示例数据
├── templates/          # 模板文件
├── docs/               # 文档
└── config/             # 配置文件
```

## 代码风格规范

### TypeScript 规范

#### 命名规范

| 类型 | 命名风格 | 示例 |
|------|----------|------|
| 类名 | PascalCase | `DuplicateDetector` |
| 接口名 | PascalCase | `Prescription` |
| 函数名 | camelCase | `detectDuplicates` |
| 变量名 | camelCase | `prescriptions` |
| 常量名 | UPPER_SNAKE_CASE | `DEFAULT_CONFIG` |
| 文件名 | camelCase | `duplicateDetector.ts` |
| 目录名 | camelCase | `detector/` |

#### 类型定义

```typescript
// 优先使用 interface 定义对象类型
interface Prescription {
  patientId: string;
  patientName: string;
  drugName: string;
  atcCode: string;
  hospitalName: string;
  prescriptionDate: string;
  quantity: number;
}

// 使用 type 定义联合类型、交叉类型
type RiskLevel = 'high' | 'medium' | 'low';

// 使用枚举定义常量集合
enum OutputFormat {
  PDF = 'pdf',
  TXT = 'txt',
  JSON = 'json'
}
```

#### 函数规范

```typescript
// 函数必须有 JSDoc 注释（公共 API）
/**
 * 检测重复用药
 * @param prescriptions 处方数据数组
 * @param timeWindowDays 时间窗口天数
 * @returns 重复用药检测结果数组
 */
function detectDuplicates(
  prescriptions: Prescription[],
  timeWindowDays: number = 30
): DuplicateResult[] {
  // 实现...
}

// 私有函数可以省略 JSDoc
private groupByPatient(prescriptions: Prescription[]): Map<string, Prescription[]> {
  // 实现...
}
```

#### 错误处理

```typescript
// 使用自定义错误类
import { DataLoadError, DetectionError } from '../utils/errors';

// 抛出具体错误
if (!prescriptions.length) {
  throw DetectionError.noPrescriptions('处方数据为空');
}

// 使用 try-catch 处理异步错误
try {
  const data = await fs.readFile(path, 'utf-8');
  return JSON.parse(data);
} catch (error) {
  throw DataLoadError.parseError(path, error);
}
```

### 代码组织

#### 模块导出

```typescript
// src/detector/index.ts - 统一导出
export { DuplicateDetector, detectDuplicates, createDetector } from './duplicateDetector';
export { assessRisk, assessRisks } from './riskAssessor';
export { generateSuggestion, generateSuggestions } from './suggestionGenerator';
```

#### 导入顺序

```typescript
// 1. Node.js 内置模块
import fs from 'fs';
import path from 'path';

// 2. 第三方模块
import express from 'express';
import { Command } from 'commander';

// 3. 项目内部模块
import { Prescription, DuplicateResult } from '../types';
import { loadPrescriptions } from '../loaders/prescriptionLoader';
```

### 注释规范

```typescript
// 单行注释：解释为什么这样做
// 使用 Map 提高查找性能，O(1) 复杂度
const patientMap = new Map<string, Prescription[]>();

/**
 * 多行注释：解释复杂逻辑
 * ATC 4 级分类匹配规则：
 * - 前 4 位相同表示药理作用相同
 * - 例如：C08CA01 和 C08CA02 都是钙通道阻滞剂
 */
function isSameAtcLevel(atc1: string, atc2: string, level: number): boolean {
  return atc1.substring(0, level + 1) === atc2.substring(0, level + 1);
}
```

### ESLint 配置

项目使用 TypeScript ESLint，运行检查：

```bash
npm run lint
```

## 提交信息规范

### 提交信息格式

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Type 类型

| Type | 说明 | 示例 |
|------|------|------|
| `feat` | 新功能 | `feat: add batch export feature` |
| `fix` | Bug 修复 | `fix: correct ATC level matching` |
| `docs` | 文档更新 | `docs: update API documentation` |
| `style` | 代码格式（不影响功能） | `style: format code with prettier` |
| `refactor` | 重构（不增加功能、不修复 Bug） | `refactor: extract detection logic` |
| `perf` | 性能优化 | `perf: optimize prescription indexing` |
| `test` | 测试相关 | `test: add unit tests for detector` |
| `chore` | 构建/工具相关 | `chore: update dependencies` |
| `ci` | CI/CD 相关 | `ci: add GitHub Actions workflow` |

### Scope 范围

可选的范围标识，表示影响的模块：

- `detector`：检测引擎
- `generator`：提醒卡生成器
- `api`：Web API
- `cli`：命令行工具
- `export`：输出模块
- `loaders`：数据加载器
- `config`：配置相关

### 示例

```bash
# 新功能
feat(detector): add support for ATC 5 level matching

Add ability to detect duplicates at ATC 5 level (chemical substance level).
This allows more precise detection of same drug with different formulations.

Closes #123

# Bug 修复
fix(export): correct PDF font path resolution

Fix issue where PDF export fails when font path contains spaces.

Fixes #456

# 文档更新
docs: add contributing guide

Add CONTRIBUTING.md with code style guidelines and commit conventions.
```

## 测试要求

### 测试覆盖率要求

- 新增代码测试覆盖率不低于 80%
- 核心模块（detector、generator）测试覆盖率不低于 90%
- 所有 Bug 修复必须包含回归测试

### 测试文件组织

```
tests/
├── detector/           # 检测引擎测试
│   ├── duplicateDetector.test.ts
│   ├── riskAssessor.test.ts
│   └── suggestionGenerator.test.ts
├── generator/          # 生成器测试
│   └── reminderCardGenerator.test.ts
├── loaders/            # 加载器测试
│   ├── atcLoader.test.ts
│   └── prescriptionLoader.test.ts
├── utils/              # 工具函数测试
│   └── performance.test.ts
└── integration/        # 集成测试
    ├── cli.test.ts
    └── api.test.ts
```

### 测试编写规范

```typescript
describe('DuplicateDetector', () => {
  // 每个测试前重置状态
  beforeEach(() => {
    clearCache();
  });

  describe('detectDuplicates', () => {
    it('should detect duplicates with same ATC 4 level', () => {
      // Arrange
      const prescriptions: Prescription[] = [
        { patientId: 'P001', drugName: '氨氯地平', atcCode: 'C08CA01', ... },
        { patientId: 'P001', drugName: '硝苯地平', atcCode: 'C08CA05', ... }
      ];

      // Act
      const results = detectDuplicates(prescriptions);

      // Assert
      expect(results).toHaveLength(1);
      expect(results[0].riskLevel).toBe('high');
    });

    it('should return empty array when no duplicates', () => {
      const prescriptions: Prescription[] = [
        { patientId: 'P001', drugName: '氨氯地平', atcCode: 'C08CA01', ... },
        { patientId: 'P002', drugName: '二甲双胍', atcCode: 'A10BA02', ... }
      ];

      const results = detectDuplicates(prescriptions);

      expect(results).toHaveLength(0);
    });
  });
});
```

### 运行测试

```bash
# 运行所有测试
npm test

# 运行特定测试文件
npm test -- --testPathPatterns="duplicateDetector"

# 运行并生成覆盖率报告
npm run test:coverage

# 监视模式
npm test -- --watch
```

## Pull Request 流程

### 提交前检查清单

- [ ] 代码通过 `npm run lint` 检查
- [ ] 所有测试通过 `npm test`
- [ ] 新功能有对应测试
- [ ] 文档已更新（如需要）
- [ ] 提交信息符合规范

### PR 标题格式

与提交信息格式相同：

```
feat(detector): add ATC 5 level matching support
```

### PR 描述模板

```markdown
## 变更类型
- [ ] Bug 修复
- [ ] 新功能
- [ ] 重构
- [ ] 文档更新
- [ ] 其他

## 变更说明
<!-- 描述这个 PR 做了什么 -->

## 相关 Issue
<!-- 关联的 Issue 编号，如 Closes #123 -->

## 测试说明
<!-- 如何测试这些变更 -->

## 截图
<!-- 如有 UI 变更，请附上截图 -->

## 其他说明
<!-- 任何需要 reviewer 注意的事项 -->
```

### Code Review 要求

- 所有 PR 需要至少 1 个 reviewer 批准
- CI 检查必须全部通过
- 解决所有 review 意见后才能合并

## 发布流程

### 版本号规范

遵循 [语义化版本](https://semver.org/lang/zh-CN/)：

- **主版本号（MAJOR）**：不兼容的 API 变更
- **次版本号（MINOR）**：向后兼容的功能新增
- **修订号（PATCH）**：向后兼容的问题修复

### 发布步骤

1. **创建发布分支**

```bash
git checkout -b release/v1.2.0
```

2. **更新版本号**

```bash
npm version minor  # 或 major/patch
```

3. **更新 CHANGELOG**

在 `CHANGELOG.md` 中记录变更：

```markdown
## [1.2.0] - 2024-01-15

### Added
- ATC 5 级匹配支持
- 批量导出 Excel 功能

### Fixed
- PDF 中文字体显示问题

### Changed
- 优化检测算法性能
```

4. **运行完整测试**

```bash
npm run lint
npm test
npm run build
```

5. **创建标签并推送**

```bash
git tag v1.2.0
git push origin v1.2.0
```

6. **GitHub Release**

在 GitHub 上创建 Release，包含：
- 版本号和标签
- CHANGELOG 内容
- 安装包（如有）

### 自动化发布

项目配置了 GitHub Actions 自动发布：

- 推送 `v*` 标签时自动触发
- 自动发布到 npm（需配置 `NPM_TOKEN` secret）
- 自动创建 GitHub Release

## 获取帮助

- 查看 [文档](docs/)
- 提交 [Issue](../../issues)
- 参与 [讨论](../../discussions)

---

再次感谢您的贡献！
