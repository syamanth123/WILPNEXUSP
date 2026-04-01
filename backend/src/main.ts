// backend/src/main.ts
import * as dotenv from "dotenv";
dotenv.config(); // ✅ ensure .env is loaded BEFORE Nest uses process.env

import { NestFactory } from "@nestjs/core";
import { Logger, ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";
import * as express from "express";
import { join } from "path";
import * as fs from "fs";
import { ConfigService } from "./config/config.service";
import cookieParser from "cookie-parser";
import { validateEnv } from "./config/env.validation";
import { AllExceptionsFilter } from "./common/exceptions/api-exception.filter";
import { ApiResponseInterceptor } from "./common/interceptors/api-response.interceptor";
import { RequestLoggingInterceptor } from "./common/interceptors/request-logging.interceptor";

const logger = new Logger("Bootstrap");

function isAllowedLocalDevelopmentOrigin(origin: string): boolean {
  try {
    const url = new URL(String(origin || "").trim());
    const host = String(url.hostname || "").toLowerCase();
    const protocol = String(url.protocol || "").toLowerCase();

    if (protocol !== "http:" && protocol !== "https:") {
      return false;
    }

    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function ensureUploadsDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function applyEnvironmentValidation() {
  const normalizedEnv = validateEnv(process.env);
  Object.assign(process.env, normalizedEnv);
}

function wireProcessSafetyHooks() {
  process.on("unhandledRejection", (reason) => {
    logger.error(`Unhandled promise rejection: ${String(reason)}`);
  });

  process.on("uncaughtException", (error) => {
    logger.error(`Uncaught exception: ${error.message}`, error.stack);
    process.exit(1);
  });
}

async function bootstrap() {
  applyEnvironmentValidation();
  wireProcessSafetyHooks();

  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  config.validateStartup();

  app.enableShutdownHooks();

  // ✅ Fix TS error: use Express instance
  try {
    const expressApp = app.getHttpAdapter().getInstance();
    if (expressApp?.set) expressApp.set("trust proxy", 1);
  } catch {
    // ignore
  }

  app.use(express.json({ limit: config.requestBodyLimit }));
  app.use(express.urlencoded({ extended: true, limit: config.requestBodyLimit }));
  app.use(cookieParser());

  const corsOrigins = config.corsAllowedOrigins;
  app.enableCors({
    origin: (origin, callback) => {
      const localDevOriginAllowed = Boolean(origin)
        && config.isDevelopment
        && isAllowedLocalDevelopmentOrigin(origin);

      if (!origin || corsOrigins.includes(origin) || localDevOriginAllowed) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS`), false);
    },
    credentials: config.corsCredentials,
    methods: config.corsAllowedMethods,
    allowedHeaders: config.corsAllowedHeaders,
    optionsSuccessStatus: 204,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidUnknownValues: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(app.get(RequestLoggingInterceptor), app.get(ApiResponseInterceptor));

  // ✅ Your APIs are under /api
  app.setGlobalPrefix("api");

  // ✅ Serve uploads from the same folder multer writes into
  const uploadsDir = ensureUploadsDir(join(process.cwd(), config.uploadDir));
  ensureUploadsDir(join(uploadsDir, "avatars"));
  ensureUploadsDir(join(uploadsDir, "knowledge-base"));
  ensureUploadsDir(join(uploadsDir, "discussions"));

  // ✅ IMPORTANT:
  // Serve both paths to be backward compatible with stored DB values:
  // /uploads/xxx.png  AND /api/uploads/xxx.png
  app.use("/uploads", express.static(uploadsDir));
  app.use("/api/uploads", express.static(uploadsDir));

  const port = config.port;
  await app.listen(port, config.host);

  logger.log(`Backend running on http://${config.host}:${port}`);
  logger.log(`CORS origins: ${corsOrigins.join(", ")}`);
  if (config.isDevelopment) {
    logger.log("CORS dev mode: local localhost/127.0.0.1 origins are allowed");
  }
  logger.log(`Uploads served from: ${uploadsDir}`);
  logger.log(
    `Uploads URLs: ${config.backendPublicUrl}/uploads/<file> | ${config.backendPublicUrl}/api/uploads/<file>`
  );
}

bootstrap().catch((error: unknown) => {
  const err = error as { code?: string; message?: string };
  if (err?.code === "EADDRINUSE") {
    logger.error(
      `Port ${process.env.NEST_PORT || "3000"} is already in use. Stop the existing backend process or change NEST_PORT.`
    );
  }

  logger.error(err?.message || "Backend bootstrap failed", (error as Error)?.stack);
  process.exit(1);
});