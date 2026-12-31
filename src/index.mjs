import { readdir, readFile, stat } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'
import { DEFAULT_MODELS, DEFAULT_USD_TO_CNY } from './models.mjs'

export { DEFAULT_MODELS, DEFAULT_USD_TO_CNY }

const IGNORED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', '.nuxt', '.venv', 'venv',
  '__pycache__', 'target', 'coverage', '.turbo', '.cache',
])

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff',
  '.mp4', '.mov', '.avi', '.mkv', '.mp3', '.wav', '.ogg', '.flac',
  '.zip', '.gz', '.tar', '.tgz', '.7z', '.rar', '.pdf', '.wasm',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.db', '.db3', '.sqlite',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
])

/**
 * CJK- and code-aware heuristic tokenizer.
 * Naive `length / 4` severely undercounts Chinese/Japanese/Korean text (usually ~0.6–0.75 tokens/char)
 * and dense code punctuation. This estimator separates CJK, ASCII words, numbers, and code symbols.
 */
export function estimateTokens(text) {
  if (!text) return 0
  let cjk = 0
  let asciiWords = 0
  let numbers = 0
  let symbols = 0
  let whitespace = 0

  const tokens = text.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]|[\d]+|[A-Za-z_][A-Za-z0-9_]*|\s+|[^\s]/g)
  if (!tokens) return 0

  for (const part of tokens) {
    const code = part.charCodeAt(0)
    if (
      (code >= 0x4E00 && code <= 0x9FFF) ||
      (code >= 0x3400 && code <= 0x4DBF) ||
      (code >= 0x3040 && code <= 0x30FF) ||
      (code >= 0xAC00 && code <= 0xD7AF)
    ) {
      cjk += 1
    } else if (/^\s+$/.test(part)) {
      whitespace += Math.ceil(part.length / 4)
    } else if (/^\d+$/.test(part)) {
      numbers += Math.ceil(part.length / 3)
    } else if (/^[A-Za-z_]/.test(part)) {
      asciiWords += part.length <= 4 ? 1 : Math.ceil(part.length / 4)
    } else {
      symbols += 1
    }
  }

  return Math.max(1, Math.round(cjk * 0.72 + asciiWords + numbers + symbols * 0.65 + whitespace * 0.25))
}

export function isLikelyBinary(buffer) {
  const sampleLen = Math.min(buffer.length, 4096)
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0) return true
  }
  return false
}

export async function collectInputs(targets, options = {}) {
  const maxFileBytes = (options.maxFileKb ?? 1024) * 1024
  const extFilter = options.exts?.length
    ? new Set(options.exts.map((e) => (e.startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`)))
    : null
  const files = []

  async function walk(targetPath, rootBase) {
    const info = await stat(targetPath)
    if (info.isDirectory()) {
      const entries = await readdir(targetPath, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name)) continue
          await walk(join(targetPath, entry.name), rootBase)
        } else if (entry.isFile()) {
          await walk(join(targetPath, entry.name), rootBase)
        }
      }
      return
    }
    if (!info.isFile()) return
    const ext = extname(targetPath).toLowerCase()
    if (BINARY_EXTS.has(ext)) return
    if (extFilter && !extFilter.has(ext)) return
    if (info.size > maxFileBytes) return

    const buf = await readFile(targetPath)
    if (isLikelyBinary(buf)) return
    const text = buf.toString('utf8')
    files.push({
      path: relative(rootBase, targetPath) || targetPath,
      bytes: buf.length,
      chars: text.length,
      lines: text === '' ? 0 : text.split(/\r?\n/).length,
      tokens: estimateTokens(text),
    })
  }

  for (const rawTarget of targets) {
    const abs = resolve(rawTarget)
    const info = await stat(abs)
    await walk(abs, info.isDirectory() ? abs : resolve(abs, '..'))
  }

  files.sort((a, b) => b.tokens - a.tokens)
  return files
}

export function estimateCosts(inputTokens, options = {}) {
  const outputTokens = options.outputTokens ?? 1000
  const cacheHitRatio = Math.min(1, Math.max(0, options.cacheHitRatio ?? 0))
  const currency = (options.currency ?? 'usd').toLowerCase()
  const fxRate = options.usdToCny ?? DEFAULT_USD_TO_CNY
  const catalog = options.models ?? DEFAULT_MODELS
  const filter = options.modelFilter?.length
    ? options.modelFilter.map((item) => item.toLowerCase())
    : null

  const selected = filter
    ? catalog.filter((m) => filter.some((f) => m.id.toLowerCase().includes(f) || m.provider.toLowerCase().includes(f)))
    : catalog

  return selected.map((model) => {
    const cachedTokens = Math.round(inputTokens * cacheHitRatio)
    const freshTokens = inputTokens - cachedTokens
    const cachedPrice = model.cachedInputPer1M ?? model.inputPer1M
    const inputUsd = (freshTokens * model.inputPer1M + cachedTokens * cachedPrice) / 1_000_000
    const outputUsd = (outputTokens * model.outputPer1M) / 1_000_000
    const totalUsd = inputUsd + outputUsd
    const multiplier = currency === 'cny' ? fxRate : 1
    const contextPct = model.contextWindow > 0 ? (inputTokens / model.contextWindow) * 100 : 0

    return {
      id: model.id,
      provider: model.provider,
      contextWindow: model.contextWindow,
      contextPct: Number(contextPct.toFixed(2)),
      fitsContext: inputTokens + outputTokens <= model.contextWindow,
      currency: currency === 'cny' ? 'CNY' : 'USD',
      inputCost: Number((inputUsd * multiplier).toFixed(6)),
      outputCost: Number((outputUsd * multiplier).toFixed(6)),
      totalCost: Number((totalUsd * multiplier).toFixed(6)),
    }
  }).sort((a, b) => a.totalCost - b.totalCost)
}

export function renderBar(pct, width = 12) {
  const clamped = Math.min(100, Math.max(0, pct))
  const filled = Math.round((clamped / 100) * width)
  return `[${'#'.repeat(filled)}${'-'.repeat(width - filled)}]`
}

export function formatMoney(amount, currency) {
  const symbol = currency === 'CNY' ? '¥' : '$'
  if (amount === 0) return `${symbol}0.0000`
  if (amount < 0.01) return `${symbol}${amount.toFixed(5)}`
  return `${symbol}${amount.toFixed(4)}`
}

export function formatReport(summary, estimates, format = 'table') {
  if (format === 'json') {
    return JSON.stringify({ summary, estimates }, null, 2)
  }

  const lines = []
  if (format === 'markdown') {
    lines.push(`### LLM Cost Estimate`)
    lines.push('')
    lines.push(`- **Files**: ${summary.fileCount} | **Input**: ~${summary.inputTokens.toLocaleString()} tokens | **Assumed Output**: ${summary.outputTokens.toLocaleString()} tokens`)
    lines.push('')
    lines.push('| Model | Provider | Context Usage | Input | Output | Total |')
    lines.push('| --- | --- | --- | ---: | ---: | ---: |')
    for (const row of estimates) {
      const flag = row.fitsContext ? '' : ' (OVER)'
      lines.push(`| \`${row.id}\` | ${row.provider} | ${row.contextPct.toFixed(1)}%${flag} | ${formatMoney(row.inputCost, row.currency)} | ${formatMoney(row.outputCost, row.currency)} | **${formatMoney(row.totalCost, row.currency)}** |`)
    }
    return lines.join('\n')
  }

  lines.push(`Input: ${summary.fileCount} source(s), ~${summary.inputTokens.toLocaleString()} tokens (${summary.bytes.toLocaleString()} bytes) | Assumed output: ${summary.outputTokens.toLocaleString()} tokens`)
  lines.push('')
  const header = `${'Model'.padEnd(20)} ${'Provider'.padEnd(11)} ${'Context Fill'.padEnd(22)} ${'Total'.padStart(10)}`
  lines.push(header)
  lines.push('-'.repeat(header.length))
  for (const row of estimates) {
    const pctText = `${renderBar(row.contextPct, 10)} ${row.contextPct.toFixed(1)}%${row.fitsContext ? '' : ' !'}`
    lines.push(`${row.id.padEnd(20)} ${row.provider.padEnd(11)} ${pctText.padEnd(22)} ${formatMoney(row.totalCost, row.currency).padStart(10)}`)
  }
  if (summary.topFiles?.length) {
    lines.push('')
    lines.push('Top files by estimated tokens:')
    for (const file of summary.topFiles.slice(0, 5)) {
      lines.push(`  ${String(file.tokens).padStart(8)} tok  ${file.path}`)
    }
  }
  lines.push('')
  lines.push('Live Chinese & global LLM pricing & selection -> https://iwantaito.top')
  return lines.join('\n')
}
