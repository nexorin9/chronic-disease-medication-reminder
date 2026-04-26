/**
 * CLI集成测试
 * 测试CLI完整流程
 */

import * as path from 'path';
import * as fs from 'fs';
import { execSync, spawn } from 'child_process';

// 测试数据路径
const projectRoot = path.join(__dirname, '..', '..');
const dataDir = path.join(projectRoot, 'data');
const outputDir = path.join(projectRoot, 'test-output');
const samplePrescriptionsPath = path.join(dataDir, 'sample-prescriptions.json');
const drugAtcCodesPath = path.join(dataDir, 'drug-atc-codes.json');
const distDir = path.join(projectRoot, 'dist');

// CLI命令路径
const cliPath = path.join(distDir, 'cli', 'index.js');

// 确保dist目录存在
function ensureDistExists(): void {
  if (!fs.existsSync(distDir)) {
    // 如果dist不存在，先构建
    execSync('npm run build', { cwd: projectRoot, stdio: 'inherit' });
  }
}

// 清理测试输出目录
function cleanupOutputDir(): void {
  if (fs.existsSync(outputDir)) {
    const files = fs.readdirSync(outputDir);
    for (const file of files) {
      const filePath = path.join(outputDir, file);
      if (fs.statSync(filePath).isDirectory()) {
        fs.rmSync(filePath, { recursive: true });
      } else {
        fs.unlinkSync(filePath);
      }
    }
  } else {
    fs.mkdirSync(outputDir, { recursive: true });
  }
}

// 执行CLI命令
function runCliCommand(args: string[]): { stdout: string; stderr: string; exitCode: number } {
  try {
    const stdout = execSync(`node "${cliPath}" ${args.join(' ')}`, {
      cwd: projectRoot,
      encoding: 'utf-8',
      timeout: 30000
    });
    return { stdout, stderr: '', exitCode: 0 };
  } catch (error: any) {
    return {
      stdout: error.stdout || '',
      stderr: error.stderr || '',
      exitCode: error.status || 1
    };
  }
}

describe('CLI Integration Tests', () => {
  beforeAll(() => {
    ensureDistExists();
    cleanupOutputDir();
  });

  afterAll(() => {
    // 清理测试输出
    cleanupOutputDir();
  });

  describe('CLI Help and Version', () => {
    test('should show help message', () => {
      const result = runCliCommand(['--help']);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('门特慢病跨院重复用药提醒卡生成器');
      expect(result.stdout).toContain('detect');
      expect(result.stdout).toContain('generate');
      expect(result.stdout).toContain('batch');
      expect(result.stdout).toContain('search');
      expect(result.stdout).toContain('stats');
    });

    test('should show version', () => {
      const result = runCliCommand(['--version']);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('1.0.0');
    });

    test('should show detect command help', () => {
      const result = runCliCommand(['detect', '--help']);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('检测重复用药');
      expect(result.stdout).toContain('--input');
      expect(result.stdout).toContain('--output');
      expect(result.stdout).toContain('--format');
      expect(result.stdout).toContain('--time-window');
    });
  });

  describe('detect command', () => {
    test('should detect duplicates from sample data', () => {
      const result = runCliCommand([
        'detect',
        '-i', samplePrescriptionsPath,
        '-o', outputDir,
        '-f', 'json',
        '--verbose'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('处方记录');
      expect(result.stdout).toContain('检测');

      // 验证输出文件
      const outputPath = path.join(outputDir, 'detection-result.json');
      expect(fs.existsSync(outputPath)).toBe(true);

      // 验证输出内容
      const outputContent = fs.readFileSync(outputPath, 'utf-8');
      const outputData = JSON.parse(outputContent);
      expect(Array.isArray(outputData)).toBe(true);
      expect(outputData.length).toBeGreaterThan(0);

      // 验证结果结构
      const firstResult = outputData[0];
      expect(firstResult).toHaveProperty('patientId');
      expect(firstResult).toHaveProperty('patientName');
      expect(firstResult).toHaveProperty('duplicateItems');
      expect(firstResult).toHaveProperty('overallRiskLevel');
      expect(firstResult).toHaveProperty('suggestion');
    });

    test('should output txt format', () => {
      const result = runCliCommand([
        'detect',
        '-i', samplePrescriptionsPath,
        '-o', outputDir,
        '-f', 'txt'
      ]);

      expect(result.exitCode).toBe(0);

      const outputPath = path.join(outputDir, 'detection-result.txt');
      expect(fs.existsSync(outputPath)).toBe(true);

      const outputContent = fs.readFileSync(outputPath, 'utf-8');
      expect(outputContent).toContain('重复用药检测结果');
      expect(outputContent).toContain('患者');
    });

    test('should handle custom time window', () => {
      const result = runCliCommand([
        'detect',
        '-i', samplePrescriptionsPath,
        '-o', outputDir,
        '-f', 'json',
        '-t', '60'
      ]);

      expect(result.exitCode).toBe(0);

      const outputPath = path.join(outputDir, 'detection-result.json');
      const outputContent = fs.readFileSync(outputPath, 'utf-8');
      const outputData = JSON.parse(outputContent);

      // 60天时间窗口应该检测到更多重复
      expect(outputData.length).toBeGreaterThan(0);
    });

    test('should handle invalid input file', () => {
      const result = runCliCommand([
        'detect',
        '-i', '/nonexistent/file.json',
        '-o', outputDir
      ]);

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain('错误');
    });
  });

  describe('generate command', () => {
    test('should generate reminder card for specific patient', () => {
      const result = runCliCommand([
        'generate',
        '-i', samplePrescriptionsPath,
        '-p', 'P001',
        '-o', path.join(outputDir, 'reminder-P001.json'),
        '-f', 'json',
        '--verbose'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('P001');

      const outputPath = path.join(outputDir, 'reminder-P001.json');
      expect(fs.existsSync(outputPath)).toBe(true);

      const outputContent = fs.readFileSync(outputPath, 'utf-8');
      const cardData = JSON.parse(outputContent);

      expect(cardData).toHaveProperty('patientId', 'P001');
      expect(cardData).toHaveProperty('patientName');
      expect(cardData).toHaveProperty('reminderDate');
      expect(cardData).toHaveProperty('duplicateItems');
      expect(cardData).toHaveProperty('disclaimer');
      expect(cardData).toHaveProperty('suggestion');
    });

    test('should generate txt format reminder card', () => {
      const result = runCliCommand([
        'generate',
        '-i', samplePrescriptionsPath,
        '-p', 'P002',
        '-o', path.join(outputDir, 'reminder-P002.txt'),
        '-f', 'txt'
      ]);

      expect(result.exitCode).toBe(0);

      const outputPath = path.join(outputDir, 'reminder-P002.txt');
      expect(fs.existsSync(outputPath)).toBe(true);

      const outputContent = fs.readFileSync(outputPath, 'utf-8');
      expect(outputContent).toContain('提醒卡');
      expect(outputContent).toContain('免责声明');
    });

    test('should handle nonexistent patient', () => {
      const result = runCliCommand([
        'generate',
        '-i', samplePrescriptionsPath,
        '-p', 'NONEXISTENT_PATIENT',
        '-o', outputDir
      ]);

      expect(result.exitCode).toBe(1);
    });
  });

  describe('batch command', () => {
    test('should batch generate reminder cards', () => {
      const batchOutputDir = path.join(outputDir, 'batch');
      if (!fs.existsSync(batchOutputDir)) {
        fs.mkdirSync(batchOutputDir, { recursive: true });
      }

      const result = runCliCommand([
        'batch',
        '-i', samplePrescriptionsPath,
        '-o', batchOutputDir,
        '-f', 'json',
        '--verbose'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('提醒卡');

      // 验证输出文件数量
      const files = fs.readdirSync(batchOutputDir);
      const jsonFiles = files.filter(f => f.endsWith('.json'));
      expect(jsonFiles.length).toBeGreaterThan(0);
    });

    test('should batch generate txt format', () => {
      const batchOutputDir = path.join(outputDir, 'batch-txt');
      if (!fs.existsSync(batchOutputDir)) {
        fs.mkdirSync(batchOutputDir, { recursive: true });
      }

      const result = runCliCommand([
        'batch',
        '-i', samplePrescriptionsPath,
        '-o', batchOutputDir,
        '-f', 'txt'
      ]);

      expect(result.exitCode).toBe(0);

      const files = fs.readdirSync(batchOutputDir);
      const txtFiles = files.filter(f => f.endsWith('.txt'));
      expect(txtFiles.length).toBeGreaterThan(0);
    });
  });

  describe('search command', () => {
    test('should search drugs by keyword', () => {
      const result = runCliCommand([
        'search',
        '-k', '氨氯地平',
        '-l', '5'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('氨氯地平');
      expect(result.stdout).toContain('ATC编码');
    });

    test('should search drugs by ATC code', () => {
      const result = runCliCommand([
        'search',
        '-k', 'C08CA',
        '-l', '10'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('C08CA');
    });

    test('should handle no results', () => {
      const result = runCliCommand([
        'search',
        '-k', '不存在药品',
        '-l', '5'
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('未找到');
    });
  });

  describe('stats command', () => {
    test('should show prescription statistics', () => {
      const result = runCliCommand([
        'stats',
        '-i', samplePrescriptionsPath
      ]);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('处方');
      expect(result.stdout).toContain('患者');
      expect(result.stdout).toContain('医院');
    });
  });

  describe('Error handling', () => {
    test('should handle missing required option', () => {
      const result = runCliCommand(['detect']);
      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain('required');
    });

    test('should handle invalid format option', () => {
      const result = runCliCommand([
        'detect',
        '-i', samplePrescriptionsPath,
        '-o', outputDir,
        '-f', 'invalid_format'
      ]);

      // 应该回退到默认格式或报错
      expect(result.exitCode).toBe(0); // 回退到默认txt格式
    });
  });
});