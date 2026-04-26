import express, { Express, Request, Response, NextFunction, Router } from 'express';
import { createServer as createHttpServer, Server as HttpServer } from 'http';
import detectRouter from './routes/detect';
import reminderRouter from './routes/reminder';
import drugsRouter from './routes/drugs';
import { createAuthMiddleware, AuthConfig } from './middleware/auth';

/**
 * API Server 配置接口
 */
export interface ServerConfig {
  port?: number;
  host?: string;
  cors?: {
    enabled?: boolean;
    origins?: string[];
    methods?: string[];
    allowedHeaders?: string[];
  };
  bodyParser?: {
    json?: {
      limit?: string;
    };
    urlencoded?: {
      extended?: boolean;
      limit?: string;
    };
  };
  logging?: {
    enabled?: boolean;
    format?: 'combined' | 'common' | 'dev' | 'short' | 'tiny';
  };
  auth?: Partial<AuthConfig>;
}

/**
 * 默认服务器配置
 */
const DEFAULT_CONFIG: Required<Omit<ServerConfig, 'auth'>> & { auth: Partial<AuthConfig> } = {
  port: 3000,
  host: '0.0.0.0',
  cors: {
    enabled: true,
    origins: ['*'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key']
  },
  bodyParser: {
    json: {
      limit: '10mb'
    },
    urlencoded: {
      extended: true,
      limit: '10mb'
    }
  },
  logging: {
    enabled: true,
    format: 'dev'
  },
  auth: {
    enabled: false
  }
};

/**
 * 创建 Express 应用服务器
 */
export function createServer(config: Partial<ServerConfig> = {}): { app: Express; server: HttpServer } {
  const finalConfig = {
    ...DEFAULT_CONFIG,
    ...config,
    cors: { ...DEFAULT_CONFIG.cors, ...config.cors },
    bodyParser: { ...DEFAULT_CONFIG.bodyParser, ...config.bodyParser },
    logging: { ...DEFAULT_CONFIG.logging, ...config.logging },
    auth: { ...DEFAULT_CONFIG.auth, ...config.auth }
  };

  const app: Express = express();

  // CORS 中间件
  const corsOrigins = finalConfig.cors.origins!;
  const corsMethods = finalConfig.cors.methods!;
  const corsHeaders = finalConfig.cors.allowedHeaders!;

  if (finalConfig.cors.enabled) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const origin = req.headers.origin;
      if (origin && (corsOrigins.includes('*') || corsOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      } else if (corsOrigins.includes('*')) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      }

      res.setHeader('Access-Control-Allow-Methods', corsMethods.join(', '));
      res.setHeader('Access-Control-Allow-Headers', corsHeaders.join(', '));
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Max-Age', '86400');

      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }

      next();
    });
  }

  // JSON 解析中间件
  app.use(express.json({ limit: finalConfig.bodyParser.json!.limit }));

  // URL 编码解析中间件
  app.use(express.urlencoded({
    extended: finalConfig.bodyParser.urlencoded!.extended,
    limit: finalConfig.bodyParser.urlencoded!.limit
  }));

  // 日志中间件
  if (finalConfig.logging.enabled) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const start = Date.now();
      const timestamp = new Date().toISOString();

      res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`[${timestamp}] ${req.method} ${req.url} ${res.statusCode} ${duration}ms`);
      });

      next();
    });
  }

  // 认证中间件
  if (finalConfig.auth.enabled) {
    const authMiddleware = createAuthMiddleware(finalConfig.auth);
    app.use(authMiddleware);
    console.log('[Auth] API认证中间件已启用');
  }

  // 健康检查接口
  app.get('/health', (req: Request, res: Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      auth: {
        enabled: finalConfig.auth.enabled || false
      }
    });
  });

  // API 根路由
  app.get('/api', (req: Request, res: Response) => {
    res.json({
      name: '门特慢病跨院重复用药提醒卡生成器 API',
      version: '1.0.0',
      description: '当门特/慢病患者跨院开药时，自动检测重复用药风险，生成用药重叠提醒卡',
      auth: {
        enabled: finalConfig.auth.enabled || false,
        type: finalConfig.auth.enabled ? 'api_key_or_ip_whitelist' : 'none'
      },
      endpoints: {
        detect: 'POST /api/detect - 检测重复用药',
        detectBatch: 'POST /api/detect/batch - 批量检测（含统计信息）',
        detectStats: 'GET /api/detect/stats - 获取检测能力说明',
        reminder: 'POST /api/reminder/generate - 生成提醒卡',
        reminderPdf: 'GET /api/reminder/pdf/:id - 获取提醒卡PDF',
        drugs: 'GET /api/drugs - 获取药品列表',
        drugByAtc: 'GET /api/drugs/:atcCode - 按ATC编码查询药品',
        drugSearch: 'GET /api/drugs/search - 按名称搜索药品'
      }
    });
  });

  // 注册检测路由
  app.use('/api/detect', detectRouter);

  // 注册提醒卡路由
  app.use('/api/reminder', reminderRouter);

  // 注册药品查询路由
  app.use('/api/drugs', drugsRouter);

  // 创建 HTTP 服务器
  const server = createHttpServer(app);

  return { app, server };
}

/**
 * 启动服务器
 */
export function startServer(
  app: Express,
  server: HttpServer,
  config: Partial<ServerConfig> = {}
): Promise<void> {
  const port = config.port || DEFAULT_CONFIG.port;
  const host = config.host || DEFAULT_CONFIG.host;

  return new Promise((resolve, reject) => {
    server.listen(port, host, () => {
      console.log(`服务器已启动: http://${host}:${port}`);
      console.log(`健康检查: http://${host}:${port}/health`);
      console.log(`API 文档: http://${host}:${port}/api`);
      resolve();
    });

    server.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        reject(new Error(`端口 ${port} 已被占用`));
      } else {
        reject(error);
      }
    });
  });
}

/**
 * 停止服务器
 */
export function stopServer(server: HttpServer): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
      } else {
        console.log('服务器已停止');
        resolve();
      }
    });
  });
}

/**
 * 注册路由
 */
export function registerRouter(app: Express, path: string, router: Router): void {
  app.use(path, router);
}

// 导出 Router 用于创建路由
export { Router } from 'express';
