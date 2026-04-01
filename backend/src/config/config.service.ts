import { Injectable } from '@nestjs/common';

/**
 * Environment configuration service
 * Centralizes all environment variable access with validation
 * Prevents undefined variable access at runtime
 */
@Injectable()
export class ConfigService {
  private static readonly DEFAULT_ALLOWED_FILE_TYPES = 'pdf,docx,doc,txt,png,jpg,jpeg,mp4,mp3,wav';

  private isLocalUrl(value: string): boolean {
    const input = String(value || '').trim().toLowerCase();
    if (!input) return true;
    return input.includes('localhost') || input.includes('127.0.0.1');
  }

  // ─── Core Server Config ────────────────────────────────────
  get port(): number {
    return this.getNumber('NEST_PORT', 3000);
  }

  get host(): string {
    return this.get('NEST_HOST', '0.0.0.0') as string;
  }

  get nodeEnv(): 'development' | 'production' | 'test' {
    const env = (this.get('NODE_ENV', 'development') as string).toLowerCase();
    return ['production', 'test'].includes(env) ? (env as any) : 'development';
  }

  get isDevelopment(): boolean {
    return this.nodeEnv === 'development';
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get appVersion(): string {
    return this.get('APP_VERSION', process.env.npm_package_version || '1.0.0') as string;
  }

  // ─── Database Config ───────────────────────────────────────
  get databaseUrl(): string {
    return this.getRequired('DATABASE_URL');
  }

  get pgHost(): string {
    return this.get('PG_HOST', 'localhost') as string;
  }

  get pgPort(): number {
    return this.getNumber('PG_PORT', 5432);
  }

  get pgUser(): string {
    return this.get('PG_USER', 'postgres') as string;
  }

  get pgPassword(): string {
    return this.get('PG_PASSWORD', '') as string;
  }

  get pgDatabase(): string {
    return this.get('PG_DATABASE', 'wilp_nexus') as string;
  }

  // ─── Auth Config ───────────────────────────────────────────
  get jwtSecret(): string {
    const secret = this.getRequired('JWT_SECRET');
    if (this.isProduction && secret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production');
    }
    return secret;
  }

  get jwtExpiresIn(): string {
    return this.get('JWT_EXPIRES_IN', '7d') as string;
  }

  get adminEmails(): string[] {
    return this.getStringArray('ADMIN_EMAILS');
  }

  // ─── SAML Config (Optional) ────────────────────────────────
  get samlEntryPoint(): string | undefined {
    return this.get('SAML_ENTRY_POINT');
  }

  get samlIssuer(): string | undefined {
    return this.get('SAML_ISSUER');
  }

  get samlCertPath(): string | undefined {
    return this.get('SAML_CERT_PATH');
  }

  // ─── AI Providers Config ───────────────────────────────────

  // Gemini (Primary)
  get geminiApiKey(): string {
    return this.getRequired('GEMINI_API_KEY');
  }

  get geminiModel(): string {
    return this.get('GEMINI_MODEL', 'gemini-2.5-pro') as string;
  }

  // Anthropic/Claude (Optional)
  get anthropicApiKey(): string | undefined {
    return this.get('ANTHROPIC_API_KEY');
  }

  get anthropicModel(): string {
    return this.get('ANTHROPIC_MODEL', 'claude-3-5-sonnet-20241022') as string;
  }

  // n8n Webhooks
  get n8nKbIngestionWebhook(): string | undefined {
    return this.get('N8N_KB_INGESTION_WEBHOOK');
  }

  get n8nAssessmentWebhook(): string | undefined {
    return this.get('N8N_ASSESSMENT_WEBHOOK');
  }

  get n8nTutorKbWebhook(): string | undefined {
    return this.get('N8N_TUTOR_KB_WEBHOOK');
  }

  get n8nTutorWebhook(): string | undefined {
    return this.get('N8N_TUTOR_WEBHOOK');
  }

  // ─── Frontend URLs ────────────────────────────────────────
  get frontendUrl(): string {
    return this.get('FRONTEND_URL', 'http://localhost:5173') as string;
  }

  get backendPublicUrl(): string {
    return this.get('BACKEND_PUBLIC_URL', `http://localhost:${this.port}`) as string;
  }

  // ─── CORS Config ──────────────────────────────────────────
  get corsAllowedOrigins(): string[] {
    const defaults = [this.frontendUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'];
    const configured = this.getStringArray('CORS_ALLOWED_ORIGINS');
    return configured.length > 0 ? Array.from(new Set(configured)) : Array.from(new Set(defaults));
  }

  get corsAllowedMethods(): string[] {
    const defaults = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
    const configured = this.getStringArray('CORS_ALLOWED_METHODS');
    return configured.length > 0 ? configured : defaults;
  }

  get corsAllowedHeaders(): string[] {
    const defaults = ['Content-Type', 'Authorization', 'Accept'];
    const configured = this.getStringArray('CORS_ALLOWED_HEADERS');
    return configured.length > 0 ? configured : defaults;
  }

  get corsCredentials(): boolean {
    return this.getBoolean('CORS_CREDENTIALS', true);
  }

  // ─── File Upload Config ───────────────────────────────────
  get requestSizeLimitMb(): number {
    return this.getNumber('REQUEST_SIZE_LIMIT_MB', 10);
  }

  get requestBodyLimit(): string {
    return `${this.requestSizeLimitMb}mb`;
  }

  get maxFileSizeMb(): number {
    return this.getNumber('MAX_FILE_SIZE_MB', 50);
  }

  get maxFileSizeBytes(): number {
    return this.maxFileSizeMb * 1024 * 1024;
  }

  get maxUploadFiles(): number {
    return this.getNumber('UPLOAD_MAX_FILES', 10);
  }

  get uploadDir(): string {
    return this.get('UPLOAD_DIR', 'uploads') as string;
  }

  get allowedFileTypes(): string[] {
    const configured = this.getStringArray('ALLOWED_FILE_TYPES');
    if (configured.length > 0) {
      return configured;
    }
    return ConfigService.DEFAULT_ALLOWED_FILE_TYPES.split(',').map((type) => type.trim());
  }

  // ─── Rate Limiting Config ──────────────────────────────────
  get rateLimitWindowMs(): number {
    return this.getNumber('RATE_LIMIT_WINDOW_MS', 60000);
  }

  get rateLimitMaxRequests(): number {
    return this.getNumber('RATE_LIMIT_MAX_REQUESTS', 100);
  }

  get aiRateLimitRequestsPerMinute(): number {
    return this.getNumber('AI_RATE_LIMIT_REQUESTS_PER_MINUTE', 10);
  }

  // ─── Cache Config ──────────────────────────────────────────
  get subjectCacheTtlMinutes(): number {
    return this.getNumber('SUBJECT_CACHE_TTL_MINUTES', 60);
  }

  get subjectCacheTtlMs(): number {
    return this.subjectCacheTtlMinutes * 60 * 1000;
  }

  get kbCacheTtlMinutes(): number {
    return this.getNumber('KB_CACHE_TTL_MINUTES', 30);
  }

  get kbCacheTtlMs(): number {
    return this.kbCacheTtlMinutes * 60 * 1000;
  }

  get aiResponseCacheTtlMinutes(): number {
    return this.getNumber('AI_RESPONSE_CACHE_TTL_MINUTES', 10);
  }

  get aiResponseCacheTtlMs(): number {
    return this.aiResponseCacheTtlMinutes * 60 * 1000;
  }

  // ─── Logging & Monitoring Config ───────────────────────────
  get logLevel(): string {
    return this.get('LOG_LEVEL', this.isProduction ? 'log' : 'debug') as string;
  }

  get sentryDsn(): string | undefined {
    return this.get('SENTRY_DSN');
  }

  get enableRequestLogging(): boolean {
    return this.getBoolean('ENABLE_REQUEST_LOGGING', true);
  }

  // ─── Optional: MongoDB (Legacy) ────────────────────────────
  get mongoUri(): string | undefined {
    return this.get('MONGO_URI');
  }

  // ─── Helper Methods ────────────────────────────────────────
  /**
   * Get a required environment variable or throw
   */
  private getRequired(name: string): string {
    const value = process.env[name];
    if (!value || String(value).trim().length === 0) {
      throw new Error(
        `Missing required environment variable: ${name}. Check .env and .env.example.`,
      );
    }
    return value;
  }

  /**
   * Get optional environment variable
   */
  get(name: string, defaultValue?: string): string | undefined {
    const value = process.env[name];
    if (value === undefined || value === null || String(value).trim().length === 0) {
      return defaultValue;
    }
    return value;
  }

  private getNumber(name: string, defaultValue: number): number {
    const raw = this.get(name);
    if (!raw) {
      return defaultValue;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Environment variable ${name} must be a valid number`);
    }

    return parsed;
  }

  private getBoolean(name: string, defaultValue: boolean): boolean {
    const raw = this.get(name);
    if (!raw) {
      return defaultValue;
    }

    const normalized = String(raw).toLowerCase().trim();
    if (['true', '1', 'yes', 'y'].includes(normalized)) {
      return true;
    }
    if (['false', '0', 'no', 'n'].includes(normalized)) {
      return false;
    }

    return defaultValue;
  }

  private getStringArray(name: string): string[] {
    const raw = this.get(name, '');
    return String(raw || '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }

  /**
   * Validate configuration on startup
   */
  validateStartup(): void {
    const errors: string[] = [];

    const required = ['DATABASE_URL', 'JWT_SECRET', 'FRONTEND_URL'];

    for (const key of required) {
      if (!process.env[key]) {
        errors.push(`Missing required env var: ${key}`);
      }
    }

    if (!process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      errors.push('At least one AI provider key is required (GEMINI_API_KEY or ANTHROPIC_API_KEY)');
    }

    // Check JWT secret length in production
    if (this.isProduction && (process.env.JWT_SECRET?.length ?? 0) < 32) {
      errors.push('JWT_SECRET must be at least 32 characters in production');
    }

    if (this.isProduction && this.isLocalUrl(this.frontendUrl)) {
      errors.push('FRONTEND_URL must be a public URL in production');
    }

    if (this.isProduction && this.isLocalUrl(this.backendPublicUrl)) {
      errors.push('BACKEND_PUBLIC_URL must be a public URL in production');
    }

    if (this.maxFileSizeMb <= 0) {
      errors.push('MAX_FILE_SIZE_MB must be greater than 0');
    }

    if (this.requestSizeLimitMb <= 0) {
      errors.push('REQUEST_SIZE_LIMIT_MB must be greater than 0');
    }

    if (this.maxUploadFiles <= 0) {
      errors.push('UPLOAD_MAX_FILES must be greater than 0');
    }

    if (errors.length > 0) {
      throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
    }
  }
}

/**
 * Export factory for use in NestJS modules
 */
export const configServiceProvider = {
  provide: 'CONFIG_SERVICE',
  useClass: ConfigService,
};
