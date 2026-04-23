import pino from 'pino';
import { config } from '../config/index.js';

const isProduction = config.nodeEnv === 'production';

export const logger = pino(
  isProduction
    ? {
        level: 'info',
        transport: undefined,
      }
    : {
        level: 'debug',
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        },
      }
);
