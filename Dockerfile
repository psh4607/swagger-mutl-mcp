FROM node:20-alpine

WORKDIR /app

# 패키지 파일 복사 및 의존성 설치
COPY package*.json ./
RUN npm ci

# 소스 코드 복사
COPY . .

# 빌드
RUN npx tsc && chmod 755 build/index.js

# 캐시 디렉토리 생성
RUN mkdir -p /app/swagger-cache

# 환경 변수
ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV APIS_CONFIG_PATH=/app/apis.yaml

# apis.yaml은 볼륨 마운트로 제공됨 (사용하는 프로젝트에서 관리)
# docker run -v /path/to/apis.yaml:/app/apis.yaml:ro swagger-mcp-multi:latest

# MCP는 stdio 통신을 사용하므로 ENTRYPOINT로 설정
ENTRYPOINT ["node", "build/index.js"]
