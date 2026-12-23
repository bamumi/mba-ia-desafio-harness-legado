FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma/ ./prisma/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx --no-install prisma generate
