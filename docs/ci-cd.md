# CI/CD 配置说明

本项目使用 GitHub Actions 实现持续集成和持续部署。

## 工作流概览

### 1. CI 工作流 (`.github/workflows/ci.yml`)

**触发条件**：
- 推送到 `main`、`master`、`develop` 分支
- 向这些分支提交 Pull Request

**执行步骤**：

#### Build Job
- 在 Ubuntu 最新版本运行
- 支持 Node.js 18.x、20.x、22.x 多版本测试
- 安装依赖：`npm ci`
- 构建项目：`npm run build`
- 运行测试：`npm test`
- 生成覆盖率报告（仅 Node.js 20.x）
- 上传覆盖率到 Codecov（仅 Node.js 20.x）

#### Lint Job
- TypeScript 类型检查：`npx tsc --noEmit`

#### Docker Job
- 在 build 和 lint 通过后执行
- 构建 Docker 镜像
- 验证镜像可用

### 2. Release 工作流 (`.github/workflows/release.yml`)

**触发条件**：
- 推送以 `v` 开头的标签（如 `v1.0.0`）

**执行步骤**：

#### Build Job
- 构建和测试项目

#### Publish NPM Job
- 发布到 npm registry（需要配置 `NPM_TOKEN` secret）

#### Create Release Job
- 自动创建 GitHub Release
- 生成 Release Notes

### 3. Dependabot 配置 (`.github/dependabot.yml`)

自动依赖更新：
- npm 依赖：每周检查更新
- Docker 基础镜像：每月检查更新
- GitHub Actions：每月检查更新

## 配置要求

### Secrets 配置

在 GitHub 仓库设置中配置以下 Secrets：

| Secret 名称 | 用途 | 必需 |
|------------|------|------|
| `NPM_TOKEN` | npm 发布令牌 | 发布时必需 |
| `CODECOV_TOKEN` | Codecov 上传令牌 | 可选（Codecov 已配置无令牌模式） |

### 分支保护规则

建议为 `main`/`master` 分支配置以下保护规则：
- 要求 PR 通过 CI 检查才能合并
- 要求至少 1 个审核通过
- 禁止强制推送

## 本地测试 CI

在提交前可以本地模拟 CI 流程：

```bash
# 安装依赖
npm ci

# 类型检查
npx tsc --noEmit

# 构建
npm run build

# 测试
npm test

# 测试覆盖率
npm run test:coverage

# Docker 构建
docker build -t chronic-disease-medication-reminder:test .
```

## 发布流程

1. 确保所有更改已提交并推送到主分支
2. 更新 `package.json` 中的版本号
3. 创建并推送标签：
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
4. GitHub Actions 将自动：
   - 构建和测试项目
   - 发布到 npm（如配置了 NPM_TOKEN）
   - 创建 GitHub Release

## 常见问题

### Q: CI 失败怎么办？

查看 GitHub Actions 日志，常见问题：
- 依赖安装失败：检查 `package-lock.json` 是否同步
- 构建失败：检查 TypeScript 类型错误
- 测试失败：运行 `npm test` 查看具体错误

### Q: 如何跳过 CI？

在提交信息中包含 `[skip ci]` 或 `[ci skip]`：
```bash
git commit -m "docs: update README [skip ci]"
```

### Q: 如何查看覆盖率报告？

- GitHub Actions 构建产物中可下载
- Codecov 网站（如已配置）

## 扩展配置

### 添加 ESLint

如需添加 ESLint 检查，在 CI 中添加：

```yaml
- name: Run ESLint
  run: npm run lint
```

### 添加部署步骤

可在 Release 工作流中添加自动部署：

```yaml
deploy:
  needs: publish-npm
  runs-on: ubuntu-latest
  steps:
    - name: Deploy to production
      run: |
        # 部署脚本
```
