/**
 * API 模块入口
 */
export {
  createServer,
  startServer,
  stopServer,
  registerRouter,
  Router,
  ServerConfig
} from './server';

// 导出路由
export { default as detectRouter } from './routes/detect';
export { default as reminderRouter } from './routes/reminder';
export { default as drugsRouter } from './routes/drugs';

// 导出认证中间件
export {
  AuthConfig,
  AuthResult,
  AuthStats,
  generateApiKey,
  hashApiKey,
  getClientIp,
  isIpWhitelisted,
  validateApiKey,
  createAuthMiddleware,
  createOptionalAuthMiddleware,
  getAuthStats,
  resetAuthStats,
  isAuthenticated,
  getAuthInfo,
  requireAuth,
  DEFAULT_AUTH_CONFIG
} from './middleware/auth';
