/**
 * API集成测试
 * 测试API完整流程
 */

import * as path from 'path';
import * as fs from 'fs';
import { createServer, startServer, stopServer, ServerConfig } from '../../src/api/server';
import { Express } from 'express';
import { Server as HttpServer } from 'http';

// 测试数据
const projectRoot = path.join(__dirname, '..', '..');
const dataDir = path.join(projectRoot, 'data');
const samplePrescriptionsPath = path.join(dataDir, 'sample-prescriptions.json');
const drugAtcCodesPath = path.join(dataDir, 'drug-atc-codes.json');

// 加载示例数据
function loadSamplePrescriptions(): any[] {
  const content = fs.readFileSync(samplePrescriptionsPath, 'utf-8');
  const data = JSON.parse(content);
  return data.prescriptions || data;
}

function loadDrugAtcCodes(): any[] {
  const content = fs.readFileSync(drugAtcCodesPath, 'utf-8');
  return JSON.parse(content);
}

// 模拟HTTP请求
async function makeRequest(
  app: Express,
  method: string,
  urlPath: string,
  body?: any,
  headers?: Record<string, string>
): Promise<{ status: number; body: any; headers: Record<string, string> }> {
  // 使用Node.js内置http模块模拟请求
  const http = require('http');
  const port = 3999; // 测试端口

  // 对路径进行编码
  const encodedPath = encodeURI(urlPath);

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: port,
      path: encodedPath,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res: any) => {
      let data = '';
      const responseHeaders: Record<string, string> = {};

      for (const [key, value] of Object.entries(res.headers)) {
        responseHeaders[key] = String(value);
      }

      res.on('data', (chunk: any) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const responseBody = data ? JSON.parse(data) : {};
          resolve({
            status: res.statusCode,
            body: responseBody,
            headers: responseHeaders
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            body: data,
            headers: responseHeaders
          });
        }
      });
    });

    req.on('error', (error: Error) => {
      reject(error);
    });

    if (body && method !== 'GET') {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
}

describe('API Integration Tests', () => {
  let app: Express;
  let server: HttpServer;
  const testPort = 3999;

  beforeAll(async () => {
    // 创建服务器
    const { app: expressApp, server: httpServer } = createServer({
      port: testPort,
      host: 'localhost',
      logging: { enabled: false }
    });

    app = expressApp;
    server = httpServer;

    // 启动服务器
    await startServer(app, server, { port: testPort, host: 'localhost' });

    // 加载ATC数据（API依赖）
    const { loadAtcCodes } = await import('../../src/loaders/atcLoader');
    loadAtcCodes(drugAtcCodesPath);
  });

  afterAll(async () => {
    // 停止服务器
    await stopServer(server);
  });

  describe('Health Check', () => {
    test('GET /health should return healthy status', async () => {
      const response = await makeRequest(app, 'GET', '/health');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('uptime');
      expect(response.body).toHaveProperty('version');
    });
  });

  describe('API Root', () => {
    test('GET /api should return API info', async () => {
      const response = await makeRequest(app, 'GET', '/api');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('name');
      expect(response.body).toHaveProperty('version');
      expect(response.body).toHaveProperty('description');
      expect(response.body).toHaveProperty('endpoints');

      // 验证端点列表
      const endpoints = response.body.endpoints;
      expect(endpoints).toHaveProperty('detect');
      expect(endpoints).toHaveProperty('reminder');
      expect(endpoints).toHaveProperty('drugs');
    });
  });

  describe('Detect API', () => {
    test('GET /api/detect/stats should return detection capabilities', async () => {
      const response = await makeRequest(app, 'GET', '/api/detect/stats');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('capabilities');
      expect(response.body.data.capabilities).toHaveProperty('supportedAtcLevels');
      expect(response.body.data.capabilities).toHaveProperty('defaultTimeWindow');
    });

    test('POST /api/detect should detect duplicates', async () => {
      const prescriptions = loadSamplePrescriptions();

      const response = await makeRequest(app, 'POST', '/api/detect', {
        prescriptions: prescriptions.slice(0, 10) // 使用部分数据
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);

      // 验证结果结构
      if (response.body.data.length > 0) {
        const firstResult = response.body.data[0];
        expect(firstResult).toHaveProperty('patientId');
        expect(firstResult).toHaveProperty('patientName');
        expect(firstResult).toHaveProperty('duplicateItems');
        expect(firstResult).toHaveProperty('overallRiskLevel');
        expect(firstResult).toHaveProperty('suggestion');
      }
    });

    test('POST /api/detect/batch should return batch detection with stats', async () => {
      const prescriptions = loadSamplePrescriptions();

      const response = await makeRequest(app, 'POST', '/api/detect/batch', {
        prescriptions: prescriptions
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    test('POST /api/detect should handle empty prescriptions', async () => {
      const response = await makeRequest(app, 'POST', '/api/detect', {
        prescriptions: []
      });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    test('POST /api/detect should handle invalid data', async () => {
      const response = await makeRequest(app, 'POST', '/api/detect', {
        prescriptions: [
          { patientId: 'P001' } // 缺少必填字段
        ]
      });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    test('POST /api/detect should handle custom config', async () => {
      const prescriptions = loadSamplePrescriptions();

      const response = await makeRequest(app, 'POST', '/api/detect', {
        prescriptions: prescriptions.slice(0, 10),
        config: {
          timeWindowDays: 60,
          atcMatchLevel: 3
        }
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
    });
  });

  describe('Reminder API', () => {
    test('POST /api/reminder/generate should generate reminder card', async () => {
      const prescriptions = loadSamplePrescriptions();

      const response = await makeRequest(app, 'POST', '/api/reminder/generate', {
        prescriptions: prescriptions.slice(0, 10)
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('cardId');
      expect(response.body.data).toHaveProperty('cards');
      expect(Array.isArray(response.body.data.cards)).toBe(true);

      if (response.body.data.cards.length > 0) {
        const firstCard = response.body.data.cards[0];
        expect(firstCard).toHaveProperty('patientId');
        expect(firstCard).toHaveProperty('patientName');
        expect(firstCard).toHaveProperty('reminderDate');
        expect(firstCard).toHaveProperty('duplicateItems');
        expect(firstCard).toHaveProperty('disclaimer');
        expect(firstCard).toHaveProperty('suggestion');
      }
    });

    test('POST /api/reminder/generate-text should generate text format', async () => {
      const prescriptions = loadSamplePrescriptions();

      const response = await makeRequest(app, 'POST', '/api/reminder/generate-text', {
        prescriptions: prescriptions.slice(0, 10)
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('text');
      expect(response.body.data).toHaveProperty('cardsCount');
    });

    test('POST /api/reminder/generate should handle empty prescriptions', async () => {
      const response = await makeRequest(app, 'POST', '/api/reminder/generate', {
        prescriptions: []
      });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Drugs API', () => {
    test('GET /api/drugs should return drug list', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('drugs');
      expect(Array.isArray(response.body.data.drugs)).toBe(true);
      expect(response.body.data.drugs.length).toBeGreaterThan(0);

      // 验证药品结构
      const firstDrug = response.body.data.drugs[0];
      expect(firstDrug).toHaveProperty('atcCode');
      expect(firstDrug).toHaveProperty('drugName');
      expect(firstDrug).toHaveProperty('atcLevel1');
    });

    test('GET /api/drugs should support pagination', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs?page=1&limit=10');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('drugs');
      expect(response.body.data.drugs.length).toBeLessThanOrEqual(10);
      expect(response.body.data).toHaveProperty('pagination');
    });

    test('GET /api/drugs should support atcPrefix filter', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs?atcPrefix=C08');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('drugs');
      expect(Array.isArray(response.body.data.drugs)).toBe(true);

      // 所有返回的药品ATC编码应以C08开头
      for (const drug of response.body.data.drugs) {
        expect(drug.atcCode.startsWith('C08')).toBe(true);
      }
    });

    test('GET /api/drugs/:atcCode should return drug details', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs/C08CA01');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');

      const drug = response.body.data;
      expect(drug).toHaveProperty('atcCode', 'C08CA01');
      expect(drug).toHaveProperty('drugName');
      expect(drug).toHaveProperty('atcLevels');

      // 验证ATC层级信息
      const levels = drug.atcLevels;
      expect(Array.isArray(levels)).toBe(true);
      expect(levels.length).toBe(5); // 5个层级
    });

    test('GET /api/drugs/:atcCode should handle invalid ATC code', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs/INVALID');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    test('GET /api/drugs/search should search by name', async () => {
      // 使用英文药品名避免编码问题
      const response = await makeRequest(app, 'GET', '/api/drugs/search?name=C08CA');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body.data).toHaveProperty('drugs');
      expect(Array.isArray(response.body.data.drugs)).toBe(true);
    });

    test('GET /api/drugs/search should handle missing keyword', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs/search');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    test('GET /api/drugs/stats/overview should return drug stats', async () => {
      const response = await makeRequest(app, 'GET', '/api/drugs/stats/overview');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');

      const stats = response.body.data;
      expect(stats).toHaveProperty('totalDrugs');
      expect(stats).toHaveProperty('atc1Categories');
      expect(stats).toHaveProperty('topPharmacologicalCategories');
    });
  });

  describe('CORS and Headers', () => {
    test('should include CORS headers', async () => {
      const response = await makeRequest(app, 'GET', '/health', undefined, {
        'Origin': 'http://example.com'
      });

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });

    test('should handle OPTIONS request', async () => {
      // OPTIONS请求需要特殊处理
      const http = require('http');
      const port = testPort;

      return new Promise((resolve) => {
        const options = {
          hostname: 'localhost',
          port: port,
          path: '/health',
          method: 'OPTIONS',
          headers: {
            'Origin': 'http://example.com',
            'Access-Control-Request-Method': 'GET'
          }
        };

        const req = http.request(options, (res: any) => {
          expect(res.statusCode).toBe(204);
          resolve(undefined);
        });

        req.end();
      });
    });
  });

  describe('Error Handling', () => {
    test('should return 404 for unknown route', async () => {
      const response = await makeRequest(app, 'GET', '/unknown-route');

      expect(response.status).toBe(404);
    });

    test('should handle malformed JSON body', async () => {
      const http = require('http');
      const port = testPort;

      return new Promise((resolve) => {
        const options = {
          hostname: 'localhost',
          port: port,
          path: '/api/detect',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          }
        };

        const req = http.request(options, (res: any) => {
          expect(res.statusCode).toBe(400);
          resolve(undefined);
        });

        req.write('invalid json');
        req.end();
      });
    });
  });
});