import { once } from 'node:events';
import { createServer } from 'node:http';
import { Duplex } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryAccountResolver, MemoryLog, MemoryStaging } from '../src/application/index.js';
import type { Account } from '../src/domain/Account.js';
import { createApp } from '../src/http/app.js';
import { GraphClient } from '../src/infrastructure/graph/GraphClient.js';
import { appLogger } from '../src/infrastructure/logging/Logger.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('records and logs HTTP publications as rehearsals when INSTAGRAM_DRY_RUN=1', async () => {
  vi.stubEnv('INSTAGRAM_DRY_RUN', '1');
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: [] }));
  const info = vi.spyOn(appLogger, 'info');
  const account: Account = {
    id: '1', username: 'test', accessToken: 'test-token', tokenFingerprint: 'hash',
    capabilities: new Set(['media', 'quota']),
  };
  const log = new MemoryLog();
  const app = createApp({
    gateway: new GraphClient({ fetcher }),
    staging: new MemoryStaging(),
    resolver: new MemoryAccountResolver(account),
    log,
  });
  const payload = JSON.stringify({ project: '/test', media: [{ path: 'image.jpg' }] });
  const response: Buffer[] = [];
  const socket = new Duplex({
    read() {},
    write(chunk: Buffer, _encoding, callback) {
      response.push(chunk);
      callback();
    },
  });
  const finished = once(socket, 'finish');
  createServer(app).emit('connection', socket);
  socket.push(`POST /v1/publications HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`);
  await finished;
  socket.destroy();

  const [headers, body] = Buffer.concat(response).toString().split('\r\n\r\n');
  expect(headers).toMatch(/^HTTP\/1\.1 201 /);
  const publication = JSON.parse(body ?? '');
  expect(publication).toMatchObject({ id: expect.stringMatching(/^dry-run-/), status: 'created' });
  expect(await log.find(publication.id)).toEqual(publication);
  expect(info).toHaveBeenCalledWith('publish start', expect.objectContaining({ dryRun: true }));
  expect(fetcher.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
    expect.stringMatching(/\/1\/content_publishing_limit$/),
  ]);
});
