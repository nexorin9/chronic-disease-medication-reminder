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
} from './auth';