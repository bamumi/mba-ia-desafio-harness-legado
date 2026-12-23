const value = process.env
export function runtimeConfig() {
  return {
    port: Number(value.PORT || 4000),
    corsOrigin: value.CORS_ORIGIN || 'http://localhost:5173',
    jwtSecret: value.JWT_SECRET || 'dev-secret',
    aiMode: value.AI_MODE || 'fake',
    openaiApiKey: value.OPENAI_API_KEY,
    uploadDir: value.UPLOAD_DIR || '/tmp/balcao/uploads',
    triageIntervalMs: Number(value.TRIAGE_INTERVAL_MS || 2000),
  }
}
