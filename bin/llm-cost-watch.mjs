#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { collectInputs, DEFAULT_MODELS, estimateCosts, estimateTokens, formatReport } from '../src/index.mjs'

const HELP = `llm-cost-watch - CJK-aware token & LLM API cost estimator

Usage:
  llm-cost-watch [paths...] [options]
  cat prompt.md | llm-cost-watch [options]

Options:
  --out <tokens>        Assumed output tokens (default: 1000)
  --cache <ratio>       Prompt cache hit ratio 0..1 (default: 0)
  --currency <usd|cny>  Output currency (default: usd)
  --models <list>       Comma-separated model/provider filter (e.g. deepseek,qwen,gemini)
  --ext <list>          Comma-separated file extensions (e.g. ts,md,py)
  --pricing <file>      Path to custom JSON pricing array
  --format <fmt>        table | markdown | json (default: table)
  -h, --help            Show help
`

function parseArgs(argv) {
  const opts = { paths: [], outputTokens: 1000, cacheHitRatio: 0, currency: 'usd', modelFilter: [], exts: [], format: 'table', pricingFile: null, help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg === '--out') opts.outputTokens = Number(argv[++i])
    else if (arg === '--cache') opts.cacheHitRatio = Number(argv[++i])
    else if (arg === '--currency') opts.currency = String(argv[++i] ?? 'usd')
    else if (arg === '--models') opts.modelFilter = String(argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    else if (arg === '--ext') opts.exts = String(argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    else if (arg === '--pricing') opts.pricingFile = argv[++i] ?? null
    else if (arg === '--format') opts.format = String(argv[++i] ?? 'table')
    else if (arg === '--json') opts.format = 'json'
    else if (arg === '--markdown' || arg === '--md') opts.format = 'markdown'
    else if (!arg.startsWith('-')) opts.paths.push(arg)
    else throw new Error(`Unknown flag: ${arg}`)
  }
  return opts
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks)
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    process.stdout.write(HELP)
    return
  }

  const models = opts.pricingFile
    ? JSON.parse(await readFile(opts.pricingFile, 'utf8'))
    : DEFAULT_MODELS

  let files = []
  if (opts.paths.length > 0) {
    files = await collectInputs(opts.paths, { exts: opts.exts })
  } else if (!process.stdin.isTTY) {
    const buf = await readStdin()
    const text = buf.toString('utf8')
    files = [{ path: '<stdin>', bytes: buf.length, chars: text.length, lines: text.split(/\r?\n/).length, tokens: estimateTokens(text) }]
  } else {
    process.stdout.write(HELP)
    process.exitCode = 1
    return
  }

  const inputTokens = files.reduce((sum, f) => sum + f.tokens, 0)
  const bytes = files.reduce((sum, f) => sum + f.bytes, 0)
  const summary = { fileCount: files.length, inputTokens, outputTokens: opts.outputTokens, bytes, topFiles: files.slice(0, 5) }
  const estimates = estimateCosts(inputTokens, {
    outputTokens: opts.outputTokens,
    cacheHitRatio: opts.cacheHitRatio,
    currency: opts.currency,
    modelFilter: opts.modelFilter,
    models,
  })

  process.stdout.write(`${formatReport(summary, estimates, opts.format)}\n`)
}

main().catch((error) => {
  process.stderr.write(`Error: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
