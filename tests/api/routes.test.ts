/**
 * API路由测试
 */

import request from 'supertest';
import { createServer } from '../../src/api/server';
import detectRouter from '../../src/api/routes/detect';
import { Application } from 'express';

/**
 * 创建测试应用
 */
function createTestApp(): Application {
  const { app } = createServer({
    port: 0,
    cors: {
      enabled: true,
      origins: ['*']
    }
  });

  // 注册检测路由
  app.use('/api/detect', detectRouter);

  return app;
}

/**
 * 创建测试处方数据
 */
function createTestPrescriptions() {
  return [
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '氨氯地平片',
      atcCode: 'C08CA01',
      hospitalName: '市人民医院',
      prescriptionDate: '2024-01-15',
      quantity: 30
    },
    {
      patientId: 'P001',
      patientName: '张三',
      drugName: '硝苯地平片',
      atcCode: 'C08CA05',
      hospitalName: '县人民医院',
      prescriptionDate: '2024-01-18',
      quantity: 30
    }
  ];
}

describe('API路由 - 检测接口', () => {
  let app: Application;

  beforeAll(() => {
    app = createTestApp();
  });

  describe('POST /api/detect', () => {
    it('应该成功检测重复用药', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions })
        .expect('Content-Type', /json/)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('应该返回处理时间响应头', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions });

      expect(response.headers['x-processing-time-ms']).toBeDefined();
      expect(response.headers['x-total-prescriptions']).toBeDefined();
      expect(response.headers['x-results-count']).toBeDefined();
    });

    it('应该支持自定义时间窗口', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({
          prescriptions,
          config: {
            timeWindowDays: 60
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('应该支持自定义ATC匹配级别', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({
          prescriptions,
          config: {
            atcMatchLevel: 3
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('应该在缺少prescriptions字段时返回400', async () => {
      const response = await request(app)
        .post('/api/detect')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errorCode).toBe('VALIDATION_ERROR');
    });

    it('应该在prescriptions为空数组时返回400', async () => {
      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions: [] })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('不能为空');
    });

    it('应该在缺少必填字段时返回400', async () => {
      const response = await request(app)
        .post('/api/detect')
        .send({
          prescriptions: [
            {
              patientId: 'P001'
              // 缺少其他必填字段
            }
          ]
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errorCode).toBe('VALIDATION_ERROR');
    });

    it('应该在日期格式错误时返回400', async () => {
      const response = await request(app)
        .post('/api/detect')
        .send({
          prescriptions: [
            {
              patientId: 'P001',
              patientName: '张三',
              drugName: '氨氯地平片',
              hospitalName: '市人民医院',
              prescriptionDate: '2024/01/15' // 错误格式
            }
          ]
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('YYYY-MM-DD');
    });

    it('应该在数量为负数时返回400', async () => {
      const response = await request(app)
        .post('/api/detect')
        .send({
          prescriptions: [
            {
              patientId: 'P001',
              patientName: '张三',
              drugName: '氨氯地平片',
              hospitalName: '市人民医院',
              prescriptionDate: '2024-01-15',
              quantity: -10
            }
          ]
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('正数');
    });

    it('应该处理多患者数据', async () => {
      const prescriptions = [
        ...createTestPrescriptions(),
        {
          patientId: 'P002',
          patientName: '李四',
          drugName: '二甲双胍片',
          atcCode: 'A10BA02',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          quantity: 30
        }
      ];

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('应该处理无重复用药情况', async () => {
      const prescriptions = [
        {
          patientId: 'P001',
          patientName: '张三',
          drugName: '氨氯地平片',
          atcCode: 'C08CA01',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          quantity: 30
        }
      ];

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions })
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/detect/batch', () => {
    it('应该成功批量检测', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect/batch')
        .send({ prescriptions })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.statistics).toBeDefined();
    });

    it('应该返回统计信息', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect/batch')
        .send({ prescriptions });

      expect(response.body.statistics.totalPatients).toBeDefined();
      expect(response.body.statistics.totalHospitals).toBeDefined();
      expect(response.body.statistics.totalPrescriptions).toBeDefined();
      expect(response.body.statistics.riskDistribution).toBeDefined();
    });

    it('应该正确计算患者数量', async () => {
      const prescriptions = [
        ...createTestPrescriptions(),
        {
          patientId: 'P002',
          patientName: '李四',
          drugName: '二甲双胍片',
          atcCode: 'A10BA02',
          hospitalName: '市人民医院',
          prescriptionDate: '2024-01-15',
          quantity: 30
        }
      ];

      const response = await request(app)
        .post('/api/detect/batch')
        .send({ prescriptions });

      expect(response.body.statistics.totalPatients).toBe(2);
    });

    it('应该正确计算医院数量', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect/batch')
        .send({ prescriptions });

      expect(response.body.statistics.totalHospitals).toBe(2);
    });

    it('应该在缺少prescriptions字段时返回400', async () => {
      const response = await request(app)
        .post('/api/detect/batch')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/detect/stats', () => {
    it('应该返回检测能力说明', async () => {
      const response = await request(app)
        .get('/api/detect/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.capabilities).toBeDefined();
      expect(response.body.data.defaultConfig).toBeDefined();
    });

    it('应该返回支持的格式', async () => {
      const response = await request(app)
        .get('/api/detect/stats');

      expect(response.body.data.capabilities.supportedFormats).toContain('json');
      expect(response.body.data.capabilities.supportedFormats).toContain('csv');
    });

    it('应该返回默认时间窗口', async () => {
      const response = await request(app)
        .get('/api/detect/stats');

      expect(response.body.data.capabilities.defaultTimeWindow).toBe(30);
    });

    it('应该返回支持的ATC级别', async () => {
      const response = await request(app)
        .get('/api/detect/stats');

      expect(response.body.data.capabilities.supportedAtcLevels).toEqual([1, 2, 3, 4, 5]);
    });

    it('应该返回默认配置', async () => {
      const response = await request(app)
        .get('/api/detect/stats');

      expect(response.body.data.defaultConfig.timeWindowDays).toBe(30);
      expect(response.body.data.defaultConfig.atcMatchLevel).toBe(4);
    });
  });

  describe('错误处理', () => {
    it('应该处理无效JSON', async () => {
      const response = await request(app)
        .post('/api/detect')
        .set('Content-Type', 'application/json')
        .send('invalid json');

      // 无效JSON可能返回400或500，取决于Express配置
      expect([400, 500]).toContain(response.status);
    });

    it('应该处理未知路由', async () => {
      const response = await request(app)
        .get('/api/unknown');

      // 未知路由可能返回404或带有错误响应
      expect([404, 500]).toContain(response.status);
    });
  });

  describe('响应格式', () => {
    it('应该返回正确的响应结构', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions });

      expect(response.body).toHaveProperty('success');
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('timestamp');
    });

    it('应该返回ISO格式的时间戳', async () => {
      const prescriptions = createTestPrescriptions();

      const response = await request(app)
        .post('/api/detect')
        .send({ prescriptions });

      const timestamp = response.body.timestamp;
      expect(new Date(timestamp).toISOString()).toBe(timestamp);
    });
  });

  describe('CORS', () => {
    it('应该返回CORS头', async () => {
      const response = await request(app)
        .get('/api/detect/stats');

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });

    it('应该处理OPTIONS请求', async () => {
      const response = await request(app)
        .options('/api/detect')
        .expect(204);
    });
  });
});