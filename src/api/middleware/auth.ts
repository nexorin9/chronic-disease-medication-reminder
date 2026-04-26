import { Request, Response, NextFunction } from 'express';
import { createHash, randomBytes } from 'crypto';

/**
 * 认证配置接口
 */
export interface AuthConfig {
  /** 是否启用认证 */
  enabled: boolean;
  /** API Key 列表 */
  apiKeys?: string[];
  /** IP 白名单 */
  ipWhitelist?: string[];
  /** 是否跳过健康检查接口 */
  skipHealthCheck?: boolean;
  /** 是否跳过 OPTIONS 请求 */
  skipOptions?: boolean;
  /** API Key 请求头名称 */
  apiKeyHeader?: string;
  /** 认证失败时的自定义消息 */
  unauthorizedMessage?: string;
  /** 是否记录认证日志 */
  logAuth?: boolean;
}

/**
 * 认证结果接口
 */
export interface AuthResult {
  success: boolean;
  reason?: string;
  clientIp?: string;
  apiKey?: string;
}

/**
 * 认证统计接口
 */
export interface AuthStats {
  totalRequests: number;
  authenticatedRequests: number;
  failedRequests: number;
  apiKeyUsage: Map<string, number>;
  ipUsage: Map<string, number>;
  lastReset: Date;
}

/**
 * 默认认证配置
 */
const DEFAULT_AUTH_CONFIG: Required<Omit<AuthConfig, 'apiKeys' | 'ipWhitelist'>> & {
  apiKeys: string[];
  ipWhitelist: string[];
} = {
  enabled: false,
  apiKeys: [],
  ipWhitelist: [],
  skipHealthCheck: true,
  skipOptions: true,
  apiKeyHeader: 'X-API-Key',
  unauthorizedMessage: '未授权访问',
  logAuth: true
};

/**
 * 认证统计实例
 */
let authStats: AuthStats = {
  totalRequests: 0,
  authenticatedRequests: 0,
  failedRequests: 0,
  apiKeyUsage: new Map(),
  ipUsage: new Map(),
  lastReset: new Date()
};

/**
 * 生成 API Key
 * @param prefix API Key 前缀
 * @returns 生成的 API Key
 */
export function generateApiKey(prefix: string = 'sk'): string {
  const randomString = randomBytes(32).toString('hex');
  return `${prefix}_${randomString}`;
}

/**
 * 对 API Key 进行哈希处理
 * @param apiKey 原始 API Key
 * @returns 哈希后的 API Key
 */
export function hashApiKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex');
}

/**
 * 获取客户端真实 IP
 * @param req Express 请求对象
 * @returns 客户端 IP 地址
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded)) {
    return forwarded[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

/**
 * 检查 IP 是否在白名单中
 * @param clientIp 客户端 IP
 * @param whitelist IP 白名单
 * @returns 是否在白名单中
 */
export function isIpWhitelisted(clientIp: string, whitelist: string[]): boolean {
  if (whitelist.length === 0) {
    return false;
  }

  // 处理 IPv6 映射的 IPv4 地址
  const normalizedIp = clientIp.replace(/^::ffff:/, '');

  return whitelist.some(allowed => {
    // 精确匹配
    if (allowed === normalizedIp || allowed === clientIp) {
      return true;
    }

    // CIDR 表示法（简化处理，仅支持 /24 和 /16）
    if (allowed.includes('/')) {
      const [network, prefix] = allowed.split('/');
      const prefixNum = parseInt(prefix, 10);

      if (prefixNum === 24) {
        const clientParts = normalizedIp.split('.').slice(0, 3).join('.');
        const networkParts = network.split('.').slice(0, 3).join('.');
        return clientParts === networkParts;
      }

      if (prefixNum === 16) {
        const clientParts = normalizedIp.split('.').slice(0, 2).join('.');
        const networkParts = network.split('.').slice(0, 2).join('.');
        return clientParts === networkParts;
      }
    }

    // 通配符匹配
    if (allowed.includes('*')) {
      const pattern = allowed.replace(/\./g, '\\.').replace(/\*/g, '.*');
      const regex = new RegExp(`^${pattern}$`);
      return regex.test(normalizedIp);
    }

    return false;
  });
}

/**
 * 验证 API Key
 * @param providedKey 提供的 API Key
 * @param validKeys 有效的 API Key 列表
 * @returns 是否有效
 */
export function validateApiKey(providedKey: string | undefined, validKeys: string[]): boolean {
  if (!providedKey || validKeys.length === 0) {
    return false;
  }

  return validKeys.includes(providedKey);
}

/**
 * 创建认证中间件
 * @param config 认证配置
 * @returns Express 中间件函数
 */
export function createAuthMiddleware(config: Partial<AuthConfig> = {}) {
  const finalConfig: Required<Omit<AuthConfig, 'apiKeys' | 'ipWhitelist'>> & {
    apiKeys: string[];
    ipWhitelist: string[];
  } = {
    ...DEFAULT_AUTH_CONFIG,
    ...config,
    apiKeys: config.apiKeys || [],
    ipWhitelist: config.ipWhitelist || []
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    // 如果认证未启用，直接通过
    if (!finalConfig.enabled) {
      next();
      return;
    }

    // 跳过健康检查接口
    if (finalConfig.skipHealthCheck && req.path === '/health') {
      next();
      return;
    }

    // 跳过 OPTIONS 请求
    if (finalConfig.skipOptions && req.method === 'OPTIONS') {
      next();
      return;
    }

    const clientIp = getClientIp(req);
    const apiKey = req.headers[finalConfig.apiKeyHeader.toLowerCase()] as string | undefined;

    // 更新统计
    authStats.totalRequests++;

    // 记录 IP 使用
    const ipCount = authStats.ipUsage.get(clientIp) || 0;
    authStats.ipUsage.set(clientIp, ipCount + 1);

    // 检查 IP 白名单
    if (finalConfig.ipWhitelist.length > 0 && isIpWhitelisted(clientIp, finalConfig.ipWhitelist)) {
      if (finalConfig.logAuth) {
        console.log(`[Auth] IP白名单访问: ${clientIp} ${req.method} ${req.path}`);
      }
      authStats.authenticatedRequests++;
      next();
      return;
    }

    // 检查 API Key
    if (validateApiKey(apiKey, finalConfig.apiKeys)) {
      if (finalConfig.logAuth) {
        console.log(`[Auth] API Key认证成功: ${clientIp} ${req.method} ${req.path}`);
      }
      authStats.authenticatedRequests++;

      // 记录 API Key 使用
      const keyCount = authStats.apiKeyUsage.get(apiKey!) || 0;
      authStats.apiKeyUsage.set(apiKey!, keyCount + 1);

      next();
      return;
    }

    // 认证失败
    authStats.failedRequests++;

    if (finalConfig.logAuth) {
      console.warn(`[Auth] 认证失败: ${clientIp} ${req.method} ${req.path} API Key: ${apiKey || '未提供'}`);
    }

    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED',
      message: finalConfig.unauthorizedMessage,
      timestamp: new Date().toISOString()
    });
  };
}

/**
 * 创建可选认证中间件（不强制认证，但记录认证信息）
 * @param config 认证配置
 * @returns Express 中间件函数
 */
export function createOptionalAuthMiddleware(config: Partial<AuthConfig> = {}) {
  const finalConfig = {
    ...DEFAULT_AUTH_CONFIG,
    ...config,
    apiKeys: config.apiKeys || [],
    ipWhitelist: config.ipWhitelist || []
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = getClientIp(req);
    const apiKey = req.headers[finalConfig.apiKeyHeader.toLowerCase()] as string | undefined;

    // 添加认证信息到请求对象
    (req as any).auth = {
      clientIp,
      apiKey,
      isAuthenticated: false
    };

    // 检查 IP 白名单
    if (finalConfig.ipWhitelist.length > 0 && isIpWhitelisted(clientIp, finalConfig.ipWhitelist)) {
      (req as any).auth.isAuthenticated = true;
      (req as any).auth.authMethod = 'ip_whitelist';
    }

    // 检查 API Key
    if (validateApiKey(apiKey, finalConfig.apiKeys)) {
      (req as any).auth.isAuthenticated = true;
      (req as any).auth.authMethod = 'api_key';
    }

    next();
  };
}

/**
 * 获取认证统计
 * @returns 认证统计数据
 */
export function getAuthStats(): AuthStats {
  return {
    ...authStats,
    apiKeyUsage: new Map(authStats.apiKeyUsage),
    ipUsage: new Map(authStats.ipUsage)
  };
}

/**
 * 重置认证统计
 */
export function resetAuthStats(): void {
  authStats = {
    totalRequests: 0,
    authenticatedRequests: 0,
    failedRequests: 0,
    apiKeyUsage: new Map(),
    ipUsage: new Map(),
    lastReset: new Date()
  };
}

/**
 * 验证请求是否已认证（用于路由内部检查）
 * @param req Express 请求对象
 * @returns 是否已认证
 */
export function isAuthenticated(req: Request): boolean {
  return (req as any).auth?.isAuthenticated === true;
}

/**
 * 获取请求的认证信息
 * @param req Express 请求对象
 * @returns 认证信息
 */
export function getAuthInfo(req: Request): AuthResult {
  return (req as any).auth || {
    success: false,
    reason: '未找到认证信息'
  };
}

/**
 * 创建需要认证的路由包装器
 * @param config 认证配置
 * @returns 路由包装函数
 */
export function requireAuth(config: Partial<AuthConfig> = {}) {
  const authMiddleware = createAuthMiddleware(config);

  return (handler: (req: Request, res: Response, next: NextFunction) => void | Promise<void>) => {
    return async (req: Request, res: Response, next: NextFunction) => {
      // 先执行认证中间件
      await new Promise<void>((resolve, reject) => {
        authMiddleware(req, res, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      // 如果认证失败，响应已经发送，直接返回
      if (res.headersSent) return;

      // 执行实际的处理函数
      return handler(req, res, next);
    };
  };
}

// 导出默认配置
export { DEFAULT_AUTH_CONFIG };
