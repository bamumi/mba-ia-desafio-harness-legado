import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
const normalized = process.platform === 'win32' ? root.toLowerCase() : root
const project = 'balcao-' + createHash('sha256').update(normalized).digest('hex').slice(0, 16)
const appState = join(root, '.balcao')
const uploads = join(appState, 'uploads')
const secretPath = join(appState, 'jwt-secret')
const lockPath = join(appState, 'env.lock')

function run(command, args, { cwd = root, capture = false, env = process.env } = {}) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' encerrou com código ' + result.status)
  return result.stdout?.trim()
}

function compose(args, { capture = false, secret } = {}) {
  return run('docker', ['compose', '--project-directory', root, '-f', join(root, 'docker-compose.yml'), '-p', project, ...args], {
    capture,
    env: {
      ...process.env,
      // Default attestations can change image identity and reallocate ports after a cached build.
      BUILDX_NO_DEFAULT_ATTESTATIONS: '1',
      BALCAO_PROJECT: project,
      ...(secret ? { BALCAO_JWT_SECRET: secret } : {}),
    },
  })
}

function install(dir) {
  const stamp = join(dir, 'node_modules', '.balcao-install')
  const digest = createHash('sha256')
    .update(process.version + '/' + process.platform + '/' + process.arch)
    .update(readFileSync(join(dir, 'package.json')))
    .update(readFileSync(join(dir, 'package-lock.json')))
    .digest('hex')
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === digest) return
  if (process.platform === 'win32') {
    run(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm.cmd ci --no-audit --no-fund'], { cwd: dir })
  } else {
    run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir })
  }
  writeFileSync(stamp, digest)
}

function endpoint(service, port, secret) {
  const binding = compose(['port', service, String(port)], { capture: true, secret })
  if (!/^127\.0\.0\.1:\d+$/.test(binding || '')) {
    throw new Error('Publicação local não confirmada para ' + service + ': ' + binding)
  }
  return 'http://' + binding
}

function up() {
  const hook = join(root, '.githooks', 'pre-commit')
  if (!existsSync(hook)) throw new Error('Hook versionado ausente: ' + hook)
  for (const dir of [root, join(root, 'api'), join(root, 'web')]) install(dir)
  // The Docker-generated client is not available to host-side gates or the Git hook.
  const apiDir = join(root, 'api')
  run(process.execPath, [join(apiDir, 'node_modules', 'prisma', 'build', 'index.js'),
    'generate', '--schema', 'prisma/schema.prisma'], { cwd: apiDir })
  run('git', ['config', '--local', 'core.hooksPath', '.githooks'])
  mkdirSync(uploads, { recursive: true })
  if (!existsSync(secretPath)) writeFileSync(secretPath, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' })
  const secret = readFileSync(secretPath, 'utf8')
  compose(['build', 'api', 'web'], { secret })
  compose(['up', '-d', '--wait', 'db'], { secret })
  compose(['run', '--rm', '--no-deps', 'migrate'], { secret })
  compose(['up', '-d', '--no-build', '--wait', 'api', 'worker', 'web'], { secret })
  console.log('API: ' + endpoint('api', 4000, secret))
  console.log('Front: ' + endpoint('web', 5173, secret))
  console.log('Banco: ' + project + '/db:5432/balcao (rede privada)')
  console.log('Anexos: ' + uploads)
}

const action = process.argv[2]
if (!['up', 'down'].includes(action) || process.argv.length !== 3) {
  console.error('Uso: node scripts/env.mjs up|down')
  process.exitCode = 2
} else {
  try {
    mkdirSync(appState, { recursive: true })
    let lock
    try {
      lock = openSync(lockPath, 'wx', 0o600)
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('Já existe uma subida ou descida desta cópia. Aguarde. Após interrupção abrupta, confirme que o processo parou antes de remover ' + lockPath)
      throw error
    }
    try {
      if (action === 'up') up()
      else compose(['down'])
    } finally {
      closeSync(lock)
      unlinkSync(lockPath)
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
