import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import router from './routes/index.js';

const app = express();

// Middleware
app.use(helmet());
app.use(
  cors({
    origin: config.frontendUrl,
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use('/', router);

// Error handling middleware (4 params required for Express to recognize as error handler)
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof Error) {
      logger.error({ error: err.message, stack: err.stack }, 'Unhandled error');
    } else {
      logger.error({ error: err }, 'Unhandled error (non-Error)');
    }
    res.status(500).json({ error: 'Internal server error' });
  }
);

// Start server
const port = config.port;
app.listen(port, () => {
  logger.info(`Server running on port ${port}`);
});
