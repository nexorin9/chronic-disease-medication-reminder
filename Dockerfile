# 门特慢病跨院重复用药提醒卡生成器
# 多阶段构建：构建阶段 + 运行阶段

# ==================== 构建阶段 ====================
FROM node:20-alpine AS builder

WORKDIR /app

# 复制 package 文件
COPY package*.json ./
COPY tsconfig.json ./

# 安装依赖
RUN npm ci --only=production=false

# 复制源代码
COPY src/ ./src/
COPY templates/ ./templates/
COPY config/ ./config/
COPY data/ ./data/

# 构建 TypeScript
RUN npm run build

# ==================== 运行阶段 ====================
FROM node:20-alpine AS runtime

WORKDIR /app

# 安装 dumb-init 用于正确处理信号
RUN apk add --no-cache dumb-init

# 创建非 root 用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S appuser -u 1001 -G nodejs

# 复制必要文件
COPY --from=builder --chown=appuser:nodejs /app/package*.json ./
COPY --from=builder --chown=appuser:nodejs /app/dist/ ./dist/
COPY --from=builder --chown=appuser:nodejs /app/node_modules/ ./node_modules/
COPY --from=builder --chown=appuser:nodejs /app/templates/ ./templates/
COPY --from=builder --chown=appuser:nodejs /app/config/ ./config/
COPY --from=builder --chown=appuser:nodejs /app/data/ ./data/

# 创建输出目录
RUN mkdir -p output logs && chown -R appuser:nodejs output logs

# 设置环境变量
ENV NODE_ENV=production
ENV API_PORT=3000
ENV API_HOST=0.0.0.0

# 切换到非 root 用户
USER appuser

# 暴露端口
EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# 使用 dumb-init 启动
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/api/server.js"]
