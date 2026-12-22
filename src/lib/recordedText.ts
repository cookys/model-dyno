/**
 * Text the feed carries in one language only, or in lab shorthand. Matched word for word:
 * a sentence that changes in the feed is printed as it stands there, never with an old translation.
 */

import type { Lang } from './pageState'

const TEXT: Record<string, { en?: string; zh: string }> = {
  // What was run, for a speed-up
  'realistic, tg512': { en: 'realistic text, 512 tokens out', zh: '真實文字，輸出 512 個 token' },
  'filler, tg128': { en: 'filler text, 128 tokens out', zh: '填充文字，輸出 128 個 token' },
  'agentic SWE, 20-60K prompt': { en: 'coding tasks, prompts of 20-\u206060K', zh: '程式任務，提示 20-\u206060K' },
  'bench.py short prompt, 305-2008 tok': { en: 'short prompts, 305-2008 tokens', zh: '短提示，305-2008 個 token' },
  'canonical SWE-34, thinking off': { en: 'the whole exam, thinking off', zh: '整份考試，關閉思考' },
  'canonical SWE-34, thinking on': { en: 'the whole exam, thinking on', zh: '整份考試，開啟思考' },
  'canonical SWE-34, thinking on/low': { en: 'the whole exam, thinking low', zh: '整份考試，低度思考' },
  'agentic SWE, thinking on': { en: 'coding tasks, thinking on', zh: '程式任務，開啟思考' },
  'agentic SWE, thinking off': { en: 'coding tasks, thinking off', zh: '程式任務，關閉思考' },
  'agentic serving, 1 concurrent stream, 30k ctx, hot cache': { en: '1 request, 30K context, warm cache', zh: '1 個請求，30K 上下文，熱快取' },
  'agentic serving, 8 concurrent streams, 30k ctx each, hot cache': { en: '8 requests at once, 30K context each, warm cache', zh: '同時 8 個請求，各 30K 上下文，熱快取' },
  'agentic serving, 16 concurrent streams, 30k ctx each, hot cache': { en: '16 requests at once, 30K context each, warm cache', zh: '同時 16 個請求，各 30K 上下文，熱快取' },
  'single stream, 1024-token generations, hot cache': { en: '1 request, 1024 tokens out, warm cache', zh: '1 個請求，輸出 1024 個 token，熱快取' },

  // Notes on a speed-up
  'best dense-4B DFlash speedup in the Apple fleet': { en: 'best result on our Apple machines for a dense 4B model', zh: 'Apple 機器上稠密 4B 模型的最好結果' },
  'net-positive even on filler': { en: 'still faster on filler text', zh: '連填充文字都還是比較快' },
  'the MoE loss narrowed across generations, it was not rescued': { en: 'the newer chip loses less, but still loses', zh: '新一代晶片輸得少一點，但還是輸' },
  '107.0 t/s against a 57.7 t/s no-spec baseline': { en: '107.0 against 57.7 tok/s without it', zh: '107.0 tok/s，不開時 57.7' },
  '39.0 t/s against the same 57.7 t/s baseline — the drafter is healthy, the cost structure is not': { en: '39.0 against the same 57.7 tok/s: its guesses are good, but cost too much', zh: '39.0 tok/s，對照同樣是 57.7：猜得準，但成本太高' },
  'the same drafter that loses on agentic wins on short prompts — the workload decides the sign': { en: 'the drafter that loses on coding tasks wins on short prompts', zh: '在程式任務上輸的草稿模型，在短提示上卻贏' },
  '29/34 → 22/34 and wall +80% (McNemar p=0.0391)': { en: 'solved 29, then 22 of 34, and took 80% longer (p=0.039)', zh: '34 題中從解出 29 題變成 22 題，時間多 80%（p=0.039）' },
  '23/34 → 23/34 and wall −48% — the sign flips with thinking, on the same drafter': { en: 'solved 23 of 34 both times, in 48% less time: with thinking on, the same drafter wins', zh: '兩次都解出 34 題中的 23 題，時間少 48%：開啟思考後，同一個草稿模型反而贏' },
  'measured net API wall 0.88×; decode is a flat 1.4× but only ~28% of the work, so Amdahl caps the whole run near 1.09×': { en: 'writing is 1.4 times as fast, but writing is only about 28% of the time', zh: '輸出快 1.4 倍，但輸出只佔約 28% 的時間' },
  'a 1.4× decode cannot cover a 1.91× output-token inflation': { en: 'writing is 1.4 times as fast, but the model wrote 1.91 times as much', zh: '輸出快 1.4 倍，但模型多寫了 1.91 倍的內容' },
  '26/34 → 27/34 (McNemar p=1). Paired wall geomean 0.59× excluding one 3567s outlier. Accuracy-neutral.': { en: 'solved 26, then 27 of 34: no change in quality. One outlier of 3567 s left out.', zh: '34 題中解出 26 題與 27 題：品質沒變。排除一次 3567 秒的離群值。' },
  'the batch-1 headline the next two rows exist to qualify': { en: 'one request only; see the rows with 8 and 16', zh: '只有一個請求時的數字，要和 8 個、16 個那兩行一起看' },
  'still positive, already decaying — the drafter costs 27% of the KV pool': { en: 'still faster, but the drafter takes 27% of the context memory', zh: '還是比較快，但草稿模型佔掉 27% 的上下文記憶體' },
  "6x NET LOSS at c=16: the drafter's 27% KV-pool cost makes the prefix cache thrash (hot TTFT = cold TTFT); NOT accept-rate decay": { en: 'six times slower: with less context memory, the server keeps dropping prompts it had cached', zh: '慢了 6 倍：上下文記憶體變少，伺服器一直丟掉已快取的提示' },
  'the drafter stacks with tensor parallelism (TP shards the drafter state too) — but TP itself loses end-to-end on agent work; see public findings': { en: 'works together with two GPUs, but two GPUs are slower on whole coding tasks', zh: '可以和雙 GPU 一起用，但雙 GPU 做完整程式任務反而較慢' },

  // Setups and notes in the long-context table
  '27B dense NVFP4, SGLang, no drafter': { en: 'no speculative decoding', zh: '不開推測解碼' },
  '27B dense NVFP4, SGLang, no drafter, fp8 KV': { en: 'no speculative decoding, FP8 KV', zh: '不開推測解碼，FP8 KV' },
  '27B dense NVFP4 + 2B drafter (speculative), SGLang, fp8 KV': { en: '2B drafter, FP8 KV', zh: '2B 草稿模型，FP8 KV' },
  '27B dense NVFP4 + drafter, single GPU (TP=1)': { en: 'drafter, one GPU', zh: '草稿模型，單 GPU' },
  '27B dense NVFP4 + drafter, single GPU': { en: 'drafter, one GPU', zh: '草稿模型，單 GPU' },
  '27B dense NVFP4 + drafter, tensor-parallel 2 GPUs': { en: 'drafter, two GPUs', zh: '草稿模型，雙 GPU' },
  'first token after a full 120k prefill — the number a fresh session pays': { en: 'what a new session waits', zh: '新對話要等的時間' },
  'same request with the prefix cached — 40x apart from the cold row': { en: 'the same request, 40 times sooner', zh: '同一個請求，快 40 倍' },
  'single-stream baseline for the concurrency rows below': { zh: '單一請求的對照值' },
  'aggregate throughput scales ~7x from 1 to 20 streams without a drafter': { en: '7 times the total of one request', zh: '合計是單一請求的 7 倍' },
  "the drafter's 2.4x single-stream headline": { en: '2.4 times as fast with one request', zh: '單一請求時快 2.4 倍' },
  'same drafter at 16 streams: 6x SLOWER than no-drafter — KV-pool thrash, see findings': { en: 'with 16 requests, six times slower than without it', zh: '16 個請求時，比不開慢 6 倍' },
  'full 34-task agentic exam, mean of 2 runs': { en: 'mean of 2 runs', zh: '2 次平均' },
  'same exam on TWO GPUs is slower end-to-end (per-request sync tax) despite +31% bench decode': { en: 'slower, although token speed is 31% higher', zh: '反而較慢，雖然 token 速度高 31%' },
  'completion tokens / API time over a real agentic exam — the number an agent user lives': { en: 'over a whole exam', zh: '整份考試的平均' },
  'the 1.31x bench decode win nets out NEGATIVE once ~950 per-request syncs are paid': { en: 'about 950 requests each pay for keeping two GPUs in step', zh: '約 950 個請求，每個都要多付雙 GPU 同步的時間' },

  // The claims: numbers
  'recipe swap, weights A': { en: 'other recipe, weights A', zh: '換配方，權重 A' },
  '8/34 flip up, 0 down, p=0.0078': { en: '8 of 34 tasks better, 0 worse, p=0.0078', zh: '34 題中 8 題變好、0 題變差，p=0.0078' },
  'mixed recipe vs uniform W4A4, same abliterated weights': { en: 'mixed recipe against uniform W4A4, same modified weights', zh: '混合配方對統一 W4A4，同一組改過的權重' },
  'recipe swap, weights B': { en: 'other recipe, weights B', zh: '換配方，權重 B' },
  '6 up / 5 down, p=1.00': { en: '6 better, 5 worse, p=1.00', zh: '6 題變好、5 題變差，p=1.00' },
  'identical swap on stock weights — pure noise': { en: 'the same change on the original weights: only noise', zh: '同樣的改動用在原版權重：只是誤差' },
  'decode speed spread across recipes': { en: 'token speed across recipes', zh: '不同配方的 token 速度' },
  '44.4 to 68.5 tok/s (+54%)': { zh: '44.4 到 68.5 tok/s（+54%）' },
  'same model, no-spec decode, recipe is the variable': { en: 'same model, no speculative decoding, only the recipe differs', zh: '同一個模型、不開推測解碼，只差配方' },
  'task flip rate, unchanged config': { en: 'tasks that change result, nothing changed', zh: '什麼都沒改，結果卻變的題目' },
  '14.7-23.5% per rerun': { en: '14.7-23.5% on each new run', zh: '每次重跑 14.7-23.5%' },
  'three independent config pairs, n=2..6 each': { en: 'three setups, 2 to 6 runs each', zh: '三組設定，各跑 2 到 6 次' },
  'single-run comparison': { en: 'one run against one run', zh: '一次對一次' },
  'p=0.03 (looks significant)': { zh: 'p=0.03（看起來顯著）' },
  'best sample of one config vs worst of the other': { en: 'the best run of one against the worst of the other', zh: '一邊最好的一次，對另一邊最差的一次' },
  'same comparison with n=6 vs n=5': { en: 'the same two, 6 runs against 5', zh: '同樣兩個設定，6 次對 5 次' },
  'p=0.28 (null)': { en: 'p=0.28 (no difference)', zh: 'p=0.28（分不出差異）' },
  'Mann-Whitney exact; min attainable p was 0.004, so power was there': { en: 'exact Mann-Whitney test; it could have gone as low as 0.004', zh: '精確 Mann-Whitney 檢定；最低可以到 0.004' },
  'tasks stable across 11 runs': { en: 'tasks with the same result in 11 runs', zh: '11 次結果都一樣的題目' },
  '12 always-pass + 3 always-fail; the rest flip': { en: '12 always solved, 3 never; the rest vary', zh: '12 題每次都解出、3 題都沒解出，其餘會變' },
  'single-stream decode': { en: 'token speed, one request', zh: 'token 速度，單一請求' },
  'TP=2 1.31x faster': { en: 'two GPUs 1.31 times as fast', zh: '雙 GPU 快 1.31 倍' },
  '1024-tok generations, cache-hot': { en: '1024 tokens out, warm cache', zh: '輸出 1024 個 token，熱快取' },
  'full agentic exam API time': { en: 'time for the whole exam', zh: '整份考試的時間' },
  'TP=2 1.19x slower': { en: 'two GPUs 1.19 times as slow', zh: '雙 GPU 慢 1.19 倍' },
  '23.3 vs 27.7 min, degenerate run excluded': { en: '23.3 against 27.7 min, one broken run left out', zh: '23.3 對 27.7 分鐘，排除一次異常' },
  'per-request non-decode residual': { en: 'extra time per request', zh: '每個請求的額外時間' },
  '~0s (1 GPU) vs +0.21-0.36s (2 GPU)': { en: 'about 0 s (1 GPU), 0.21-0.36 s (2 GPUs)', zh: '約 0 秒（單 GPU），0.21-0.36 秒（雙 GPU）' },
  'elapsed minus completion/decode-rate, median per turn': { en: 'time not spent writing, median per turn', zh: '扣掉輸出的時間，每回合中位數' },
  'accuracy effect of TP': { en: 'effect on solved tasks', zh: '對解題數的影響' },
  'null (p=0.28, n=6 vs n=5)': { en: 'none (p=0.28, 6 runs against 5)', zh: '沒有（p=0.28，6 次對 5 次）' },
  'score distributions overlap entirely': { en: 'the scores overlap fully', zh: '分數完全重疊' },
  'throughput ratio, 1 stream': { en: 'speed, 1 request', zh: '速度，1 個請求' },
  '2.41x (drafter wins)': { en: '2.41 times', zh: '2.41 倍' },
  'hot cache, per-level warmed': { en: 'warm cache', zh: '熱快取' },
  'throughput ratio, 8 streams': { en: 'speed, 8 requests at once', zh: '速度，同時 8 個請求' },
  '1.65x': { en: '1.65 times', zh: '1.65 倍' },
  'still positive, already decaying': { en: 'still faster, but less so', zh: '還是較快，但已變少' },
  'throughput ratio, 16-20 streams': { en: 'speed, 16 and 20 requests', zh: '速度，16 與 20 個請求' },
  '0.17x / 0.15x (drafter loses 6x)': { en: '0.17 and 0.15 times', zh: '0.17 與 0.15 倍' },
  'KV pool thrash, not accept decay': { en: 'the cache runs over; the guesses are still good', zh: '快取裝不下了，不是猜得變差' },
  'KV pool cost of the drafter': { en: 'context memory taken by the drafter', zh: '草稿模型佔掉的上下文記憶體' },
  '1,034,466 -> 753,734 tokens at identical memory fraction': { en: 'room for 753,734 tokens instead of 1,034,466', zh: '從 1,034,466 個 token 變成 753,734 個' },
  'TTFT at 120k context': { en: 'first token, 120K context', zh: '第一個 token，120K 上下文' },
  '28.6s cold / 0.7s hot (40x)': { en: '28.6 s cold, 0.7 s warm', zh: '冷 28.6 秒，熱 0.7 秒' },
  'same server, same request': { zh: '同一台伺服器、同一個請求' },
  'TTFT at 30k context': { en: 'first token, 30K context', zh: '第一個 token，30K 上下文' },
  '3.6s cold / 0.18s hot': { en: '3.6 s cold, 0.18 s warm', zh: '冷 3.6 秒，熱 0.18 秒' },
  'cost of one cache-disabling option': { en: 'one option that turns the cache off', zh: '一個會關掉快取的選項' },
  'every request becomes the cold path': { en: 'every request is cold', zh: '每個請求都變成冷的' },
  'a KV-quant flag on this engine requires disabling prefix cache': { en: 'a KV quantization setting of this engine needs it', zh: '這個引擎的一個 KV 量化設定要求這樣' },

  // The claims: limits, conditions, how to check
  'n=34, single run per cell; shows the label is insufficient, not that one publisher is generally better.': { zh: '34 題、每組一次；只說明標籤不夠用，不代表某個發布者一律比較好。' },
  '2x RTX PRO 6000 (sm_120), SGLang, 27B dense model at NVFP4 from two publishers (mixed FP8-attention+NVFP4-MLP recipe vs uniform W4A4), temp 1.0, identical exam version': { zh: '2 張 RTX PRO 6000、SGLang、兩個發布者的 27B 稠密模型 NVFP4 版（注意力 FP8 加 MLP NVFP4 的混合配方，對統一 W4A4），溫度 1.0，同一版考題' },
  'Before comparing two quantized checkpoints, diff their quantization_config (method, format, per-group bit widths and layer coverage, ignore-list length). If any field differs, you are comparing recipes, not models.': { zh: '比較兩個量化檔之前，先比對它們的 quantization_config（方法、格式、各組位元數與涵蓋的層、忽略清單長度）。只要有一欄不同，比的就是配方，不是模型。' },
  'Flip rates are for temp 1.0 sampling on agentic multi-turn tasks; greedy decoding or single-turn tasks may sit lower.': { zh: '這是溫度 1.0、多回合程式任務的翻面率；貪婪解碼或單回合任務可能較低。' },
  'same weights, engine, sampling (temp 1.0), exam version and machine across reruns; agentic multi-turn coding tasks': { zh: '每次重跑的權重、引擎、取樣（溫度 1.0）、考題版本、機器都相同；多回合程式任務' },
  'Rerun any agentic benchmark twice with nothing changed and count per-task flips before trusting a between-model gap smaller than that flip count.': { zh: '什麼都不改，把同一份考試跑兩次，數有幾題結果不同。兩個模型的差距比這個數字小，就不要相信。' },
  'The per-request tax size is fabric- and stack-specific; the direction (bench and agent workloads disagreeing) is the transferable part.': { zh: '每個請求多付多少時間，要看硬體和軟體；能套用到別處的是方向：速度測試和程式任務的結果會相反。' },
  '2x RTX PRO 6000, PCIe Gen4 x8/x8, no NVLink; 27B dense NVFP4; same drafter and sampling both configs; ~950 requests per exam': { zh: '2 張 RTX PRO 6000、PCIe Gen4 x8/x8、沒有 NVLink；27B 稠密 NVFP4；兩組的草稿模型和取樣相同；每份考試約 950 個請求' },
  'Measure end-to-end wall on a many-short-requests workload, not tokens/second on one long generation; the two can rank configs in opposite orders.': { zh: '要量很多短請求從頭到尾花的時間，不要只量一次長輸出的每秒 token 數；兩種量法的排名可能相反。' },
  'One model family, one engine, one card; the crossover point moves with context length, KV dtype and memory split — the pool arithmetic is the transferable part, not the number 16.': { zh: '只有一個模型系列、一個引擎、一張卡；從快變慢的那一點，會隨上下文長度、KV 格式、記憶體分配改變。能套用的是記憶體的算法，不是 16 這個數字。' },
  'single RTX PRO 6000, SGLang, 27B dense NVFP4 + 2B drafter, 30k-token context per stream, fp8 KV, rotated prefixes (no shared-prefix cache inflation)': { zh: '1 張 RTX PRO 6000、SGLang、27B 稠密 NVFP4 加 2B 草稿模型、每個請求 30K 上下文、FP8 KV、每個請求的開頭都不同（不會因共用快取而變快）' },
  "Read the server's reported KV-pool size with the drafter on and off; divide your total concurrent context by it. When the working set nears the pool, the drafter's speedup is gone regardless of its accept rate.": { zh: '讀出伺服器在開、關草稿模型時的 KV 池大小，拿你同時要用的上下文總量去除。快裝滿時，不管猜得多準，加速都會消失。' },
  'Absolute TTFTs are hardware-specific; the cold/hot spread and its growth with depth are the transferable part.': { zh: '等待秒數看硬體；能套用的是冷熱之間的差距，以及它隨上下文變長而擴大。' },
  'RTX PRO 6000, SGLang, 27B dense NVFP4, measured at 30k and 120k context depths, cold = flushed prefix cache': { zh: 'RTX PRO 6000、SGLang、27B 稠密 NVFP4，在 30K 與 120K 上下文各量一次；冷 = 先清空快取' },
  'Ask any throughput claim two questions: at what context depth, and cold or cache-hot? If the answer is a few hundred tokens, the number describes a benchmark, not your workload.': { zh: '看到任何速度數字，先問兩件事：上下文多長？快取是冷還是熱？如果答案是幾百個 token，那個數字說的是測試，不是你的工作。' },
}

/** Chinese text in the feed is typed with half-width punctuation. */
const fullWidth = (text: string): string => text
  .replace(/([一-鿿　-〿”」）])\s*([,:;?!])\s*/g, (_, c: string, p: string) => c + '，：；？！'[',:;?!'.indexOf(p)])
  .replace(/([,])(?=[一-鿿])/g, '，')
  .replace(/\(([^()]*[一-鿿][^()]*)\)/g, '（$1）')
  .replace(/([一-鿿])\(([^()]*)\)/g, '$1（$2）')

/** `zh` is the feed's own Chinese text, when it has one. */
export function recordedText(en: string | null, lang: Lang, zh: string | null = null): string {
  const known = en === null ? undefined : TEXT[en]
  if (lang === 'zh') return known?.zh ?? (zh ? fullWidth(zh) : en ?? '')
  return known?.en ?? en ?? ''
}
