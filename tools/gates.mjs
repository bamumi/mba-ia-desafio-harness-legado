import { spawnSync } from 'node:child_process'
import {
  existsSync, mkdtempSync, readFileSync, readdirSync, rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../', import.meta.url))
const precommit = process.argv.slice(2).includes('--precommit')
const quick = precommit || process.argv.slice(2).includes('--quick')
const paths = (...parts) => path.join(root, ...parts)
const slash = (name) => name.replaceAll('\\', '/')
const relative = (name) => slash(path.relative(root, name))
const inDir = (name, dir) => name.startsWith(dir + '/')
const errors = []
const add = (rule, file, details) => {
  errors.push({ rule, file, details: String(details).replace(/\s+/g, ' ').trim() })
}
function run(rule, file, operation) {
  try {
    operation()
  } catch (error) {
    add(rule, file, error.message)
  }
}
function command(file, args, cwd = root) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1' },
  })
  if (result.error) throw result.error
  if (result.signal) throw new Error(`Process interrupted: ${result.signal}`)
  return result
}
function parseJSON(result, program) {
  try {
    return JSON.parse(result.stdout)
  } catch {
    throw new Error(`${program}: ${result.stderr || result.stdout || 'missing JSON output'}`)
  }
}
function checkType(project) {
  const cwd = paths(project)
  const result = command(paths(project, 'node_modules/typescript/bin/tsc'),
    ['--noEmit', '--pretty', 'false', '-p', 'tsconfig.json'], cwd)
  const before = errors.length
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^(.+?)\((\d+),(\d+)\): error (TS\d+: .+)$/.exec(line)
    if (match) add('G1', relative(path.resolve(cwd, match[1])), `${match[2]}:${match[3]} ${match[4]}`)
    else if (line.startsWith('error TS')) add('G1', `${project}/tsconfig.json`, line)
  }
  if (result.status !== 0 && errors.length === before) {
    add('G1', `${project}/tsconfig.json`, result.stderr || result.stdout || 'TypeScript did not complete')
  }
}
function checkLint() {
  const result = command(paths('node_modules/eslint/bin/eslint.js'),
    ['--format', 'json', '--max-warnings', '0', 'api', 'web'])
  const json = parseJSON(result, 'ESLint')
  const before = errors.length
  for (const { filePath, messages } of json) {
    for (const msg of messages) {
      add('G2', relative(filePath), `${msg.line ?? '?'}:${msg.column ?? '?'} ${msg.ruleId ?? ''} ${msg.message}`)
    }
  }
  if (result.status !== 0 && errors.length === before) {
    add('G2', 'eslint.config.mjs', result.stderr || 'ESLint did not complete')
  }
}
function checkTests() {
  const work = mkdtempSync(path.join(tmpdir(), 'balcao-gates-'))
  const out = path.join(work, 'vitest.json')
  try {
    const result = command(paths('api/node_modules/vitest/vitest.mjs'),
      ['run', '--reporter=json', '--outputFile=' + out], paths('api'))
    if (!existsSync(out)) throw new Error(result.stderr || result.stdout || 'Vitest produced no report')
    const json = JSON.parse(readFileSync(out, 'utf8'))
    const before = errors.length
    for (const test of json.testResults) {
      const failures = test.assertionResults.filter((assertion) => assertion.status === 'failed')
      for (const assertion of failures) add('G3', relative(test.name), assertion.fullName)
      if (failures.length === 0 && test.status === 'failed') add('G3', relative(test.name), test.message || 'suite failed')
    }
    if ((result.status !== 0 || !json.success) && errors.length === before) {
      add('G3', 'api/vitest.config.mts', result.stderr || 'Vitest did not complete')
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/
function scan(dir, atRoot = false) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', '.git'].includes(entry.name) || (atRoot && ['dist', 'coverage'].includes(entry.name))) return []
    const name = path.join(dir, entry.name)
    if (entry.isDirectory()) return scan(name)
    return entry.isFile() && sourceFile.test(entry.name) ? [name] : []
  })
}
function tsOptions(project) {
  const file = paths(project, 'tsconfig.json')
  const loaded = ts.readConfigFile(file, ts.sys.readFile)
  return ts.parseJsonConfigFileContent(loaded.config, ts.sys, paths(project)).options
}
const unwrap = (node) => {
  while (node && (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)
    || ts.isNonNullExpression(node) || ts.isTypeAssertionExpression(node))) node = node.expression
  return node
}
const isName = (node, value) => Boolean(node && ts.isIdentifier(node) && node.text === value)
function nameOf(node) {
  if (!node) return undefined
  return ts.isIdentifier(node) || ts.isStringLiteralLike(node) ? node.text : undefined
}
function isImportMeta(node) {
  return node && ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword
    && node.name.text === 'meta'
}
function property(node) {
  if (ts.isPropertyAccessExpression(node)) return [unwrap(node.expression), node.name.text]
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return [unwrap(node.expression), node.argumentExpression.text]
  }
  return []
}
function imported(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
    return node.moduleReference.expression
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal
  if (ts.isCallExpression(node) && (
    node.expression.kind === ts.SyntaxKind.ImportKeyword || isName(node.expression, 'require')
    || (property(node.expression)[1] === 'require' && isName(property(node.expression)[0], 'module'))
  )) return node.arguments[0]
  return undefined
}
function resolve(spec, file, options) {
  const resolved = ts.resolveModuleName(spec, file, options, ts.sys).resolvedModule?.resolvedFileName
  if (resolved) return relative(resolved)
  if (spec.startsWith('.')) return relative(path.resolve(path.dirname(file), spec))
  if (path.isAbsolute(spec)) return relative(spec)
  return undefined
}
const isPackage = (spec, pkg) => spec === pkg || spec.startsWith(pkg + '/')
function visit(node, callback) {
  callback(node)
  ts.forEachChild(node, (child) => visit(child, callback))
}
function checkSource() {
  const options = { api: tsOptions('api'), web: tsOptions('web') }
  const graph = new Map()
  for (const abs of [...scan(paths('api'), true), ...scan(paths('web'), true)]) {
    const file = relative(abs)
    const raw = readFileSync(abs, 'utf8')
    const ast = ts.createSourceFile(abs, raw, ts.ScriptTarget.Latest, true)
    const api = inDir(file, 'api/src')
    const webSrc = inDir(file, 'web/src')
    const edges = new Set()
    if (api || webSrc) graph.set(file, edges)
    const prismaNames = new Set(['PrismaClient'])
    const prismaNamespaces = new Set()
    const lineAt = (node) => ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
    const violation = (rule, node, detail) => add(rule, file, `${lineAt(node)}: ${detail}`)
    // $ignore flags are validated separately from lint so the check cannot disable itself.
    if (api || webSrc) {
      const scanner = ts.createScanner(ts.ScriptTarget.Latest, false,
        file.endsWith('tsx') || file.endsWith('jsx') ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard, raw)
      for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        if (token !== ts.SyntaxKind.SingleLineCommentTrivia && token !== ts.SyntaxKind.MultiLineCommentTrivia) continue
        const marker = /eslint-disable(?:-next-line|-line)?|@ts-(?:ignore|expect-error|nocheck)\b/.exec(scanner.getTokenText())
        if (marker) add('G11', file,
          `${ast.getLineAndCharacterOfPosition(scanner.getTokenPos()).line + 1}: ${marker[0]}`)
      }
    }
    for (const statement of ast.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteralLike(statement.moduleSpecifier)
        || !isPackage(statement.moduleSpecifier.text, '@prisma/client')) continue
      const bindings = statement.importClause?.namedBindings
      if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) {
        if ((element.propertyName ?? element.name).text === 'PrismaClient') prismaNames.add(element.name.text)
      }
      if (bindings && ts.isNamespaceImport(bindings)) prismaNamespaces.add(bindings.name.text)
    }
    visit(ast, (node) => {
      const module = imported(node)
      if (module && ts.isStringLiteralLike(module)) {
        const spec = module.text
        const target = resolve(spec, abs, inDir(file, 'api') ? options.api : options.web)
        if (target) edges.add(target)
        if (inDir(file, 'api/src/http') && (
          isPackage(spec, '@prisma/client') || (target && inDir(target, 'api/src/repositories'))
        )) violation('G4', node, spec)
        if (inDir(file, 'api/src/services') && (
          isPackage(spec, 'express') || isPackage(spec, 'multer') || (target && inDir(target, 'api/src/http'))
        )) violation('G6', node, spec)
        if (!inDir(file, 'api/src/integrations') && isPackage(spec, 'openai')) violation('G7', node, spec)
        if (inDir(file, 'web') && target && inDir(target, 'api')) violation('G8', node, spec)
      }
      const [base, member] = property(node)
      const destructure = ts.isVariableDeclaration(node) && node.initializer && ts.isObjectBindingPattern(node.name)
        && node.name.elements.some((el) => nameOf(el.propertyName ?? el.name) === 'env')
      const envBase = destructure ? unwrap(node.initializer) : member === 'env' ? base : undefined
      if (envBase && (
        (api && !inDir(file, 'api/src/config') && isName(envBase, 'process'))
        || (webSrc && !inDir(file, 'web/src/config') && isImportMeta(envBase))
      )) violation('G5', node, 'Read environment only from the config layer')
      if (webSrc && !inDir(file, 'web/src/config')
        && (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node))
        && /https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):4000(?!\d)/i.test(node.text ?? '')) {
        violation('G12', node, 'Use the per-instance API URL from web/src/config')
      }
      if (api && !inDir(file, 'api/src/repositories') && ts.isNewExpression(node)) {
        const constructor = unwrap(node.expression)
        const [namespace, identifier] = property(constructor)
        if (prismaNames.has(nameOf(constructor)) || (identifier === 'PrismaClient'
          && (prismaNamespaces.has(nameOf(namespace)) || ts.isCallExpression(namespace)))) {
          violation('G13', node, 'Construct Prisma clients in repositories')
        }
      }
    })
  }
  checkCycles(graph)
}
// A DFS from each source starts/ends there only when that file belongs to a cycle.
// Reporting every such file makes diagnostics useful regardless of import order.
function checkCycles(graph) {
  for (const start of graph.keys()) {
    const layer = start.split('/')[0]
    const seen = new Set([start])
    const stack = [start]
    while (stack.length) {
      const node = stack.pop()
      for (const dest of graph.get(node) ?? []) {
        if (!graph.has(dest) || !inDir(dest, layer)) continue
        if (dest === start) {
          add('G9', start, `circular import through ${node}`)
          stack.length = 0
          break
        }
        if (seen.has(dest)) continue
        seen.add(dest)
        stack.push(dest)
      }
    }
  }
}
function checkUnused(project) {
  const result = command(paths('node_modules/knip/bin/knip.js'), [
    '-n', '--reporter', 'json', '--include-entry-exports',
    '--include', 'files,dependencies,devDependencies,optionalPeerDependencies,exports,types,nsTypes,nsExports,enumMembers,namespaceMembers',
    '--no-config-hints', '--no-tag-hints', '--no-suppressions', '--no-gitignore', '--config', paths('tools/knip.json'),
  ], paths(project))
  const json = parseJSON(result, 'Knip')
  const before = errors.length
  for (const { file, ...issues } of json.issues) {
    const name = relative(path.resolve(paths(project), file))
    for (const [kind, records] of Object.entries(issues)) {
      for (const issue of records) add('G10', name, `${kind}: ${issue.name}`)
    }
  }
  if (result.status !== 0 && errors.length === before) {
    add('G10', `${project}/package.json`, result.stderr || 'Knip did not complete')
  }
}

function checkIndex() {
  const changed = (cached) => {
    const result = spawnSync('git', ['diff', ...(cached ? ['--cached'] : []),
      '--no-ext-diff', '--no-renames', '--name-only', '-z', '--'], { cwd: root, encoding: 'utf8' })
    if (result.error || result.status !== 0) {
      throw new Error(result.error?.message || result.stderr || 'could not inspect the Git index')
    }
    return result.stdout.split('\0').filter(Boolean)
  }
  const index = new Set(changed(true))
  const checked = /^(?:api\/|web\/|tools\/gates\.mjs$|eslint\.config\.mjs$|package(?:-lock)?\.json$|\.githooks\/)/
  for (const file of changed(false)) {
    if (index.has(file) && checked.test(file)) {
      add('G1', file, 'Index and checkout differ; stage the final version before committing')
    }
  }
}

if (precommit) run('G1', '.githooks/pre-commit', checkIndex)
for (const project of ['api', 'web']) run('G1', `${project}/tsconfig.json`, () => checkType(project))
run('G2', 'eslint.config.mjs', checkLint)
if (!quick) {
  run('G3', 'api/vitest.config.mts', checkTests)
  run('G4', 'tools/gates.mjs', checkSource)
  for (const project of ['api', 'web']) run('G10', `${project}/package.json`, () => checkUnused(project))
}
const order = (rule) => Number(rule.slice(1))
errors.sort((a, b) => order(a.rule) - order(b.rule) || a.file.localeCompare(b.file)
  || a.details.localeCompare(b.details))
if (errors.length > 0) {
  for (const { rule, file, details } of errors) console.log(`${rule} ${file} ${details}`)
  process.exitCode = 1
} else {
  console.log(`Gates OK (${quick ? 'G1–G2' : 'G1–G13'})`)
}
