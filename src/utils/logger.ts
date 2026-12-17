// logger.ts
import winston from 'winston';

/**
 * Recursive function to securely mask sensitive data (PII, tokens, secrets, etc.)
 * Uses 'unknown' instead of 'any' to comply with strict ESLint rules.
 */
const sanitizeData = (data: unknown): unknown => {
  if (!data || typeof data !== 'object') {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeData(item));
  }

  const sensitiveKeys = ['token', 'authorization', 'password', 'secret', 'access_token', 'cookie', 'xoxb', 'xapp', 'key'];
  const obj = data as Record<string, unknown>;
  const clone: Record<string, unknown> = {};

  for (const key of Object.keys(obj)) {
    const lowerKey = key.toLowerCase();
    const isSensitive = sensitiveKeys.some((s) => lowerKey.includes(s));

    if (isSensitive) {
      clone[key] = '***REDACTED***';
    } else {
      clone[key] = sanitizeData(obj[key]);
    }
  }
  return clone;
};

// Main Winston logger creation and configuration
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    
    // Global interceptor: analyzes and cleans all metadata before logging or writing
    winston.format((info) => {
      const internalKeys = ['level', 'message', 'timestamp', 'splat'];
      for (const key of Object.keys(info)) {
        if (!internalKeys.includes(key)) {
          info[key] = sanitizeData(info[key]);
        }
      }
      return info;
    })(),

    // Final log line formatting (combines timestamp, level, message, and clean metadata)
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const metaStr = Object.keys(meta).length ? JSON.stringify(meta) : '';
      return `${String(timestamp)} [${String(level)}] : ${String(message)} ${metaStr}`;
    })
  ),
  transports: [
    // 💡 
    ...(process.env.NODE_ENV !== 'test' ? [new winston.transports.Console()] : []),
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
  ],
});

export default logger;