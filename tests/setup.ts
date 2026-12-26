import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.LOG_FILE ??= join(tmpdir(), 'instagram-connector-tests.log');
