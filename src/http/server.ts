import { createServer } from 'node:http';
import { createApp } from './app.js';
import { GraphClient, DiskMediaStaging, EnvAccountResolver, JsonlPublicationLog } from '../infrastructure/index.js';
import { logger } from '../infrastructure/logging/Logger.js';

const httpDependencies = { gateway: new GraphClient(), staging: new DiskMediaStaging(), resolver: new EnvAccountResolver(), log: new JsonlPublicationLog(), ...(process.env.INSTAGRAM_CONNECTOR_TOKEN === undefined ? {} : { authToken: process.env.INSTAGRAM_CONNECTOR_TOKEN }) };
const app = createApp(httpDependencies);
const port = Number(process.env.PORT ?? 4005);
createServer(app).listen(port, '127.0.0.1', () => { logger.info(`instagram-connector listening on 127.0.0.1:${port}`); });
