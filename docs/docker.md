# Docker 部署指南

本文档介绍如何使用 Docker 部署门特慢病跨院重复用药提醒卡生成器。

## 快速开始

### 1. 使用 Docker Compose（推荐）

```bash
# 构建并启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

### 2. 使用 Docker 直接构建

```bash
# 构建镜像
docker build -t medication-reminder:latest .

# 运行容器
docker run -d \
  --name medication-reminder \
  -p 3000:3000 \
  -v $(pwd)/output:/app/output \
  -v $(pwd)/logs:/app/logs \
  medication-reminder:latest
```

## 配置说明

### 环境变量

通过 `.env` 文件或环境变量配置：

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| API_PORT | 3000 | API 服务端口 |
| API_HOST | 0.0.0.0 | API 监听地址 |
| TIME_WINDOW_DAYS | 30 | 检测时间窗口（天） |
| ATC_MATCH_LEVEL | 4 | ATC 匹配层级 |
| LOG_LEVEL | info | 日志级别 |
| LOG_FILE_ENABLED | true | 是否启用文件日志 |

### 配置文件

可以通过挂载配置文件自定义配置：

```yaml
# docker-compose.yml
volumes:
  - ./config/local.json:/app/config/local.json:ro
```

## 服务说明

### API 服务

主要服务，提供 RESTful API 接口：

```bash
# 启动 API 服务
docker-compose up -d medication-reminder-api

# 健康检查
curl http://localhost:3000/health

# API 文档
# 访问 http://localhost:3000/api
```

### CLI 服务

用于执行一次性任务：

```bash
# 检测重复用药
docker-compose run --rm medication-reminder-cli detect -i /app/data/sample-prescriptions.json -o /app/output

# 生成提醒卡
docker-compose run --rm medication-reminder-cli generate -p P001 -o /app/output

# 批量处理
docker-compose run --rm medication-reminder-cli batch -i /app/data -o /app/output

# 搜索药品
docker-compose run --rm medication-reminder-cli search -k 氨氯地平
```

## 数据持久化

### 挂载目录

| 容器路径 | 说明 |
|----------|------|
| /app/output | 输出文件（PDF、Excel 等） |
| /app/logs | 日志文件 |
| /app/data | 输入数据（只读） |
| /app/config | 配置文件（只读） |

### 示例

```yaml
volumes:
  # 输出目录
  - ./output:/app/output
  # 日志目录
  - ./logs:/app/logs
  # 自定义数据
  - /path/to/your/data:/app/data:ro
```

## 健康检查

容器内置健康检查，每 30 秒检查一次：

```bash
# 查看健康状态
docker inspect --format='{{.State.Health.Status}}' medication-reminder-api

# 查看健康检查日志
docker inspect --format='{{json .State.Health}}' medication-reminder-api | jq
```

## 日志管理

### 查看日志

```bash
# Docker Compose 日志
docker-compose logs -f medication-reminder-api

# 容器日志
docker logs -f medication-reminder-api
```

### 日志轮转

docker-compose.yml 已配置日志轮转：

```yaml
logging:
  driver: "json-file"
  options:
    max-size: "10m"
    max-file: "3"
```

## 生产环境部署

### 1. 安全建议

```bash
# 使用非 root 用户运行（Dockerfile 已配置）
# 限制容器资源
docker-compose up -d --memory="512m" --cpus="1"
```

### 2. 反向代理配置

推荐使用 Nginx 作为反向代理：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://medication-reminder-api:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 3. HTTPS 配置

使用 Let's Encrypt + Certbot：

```bash
# 安装 Certbot
apt-get install certbot python3-certbot-nginx

# 获取证书
certbot --nginx -d your-domain.com
```

### 4. 负载均衡

使用 Docker Swarm 或 Kubernetes 进行水平扩展。

## 故障排查

### 常见问题

1. **容器无法启动**
   ```bash
   # 查看详细日志
   docker-compose logs medication-reminder-api
   
   # 检查配置
   docker-compose config
   ```

2. **端口冲突**
   ```bash
   # 修改端口
   API_PORT=3001 docker-compose up -d
   ```

3. **权限问题**
   ```bash
   # 修复输出目录权限
   chmod -R 755 output logs
   ```

4. **内存不足**
   ```bash
   # 增加内存限制
   docker-compose up -d --memory="1g"
   ```

### 进入容器调试

```bash
# 进入运行中的容器
docker exec -it medication-reminder-api sh

# 检查服务状态
curl http://localhost:3000/health
```

## 多阶段构建说明

Dockerfile 使用多阶段构建：

1. **构建阶段（builder）**
   - 基于 node:20-alpine
   - 安装所有依赖
   - 编译 TypeScript

2. **运行阶段（runtime）**
   - 基于 node:20-alpine
   - 仅包含生产依赖
   - 非 root 用户运行
   - 包含 dumb-init 信号处理

## 镜像大小优化

- 使用 Alpine Linux 基础镜像
- 多阶段构建减少层数
- 仅复制必要文件
- 预估镜像大小：~150MB

## 更新部署

```bash
# 拉取最新代码
git pull

# 重新构建并启动
docker-compose up -d --build

# 清理旧镜像
docker image prune -f
```
