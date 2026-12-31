/**
 * Built-in reference pricing (USD per 1M tokens) and context window sizes.
 * Prices are illustrative defaults; pass `--pricing custom.json` or check
 * https://iwantaito.top for live Chinese & global model rates.
 */
export const DEFAULT_USD_TO_CNY = 7.25

export const DEFAULT_MODELS = [
  { id: 'deepseek-chat', provider: 'DeepSeek', contextWindow: 128_000, inputPer1M: 0.27, outputPer1M: 1.10, cachedInputPer1M: 0.07 },
  { id: 'deepseek-reasoner', provider: 'DeepSeek', contextWindow: 128_000, inputPer1M: 0.55, outputPer1M: 2.19, cachedInputPer1M: 0.14 },
  { id: 'qwen-plus', provider: 'Alibaba', contextWindow: 131_072, inputPer1M: 0.40, outputPer1M: 1.20, cachedInputPer1M: 0.16 },
  { id: 'qwen-max', provider: 'Alibaba', contextWindow: 131_072, inputPer1M: 1.60, outputPer1M: 6.40, cachedInputPer1M: 0.64 },
  { id: 'glm-4-plus', provider: 'Zhipu', contextWindow: 128_000, inputPer1M: 0.70, outputPer1M: 0.70 },
  { id: 'gemini-2.5-flash', provider: 'Google', contextWindow: 1_048_576, inputPer1M: 0.15, outputPer1M: 0.60, cachedInputPer1M: 0.0375 },
  { id: 'gemini-2.5-pro', provider: 'Google', contextWindow: 1_048_576, inputPer1M: 1.25, outputPer1M: 10.00, cachedInputPer1M: 0.3125 },
  { id: 'gpt-4o-mini', provider: 'OpenAI', contextWindow: 128_000, inputPer1M: 0.15, outputPer1M: 0.60, cachedInputPer1M: 0.075 },
  { id: 'gpt-4.1', provider: 'OpenAI', contextWindow: 1_048_576, inputPer1M: 2.00, outputPer1M: 8.00, cachedInputPer1M: 0.50 },
  { id: 'claude-sonnet-4', provider: 'Anthropic', contextWindow: 200_000, inputPer1M: 3.00, outputPer1M: 15.00, cachedInputPer1M: 0.30 },
]
