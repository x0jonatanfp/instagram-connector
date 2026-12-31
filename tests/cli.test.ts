import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { installEnvFile } from '../src/infrastructure/index.js';

const BUNDLE_BANNER = "import{createRequire}from'module';const require=createRequire(import.meta.url);";

let directory: string;
let bundle: string;
let mockGraph: string;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'instagram-cli-'));
  bundle = join(directory, 'dist', 'cli', 'index.mjs');
  mockGraph = join(directory, 'mock-graph.mjs');
  await build({
    entryPoints: ['src/cli/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
    banner: { js: BUNDLE_BANNER },
  });
  await writeFile(mockGraph, `
    globalThis.fetch = async (input, options) => {
      const request = (options?.method ?? 'GET') + ' ' + new URL(input).pathname;
      console.error(JSON.stringify({ graphRequest: request }));
      if (request.endsWith('/content_publishing_limit')) return Response.json({ data: [] });
      if (request.endsWith('/media')) return Response.json({ id: 'container' });
      if (request.endsWith('/container')) return Response.json({ status_code: 'FINISHED' });
      if (request.endsWith('/media_publish')) return Response.json({ id: 'published' });
      return Response.json({ error: { message: 'Unexpected Graph request' } }, { status: 400 });
    };
  `);
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

async function runCli(args: string[], env: NodeJS.ProcessEnv = {}) {
  const output = await mkdtemp(join(directory, 'output-'));
  const stdoutPath = join(output, 'stdout');
  const stderrPath = join(output, 'stderr');
  const stdout = await open(stdoutPath, 'w');
  const stderr = await open(stderrPath, 'w');
  try {
    const child = spawn(process.execPath, ['--import', mockGraph, bundle, ...args], {
      env: { ...process.env, LOG_FILE: join(directory, 'cli.log'), ...env },
      stdio: ['ignore', stdout.fd, stderr.fd],
    });
    const [code] = await once(child, 'close') as [number | null];
    return { code, stdout: await readFile(stdoutPath, 'utf8'), stderr: await readFile(stderrPath, 'utf8') };
  } finally {
    await stdout.close();
    await stderr.close();
  }
}

describe('CLI', () => {
  it('returns JSON usage errors with exit code 2', async () => { const result = await runCli(['unknown', '--json']); expect(result.code).toBe(2); expect(JSON.parse(result.stderr)).toMatchObject({ code: 'INVALID_REQUEST' }); });
  it('requires media and project safely', async () => { const result = await runCli(['publish', '--json']); expect(result.code).toBe(2); expect(result.stderr).toContain('media'); });

  it('rehearses from the environment alone or from --dry-run alone, without writing to Graph', async () => {
    const accountFile = join(directory, 'account.env');
    const image = join(directory, 'photo.jpg');
    await writeFile(accountFile, 'INSTAGRAM_FB_PAGE_TOKEN=test-token\nINSTAGRAM_FB_ACCOUNT_ID=1\n');
    await writeFile(image, 'test image');

    for (const [mode, dryRun, flags] of [['env', '1', []], ['flag', '0', ['--dry-run']]] as const) {
      const publicationLog = join(directory, `publications-${mode}.jsonl`);
      const result = await runCli([
        'publish', '--project', directory, '--env-file', accountFile, '--media', image, '--json', ...flags,
      ], {
        INSTAGRAM_CONNECTOR_ENV: accountFile,
        INSTAGRAM_DRY_RUN: dryRun,
        INSTAGRAM_PUBLICATION_LOG: publicationLog,
        INSTAGRAM_STAGING_DIR: join(directory, 'staging'),
        INSTAGRAM_MEDIA_BASE_URL: 'https://media.example.test',
        LOG_LEVEL: 'info',
      });

      const lines = result.stderr.trim().split('\n').map((line) => JSON.parse(line));
      expect(lines.flatMap((line) => line.graphRequest ?? [])).toEqual([
        expect.stringMatching(/^GET .*\/1\/content_publishing_limit$/),
      ]);
      expect(result.code).toBe(0);
      expect(lines).toContainEqual(expect.objectContaining({ message: 'publish start', dryRun: true }));
      const publication = JSON.parse(result.stdout);
      expect(publication).toMatchObject({ id: expect.stringMatching(/^dry-run-/), status: 'created' });
      expect(publication).not.toHaveProperty('remoteId');
      expect(JSON.parse(await readFile(publicationLog, 'utf8'))).toMatchObject({ kind: 'publication', data: publication });
    }
  });

  it('requires the id of the piece to delete and of the comment to read', async () => {
    const deleting = await runCli(['delete-media', '--project', '/tmp', '--json']);
    expect(deleting.code).toBe(2);
    expect(deleting.stderr).toContain('media');
    const replies = await runCli(['replies', '--project', '/tmp', '--json']);
    expect(replies.code).toBe(2);
    expect(replies.stderr).toContain('comment');
  });

  it('validates mentions and hashtags before resolving the account', async () => {
    const mentions = await runCli(['mentions', '--project', '/tmp', '--json']);
    expect(mentions.code).toBe(2);
    expect(mentions.stderr).toContain('media');
    const comment = await runCli(['mentions', '--project', '/tmp', '--comment', '  ', '--json']);
    expect(comment.code).toBe(1);
    expect(JSON.parse(comment.stderr)).toMatchObject({ error: 'comment_id is required', code: 'INVALID_REQUEST' });
    const search = await runCli(['hashtag', '--project', '/tmp', '--search', ' # ', '--json']);
    expect(search.code).toBe(1);
    expect(JSON.parse(search.stderr)).toMatchObject({ code: 'INVALID_REQUEST' });
    const feed = await runCli(['hashtag', '--project', '/tmp', '--id', '1784', '--feed', 'mid', '--json']);
    expect(feed.code).toBe(1);
    expect(JSON.parse(feed.stderr)).toMatchObject({ error: 'feed must be top or recent', code: 'INVALID_REQUEST' });
  });

  it('exits with code 1 and the real message on validation INVALID_REQUEST', async () => {
    const result = await runCli(['discover', '--project', '/tmp', '--username', 'no vale!', '--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject({ error: 'Invalid Instagram username', code: 'INVALID_REQUEST' });
  });

  it('active-hours validates the time zone before resolving the account', async () => {
    const result = await runCli(['active-hours', '--project', '/tmp', '--timezone', 'Marte/Olympus', '--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stderr)).toMatchObject({ error: 'Unknown time zone: Marte/Olympus', code: 'INVALID_REQUEST' });
  });

  it('collaboration needs one of its flags and like needs a target', async () => {
    const collaboration = await runCli(['collaboration', '--project', '/tmp', '--json']);
    expect(collaboration.code).toBe(2);
    expect(collaboration.stderr).toContain('--invites');
    const like = await runCli(['like', '--project', '/tmp', '--json']);
    expect(like.code).toBe(1);
    expect(JSON.parse(like.stderr)).toMatchObject({ code: 'INVALID_REQUEST' });
  });

  it('insights rejects an unknown metric-type before resolving the account', async () => {
    const result = await runCli(['insights', '--project', '/tmp', '--metric-type', 'daily', '--json']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('time_series');
  });

  it('loads the install .env, not an absolute path', () => {
    expect(installEnvFile('file:///opt/instagram-connector/dist/cli/index.js')).toBe('/opt/instagram-connector/.env');
    expect(installEnvFile('file:///opt/app/instagram-connector/src/cli/index.ts')).toBe('/opt/app/instagram-connector/.env');
  });
});
