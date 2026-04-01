type NodeEnv = 'development' | 'production' | 'test';

function parseNodeEnv(value: string | undefined): NodeEnv {
  const normalized = String(value || 'development').toLowerCase().trim();
  if (normalized === 'production' || normalized === 'test') {
    return normalized;
  }
  return 'development';
}

function requireNonEmpty(name: string, value: string | undefined, errors: string[]): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    errors.push(`Missing required env var: ${name}`);
  }
  return trimmed;
}

function parsePositiveInt(
  name: string,
  value: string | undefined,
  defaultValue: number,
  errors: string[],
): number {
  const raw = String(value || '').trim();
  if (!raw) {
    return defaultValue;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    errors.push(`${name} must be a positive number`);
    return defaultValue;
  }

  return Math.floor(parsed);
}

function parseNonNegativeInt(
  name: string,
  value: string | undefined,
  defaultValue: number,
  errors: string[],
): number {
  const raw = String(value || '').trim();
  if (!raw) {
    return defaultValue;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    errors.push(`${name} must be a non-negative number`);
    return defaultValue;
  }

  return Math.floor(parsed);
}

function parseList(value: string | undefined): string[] {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function isLocalUrl(value: string): boolean {
  const input = String(value || '').toLowerCase().trim();
  if (!input) return true;
  return input.includes('localhost') || input.includes('127.0.0.1');
}

export function validateEnv(rawEnv: NodeJS.ProcessEnv): Record<string, string> {
  const errors: string[] = [];

  const nodeEnv = parseNodeEnv(rawEnv.NODE_ENV);
  const nestPort = parsePositiveInt('NEST_PORT', rawEnv.NEST_PORT, 3000, errors);
  const requestSizeLimitMb = parsePositiveInt(
    'REQUEST_SIZE_LIMIT_MB',
    rawEnv.REQUEST_SIZE_LIMIT_MB,
    10,
    errors,
  );
  const maxFileSizeMb = parsePositiveInt('MAX_FILE_SIZE_MB', rawEnv.MAX_FILE_SIZE_MB, 50, errors);
  const uploadMaxFiles = parsePositiveInt('UPLOAD_MAX_FILES', rawEnv.UPLOAD_MAX_FILES, 10, errors);
  const n8nHttpTimeoutMs = parsePositiveInt('N8N_HTTP_TIMEOUT_MS', rawEnv.N8N_HTTP_TIMEOUT_MS, 9000, errors);
  const n8nHttpRetries = parseNonNegativeInt('N8N_HTTP_RETRIES', rawEnv.N8N_HTTP_RETRIES, 1, errors);
  const n8nIngestionTimeoutMs = parsePositiveInt('N8N_INGESTION_TIMEOUT_MS', rawEnv.N8N_INGESTION_TIMEOUT_MS, 10000, errors);
  const n8nIngestionRetries = parseNonNegativeInt('N8N_INGESTION_RETRIES', rawEnv.N8N_INGESTION_RETRIES, 2, errors);
  const n8nRetryBackoffMs = parsePositiveInt('N8N_RETRY_BACKOFF_MS', rawEnv.N8N_RETRY_BACKOFF_MS, 300, errors);

  const databaseUrl = requireNonEmpty('DATABASE_URL', rawEnv.DATABASE_URL, errors);
  const jwtSecret = requireNonEmpty('JWT_SECRET', rawEnv.JWT_SECRET, errors);

  if (nodeEnv === 'production' && jwtSecret.length > 0 && jwtSecret.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters in production');
  }

  const frontendUrl = String(rawEnv.FRONTEND_URL || 'http://localhost:5173').trim();
  const backendPublicUrl = String(rawEnv.BACKEND_PUBLIC_URL || `http://localhost:${nestPort}`).trim();
  const corsOrigins = parseList(rawEnv.CORS_ALLOWED_ORIGINS);
  const normalizedCorsOrigins = corsOrigins.length > 0 ? corsOrigins : [frontendUrl];

  if (nodeEnv === 'production' && isLocalUrl(frontendUrl)) {
    errors.push('FRONTEND_URL must be a public URL in production');
  }

  if (nodeEnv === 'production' && isLocalUrl(backendPublicUrl)) {
    errors.push('BACKEND_PUBLIC_URL must be a public URL in production');
  }

  const geminiApiKey = String(rawEnv.GEMINI_API_KEY || '').trim();
  const anthropicApiKey = String(rawEnv.ANTHROPIC_API_KEY || '').trim();
  if (!geminiApiKey && !anthropicApiKey) {
    errors.push('At least one AI provider key is required (GEMINI_API_KEY or ANTHROPIC_API_KEY)');
  }

  if (errors.length > 0) {
    throw new Error(`Environment validation failed:\n${errors.map((error) => `- ${error}`).join('\n')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    NEST_HOST: String(rawEnv.NEST_HOST || '0.0.0.0').trim(),
    NEST_PORT: String(nestPort),
    APP_VERSION: String(rawEnv.APP_VERSION || process.env.npm_package_version || '1.0.0').trim(),

    DATABASE_URL: databaseUrl,
    PG_HOST: String(rawEnv.PG_HOST || '').trim(),
    PG_PORT: String(rawEnv.PG_PORT || '').trim(),
    PG_USER: String(rawEnv.PG_USER || '').trim(),
    PG_PASSWORD: String(rawEnv.PG_PASSWORD || '').trim(),
    PG_DATABASE: String(rawEnv.PG_DATABASE || '').trim(),
    PG_SSL: String(rawEnv.PG_SSL || 'false').trim(),

    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: String(rawEnv.JWT_EXPIRES_IN || '7d').trim(),

    GEMINI_API_KEY: geminiApiKey,
    GEMINI_MODEL: String(rawEnv.GEMINI_MODEL || 'gemini-2.5-pro').trim(),
    ANTHROPIC_API_KEY: anthropicApiKey,
    ANTHROPIC_MODEL: String(rawEnv.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022').trim(),

    N8N_KB_INGESTION_WEBHOOK: String(rawEnv.N8N_KB_INGESTION_WEBHOOK || '').trim(),
    N8N_KNOWLEDGE_BASE_INGESTION_WEBHOOK: String(rawEnv.N8N_KNOWLEDGE_BASE_INGESTION_WEBHOOK || '').trim(),
    N8N_ASSESSMENT_WEBHOOK: String(rawEnv.N8N_ASSESSMENT_WEBHOOK || '').trim(),
    N8N_TUTOR_KB_WEBHOOK: String(rawEnv.N8N_TUTOR_KB_WEBHOOK || '').trim(),
    N8N_TUTOR_WEBHOOK: String(rawEnv.N8N_TUTOR_WEBHOOK || '').trim(),
    N8N_TUTOR_GENERAL_WEBHOOK: String(rawEnv.N8N_TUTOR_GENERAL_WEBHOOK || '').trim(),
    N8N_DOUBT_HELPER_WEBHOOK: String(rawEnv.N8N_DOUBT_HELPER_WEBHOOK || '').trim(),
    N8N_DOUBT_SUMMARY_WEBHOOK: String(rawEnv.N8N_DOUBT_SUMMARY_WEBHOOK || '').trim(),
    N8N_FACULTY_QUIZ_WEBHOOK: String(rawEnv.N8N_FACULTY_QUIZ_WEBHOOK || '').trim(),
    N8N_KB_CALLBACK_URL: String(rawEnv.N8N_KB_CALLBACK_URL || '').trim(),
    N8N_KB_FILE_BASE_URL: String(rawEnv.N8N_KB_FILE_BASE_URL || '').trim(),
    N8N_HTTP_TIMEOUT_MS: String(n8nHttpTimeoutMs),
    N8N_HTTP_RETRIES: String(n8nHttpRetries),
    N8N_INGESTION_TIMEOUT_MS: String(n8nIngestionTimeoutMs),
    N8N_INGESTION_RETRIES: String(n8nIngestionRetries),
    N8N_RETRY_BACKOFF_MS: String(n8nRetryBackoffMs),

    FRONTEND_URL: frontendUrl,
    BACKEND_PUBLIC_URL: backendPublicUrl,

    CORS_ALLOWED_ORIGINS: normalizedCorsOrigins.join(','),
    CORS_ALLOWED_METHODS: String(rawEnv.CORS_ALLOWED_METHODS || 'GET,POST,PUT,PATCH,DELETE,OPTIONS').trim(),
    CORS_ALLOWED_HEADERS: String(rawEnv.CORS_ALLOWED_HEADERS || 'Content-Type,Authorization,Accept').trim(),
    CORS_CREDENTIALS: String(rawEnv.CORS_CREDENTIALS || 'true').trim(),

    REQUEST_SIZE_LIMIT_MB: String(requestSizeLimitMb),
    MAX_FILE_SIZE_MB: String(maxFileSizeMb),
    UPLOAD_MAX_FILES: String(uploadMaxFiles),
    UPLOAD_DIR: String(rawEnv.UPLOAD_DIR || 'uploads').trim(),
    ALLOWED_FILE_TYPES: String(
      rawEnv.ALLOWED_FILE_TYPES || 'pdf,docx,doc,txt,png,jpg,jpeg,mp4,mp3,wav',
    ).trim(),

    LOG_LEVEL: String(rawEnv.LOG_LEVEL || (nodeEnv === 'production' ? 'log' : 'debug')).trim(),
    ENABLE_REQUEST_LOGGING: String(rawEnv.ENABLE_REQUEST_LOGGING || 'true').trim(),
  };
}
