import { AppSettings, UserMemoryItem, WorkoutAnalysis, WorkoutSession } from "../types/workout";
import { runLocalAnalysis } from "./analyzer";
import { callServerAiProxy } from "./api";
import { sanitizeAnalysisOutput, sanitizeDisplayText } from "./sanitize";

type ChatMessage = {
	role: "system" | "user" | "assistant";
	content: string;
};

const DRAFT_FALLBACK_NOTE =
	"Модель вернула черновик/рассуждения — показан локальный разбор";

export function formatShortModelName(raw?: string): string {
	const value = (raw || "").trim();
	if (!value) return "LLM";

	// Take the last path segment (e.g. strip hf.co/user/...)
	const lastSegment = value.split("/").filter(Boolean).pop() || value;
	// Strip quantization or tag after ':' (e.g. :Q4_K_M or :latest)
	const [basePart, tagPart] = lastSegment.split(":");

	// Match common "<ModelName>-<Size>B" pattern (e.g. Qwen3-4B-Instruct-GGUF -> Qwen3 4B)
	const sizeMatch = basePart.match(/^([A-Za-z0-9.]+?)[-_ ](\d+(?:\.\d+)?[bB])(?:[-_].*)?$/);
	if (sizeMatch) {
		return `${sizeMatch[1]} ${sizeMatch[2].toUpperCase()}`;
	}

	// If tag is a size like "4b" or "8b" (e.g. qwen3.5:4b -> qwen3.5 4B)
	if (tagPart && /^\d+(?:\.\d+)?[bB]$/i.test(tagPart)) {
		return `${basePart} ${tagPart.toUpperCase()}`;
	}

	// Otherwise strip trailing -GGUF and truncate cleanly
	const cleaned = basePart.replace(/[-_]?gguf$/i, "").replace(/[-_]+/g, " ").trim();
	return cleaned.length > 22 ? `${cleaned.slice(0, 21)}…` : cleaned || "LLM";
}

function normalizeBaseUrl(url: string): string {
	const trimmed = url.trim();
	const mdMatch = trimmed.match(/^\[([^\]]+)\]\([^)]+\)$/);
	return (mdMatch ? mdMatch[1] : trimmed).trim().replace(/\/+$/, "");
}

function isValidHttpUrl(url: string): boolean {
	return /^https?:\/\//i.test(url);
}

function getOrigin(url: string): string | null {
	try {
		const parsed = new URL(url);
		return parsed.protocol === "http:" || parsed.protocol === "https:"
			? parsed.origin
			: null;
	} catch {
		return null;
	}
}

function resolveModelsEndpoint(baseUrl: string): string {
	if (baseUrl.endsWith("/models")) return baseUrl;
	return `${baseUrl}/models`;
}

function resolveChatCompletionsEndpoint(baseUrl: string): string {
	if (baseUrl.endsWith("/chat/completions")) return baseUrl;
	return `${baseUrl}/chat/completions`;
}

function getEffectiveApiKey(settings: AppSettings): string {
	const key = settings.aiApiKey.trim();
	if (key) return key;
	if (settings.aiProvider === "ollama" || settings.aiProvider === "lmstudio") {
		return "local";
	}
	return "";
}

function isLocalProvider(settings: AppSettings): boolean {
	return settings.aiProvider === "ollama" || settings.aiProvider === "lmstudio";
}

export function isAiConfigured(settings: AppSettings): boolean {
	const baseUrl = normalizeBaseUrl(settings.aiBaseUrl);
	if (!isValidHttpUrl(baseUrl)) return false;
	if (settings.aiProvider === "cloud") {
		return settings.aiApiKey.trim().length > 0;
	}
	return true;
}

export async function testAIConnection(
	settings: AppSettings,
): Promise<{ ok: boolean; message: string; hint?: string; models?: string[] }> {
	const baseUrl = normalizeBaseUrl(settings.aiBaseUrl);
	const origin = getOrigin(baseUrl);
	if (!isValidHttpUrl(baseUrl) || !origin) {
		return {
			ok: false,
			message: "Укажите корректный Base URL (http:// или https://).",
		};
	}

	const apiKey = getEffectiveApiKey(settings);
	if (settings.aiProvider === "cloud" && !apiKey) {
		return { ok: false, message: "Для облачного API требуется API-ключ." };
	}

	try {
		if (settings.aiProvider === "ollama") {
			try {
				const tagsRes = await fetch(`${origin}/api/tags`, {
					method: "GET",
					signal: AbortSignal.timeout(8000),
				});
				if (tagsRes.ok) {
					const tagsData = (await tagsRes.json().catch(() => null)) as {
						models?: Array<{ name?: string }>;
					} | null;
					const models = (tagsData?.models ?? [])
						.map((item) => item.name?.trim())
						.filter((name): name is string => Boolean(name));
					return {
						ok: true,
						models,
						message:
							models.length > 0
								? `Соединение установлено. Доступно моделей: ${models.length}.`
								: "Соединение установлено.",
					};
				}
			} catch {
				// fall back to /models below
			}
		}

		const res = await fetch(resolveModelsEndpoint(baseUrl), {
			method: "GET",
			headers: {
				Authorization: `Bearer ${apiKey}`,
			},
			signal: AbortSignal.timeout(8000),
		});

		if (!res.ok) {
			return {
				ok: false,
				message: `Сервер ответил статусом ${res.status}. Проверьте URL и ключ.`,
			};
		}

		const data = (await res.json().catch(() => null)) as {
			data?: Array<{ id?: string }>;
		} | null;

		const models = (data?.data ?? [])
			.map((item) => item.id?.trim())
			.filter((id): id is string => Boolean(id));

		return {
			ok: true,
			models,
			message:
				models.length > 0
					? `Соединение установлено. Доступно моделей: ${models.length}.`
					: "Соединение установлено.",
		};
	} catch {
		return {
			ok: false,
			message: "Не удалось подключиться (сеть, таймаут или CORS).",
			hint: isLocalProvider(settings)
				? 'Проверьте, что локальный сервер запущен и включён CORS: для Ollama задайте OLLAMA_ORIGINS="*", для LM Studio включите CORS в настройках Local Server.'
				: "Проверьте доступность Base URL и настройки CORS на стороне провайдера.",
		};
	}
}

function compactSessionSummary(session: WorkoutSession) {
	return {
		date: (session.finishedAt || session.startedAt).slice(0, 10),
		title: session.title,
		tonnageKg: session.totalTonnage,
		sets: session.totalSets,
		exercises: session.exercises
			.map((ex) => {
				const done = ex.sets.filter((s) => s.completed);
				if (done.length === 0) return null;
				return {
					name: ex.name,
					group: ex.muscleGroup,
					sets: done.map((s) => `${s.weight}x${s.reps}`).join(", "),
				};
			})
			.filter(Boolean),
	};
}

function mergeSystemIntoUser(messages: ChatMessage[]): ChatMessage[] {
	const systemText = messages
		.filter((m) => m.role === "system")
		.map((m) => m.content.trim())
		.filter(Boolean)
		.join("\n\n");

	const rest = messages.filter((m) => m.role !== "system");
	if (!systemText) return rest;

	const firstUserIdx = rest.findIndex((m) => m.role === "user");
	if (firstUserIdx === -1) {
		return [{ role: "user", content: systemText }, ...rest];
	}

	return rest.map((m, idx) =>
		idx === firstUserIdx
			? { ...m, content: `${systemText}\n\n${m.content}` }
			: m,
	);
}

export function stripThinkBlocks(text: string): string {
	return text
		.replace(/<think>[\s\S]*?<\/think>/gi, "")
		.replace(/<think>[\s\S]*$/gi, "")
		.trim();
}

export function extractJsonObjectWithVerdict(
	text: string,
): Record<string, unknown> | null {
	if (!text) return null;
	const cleaned = text.replace(/```json/gi, "```");
	const candidates: string[] = [];

	// Try balanced brace scanning so we don't accidentally merge stray braces in reasoning
	let depth = 0;
	let start = -1;
	let inString = false;
	let escaped = false;

	for (let i = 0; i < cleaned.length; i++) {
		const ch = cleaned[i];
		if (inString) {
			if (escaped) {
				escaped = false;
			} else if (ch === "\\") {
				escaped = true;
			} else if (ch === '"') {
				inString = false;
			}
			continue;
		}

		if (ch === '"') {
			inString = true;
		} else if (ch === "{") {
			if (depth === 0) start = i;
			depth++;
		} else if (ch === "}") {
			if (depth > 0) {
				depth--;
				if (depth === 0 && start !== -1) {
					candidates.push(cleaned.slice(start, i + 1));
					start = -1;
				}
			}
		}
	}

	// Prefer the last valid JSON object containing "verdict" (final answer usually appears last)
	for (let i = candidates.length - 1; i >= 0; i--) {
		const raw = candidates[i];
		if (!raw.includes('"verdict"')) continue;
		try {
			const parsed = JSON.parse(raw);
			if (
				parsed &&
				typeof parsed === "object" &&
				!Array.isArray(parsed) &&
				"verdict" in parsed
			) {
				return parsed as Record<string, unknown>;
			}
		} catch {
			// keep searching
		}
	}

	return null;
}

const SCHEMA_JUNK_PATTERNS: RegExp[] = [
	/1\s*(short|коротк)/i,
	/2[-–]3\s*(fact|факт|конкретн)/i,
	/1[-–]2\s*(tip|совет|прост)/i,
	/analyze the data/i,
	/thinking process/i,
	/step\s*\d+\s*:/i,
	/let'?s analyze/i,
	/output format/i,
	/json\s*(object|format|schema)/i,
	/кратко:\s*сколько подходов/i,
	/что стоит на месте или пустой массив/i,
	/живая фраза итога/i,
	/пустой массив/i,
];

export function isValidRussianCoachLine(value: unknown): value is string {
	if (typeof value !== "string") return false;
	const text = value.replace(/\s+/g, " ").trim();
	if (text.length < 4 || text.length > 260) return false;

	for (const pat of SCHEMA_JUNK_PATTERNS) {
		if (pat.test(text)) return false;
	}

	const cyrillicCount = (text.match(/[а-яё]/gi) || []).length;
	const latinCount = (text.match(/[a-z]/gi) || []).length;

	// Must actually contain Russian text and not be an English draft
	if (cyrillicCount < 4) return false;
	if (latinCount > cyrillicCount * 1.2) return false;

	return true;
}

export function sanitizeStringList(value: unknown, limit: number): string[] {
	if (!Array.isArray(value)) return [];
	const out: string[] = [];
	for (const item of value) {
		if (isValidRussianCoachLine(item)) {
			out.push(item.replace(/\s+/g, " ").trim());
			if (out.length >= limit) break;
		}
	}
	return out;
}

interface CompletionResult {
	content: string;
	reasoning: string;
}

async function requestOllamaChat(
	origin: string,
	model: string,
	messages: ChatMessage[],
	options: { numPredict: number; disableThinkingHint: boolean },
): Promise<CompletionResult> {
	const requestBody: Record<string, unknown> = {
		model,
		messages,
		stream: false,
		options: {
			temperature: 0.35,
			num_predict: options.numPredict,
		},
	};

	if (options.disableThinkingHint) {
		requestBody.think = false;
	}

	const response = await fetch(`${origin}/api/chat`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify(requestBody),
		signal: AbortSignal.timeout(45000),
	});

	if (!response.ok) {
		const errText = await response.text().catch(() => "");
		throw new Error(
			`Ошибка Ollama API (${response.status})${errText ? `: ${errText.slice(0, 180)}` : ""}`,
		);
	}

	const json = (await response.json()) as {
		message?: {
			content?: string;
			thinking?: string;
		};
	};

	return {
		content: stripThinkBlocks(json.message?.content || ""),
		reasoning: (json.message?.thinking || "").trim(),
	};
}

async function requestCompletion(
	endpoint: string,
	apiKey: string,
	model: string,
	messages: ChatMessage[],
	options: { maxTokens: number; disableThinkingHint: boolean },
): Promise<CompletionResult> {
	const requestBody: Record<string, unknown> = {
		model,
		temperature: 0.35,
		max_tokens: options.maxTokens,
		messages,
	};

	if (options.disableThinkingHint) {
		requestBody.think = false;
		requestBody.chat_template_kwargs = { enable_thinking: false };
	}

	const response = await fetch(endpoint, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify(requestBody),
		signal: AbortSignal.timeout(45000),
	});

	if (!response.ok) {
		const errText = await response.text().catch(() => "");
		throw new Error(
			`Ошибка LLM API (${response.status})${errText ? `: ${errText.slice(0, 180)}` : ""}`,
		);
	}

	const json = (await response.json()) as {
		choices?: Array<{
			message?: {
				content?: string;
				reasoning?: string;
				reasoning_content?: string;
			};
		}>;
	};

	const msg = json.choices?.[0]?.message;
	return {
		content: stripThinkBlocks(msg?.content || ""),
		reasoning: (msg?.reasoning || msg?.reasoning_content || "").trim(),
	};
}

function shouldRetryLocalRequest(err: unknown): boolean {
	const message =
		err instanceof Error
			? err.message.toLowerCase()
			: String(err).toLowerCase();
	return (
		message.includes("system message must be at the beginning") ||
		message.includes("jinja") ||
		message.includes("think") ||
		message.includes("chat_template_kwargs") ||
		message.includes("(400)") ||
		message.includes("(422)") ||
		message.includes("(500)")
	);
}

function buildValidatedAnalysis(
	parsed: Record<string, unknown>,
	localBaseline: WorkoutAnalysis,
	model: string,
): WorkoutAnalysis | null {
	const verdict = isValidRussianCoachLine(parsed.verdict)
		? parsed.verdict.trim()
		: null;
	const volumeSummary = isValidRussianCoachLine(parsed.volumeSummary)
		? parsed.volumeSummary.trim()
		: null;
	const highlights = sanitizeStringList(parsed.highlights, 4);
	const tips = sanitizeStringList(parsed.tips, 2);
	const plateaus = sanitizeStringList(parsed.plateaus, 3);

	// Require at least a valid Russian verdict AND at least one valid Russian insight/tip
	if (!verdict || (highlights.length === 0 && tips.length === 0)) {
		return null;
	}

	return sanitizeAnalysisOutput({
		mode: "ai",
		modelName: model,
		generatedAt: new Date().toISOString(),
		verdict,
		tonnageDeltaPct: localBaseline.tonnageDeltaPct,
		volumeSummary: volumeSummary || localBaseline.volumeSummary,
		highlights: highlights.length > 0 ? highlights : localBaseline.highlights,
		tips: tips.length > 0 ? tips : localBaseline.tips,
		plateaus,
	});
}

function extractValidatedFromCompletion(
	res: CompletionResult,
	localBaseline: WorkoutAnalysis,
	model: string,
): WorkoutAnalysis | null {
	// 1. Check cleaned message.content first
	if (res.content) {
		const fromContent = extractJsonObjectWithVerdict(res.content);
		if (fromContent) {
			const validated = buildValidatedAnalysis(
				fromContent,
				localBaseline,
				model,
			);
			if (validated) return validated;
		}
	}

	// 2. If content was empty (or had no valid JSON), check reasoning ONLY for a valid JSON object with "verdict"
	if (!res.content && res.reasoning) {
		const fromReasoning = extractJsonObjectWithVerdict(res.reasoning);
		if (fromReasoning) {
			const validated = buildValidatedAnalysis(
				fromReasoning,
				localBaseline,
				model,
			);
			if (validated) return validated;
		}
	}

	return null;
}

export async function runAIAnalysis(
	current: WorkoutSession,
	history: WorkoutSession[],
	settings: AppSettings,
	options?: { memoryItems?: UserMemoryItem[]; useServerProxy?: boolean },
): Promise<WorkoutAnalysis> {
	const localBaseline = runLocalAnalysis(current, history);
	const baseUrl = normalizeBaseUrl(settings.aiBaseUrl);
	const apiKey = getEffectiveApiKey(settings);
	const useProxy = Boolean(options?.useServerProxy && settings.aiProvider === "cloud");

	if (!useProxy && (!isValidHttpUrl(baseUrl) || !apiKey)) {
		return localBaseline;
	}

	const recent = history.filter((s) => s.id !== current.id).slice(0, 4);
	const safeMemory = (options?.memoryItems ?? [])
		.slice(0, 12)
		.map((m) => `[${m.category}] ${sanitizeDisplayText(m.content, 160)}`)
		.filter(Boolean);
	const payload = {
		current: compactSessionSummary(current),
		recentHistory: recent.map(compactSessionSummary),
		...(safeMemory.length > 0 ? { userMemory: safeMemory } : {}),
	};

	const systemPrompt = [
		"Ты адекватный тренер и напарник по залу. Отвечай на русском языке, на «ты», коротко и по делу.",
		"Без учебникового жаргона («прогрессивная перегрузка», «зона гипертрофии», «рабочие показатели») и без пафосной мотивации.",
		"Сравни сегодняшнюю тренировку с прошлыми: что пошло вверх, что стоит на месте и что сделать в следующий раз.",
		"Верни строго один JSON-объект с ключами: verdict (строка), volumeSummary (строка), highlights (массив из 2-3 строк), tips (массив из 1-2 строк), plateaus (массив строк или []).",
		"Не пиши ничего кроме JSON и не копируй описание полей.",
	].join("\n");

	const userPrompt = `Разбери тренировку и сравни с историей:\n${JSON.stringify(payload)}`;

	const origin = getOrigin(baseUrl);
	const endpoint = resolveChatCompletionsEndpoint(baseUrl);
	const model =
		settings.aiModel.trim() || (settings.aiProvider === "cloud" ? "gpt-4o-mini" : "local-model");

	const initialMessages: ChatMessage[] = [
		{ role: "system", content: systemPrompt },
		{ role: "user", content: userPrompt },
	];

	let completion: CompletionResult;

	if (useProxy) {
		const proxyRes = await callServerAiProxy({
			provider: settings.aiProvider,
			baseUrl,
			model,
			messages: initialMessages,
		});
		const msg = proxyRes.choices?.[0]?.message;
		completion = {
			content: stripThinkBlocks(msg?.content || proxyRes.message?.content || ""),
			reasoning: (msg?.reasoning || msg?.reasoning_content || proxyRes.message?.thinking || "").trim(),
		};
	} else if (settings.aiProvider === "ollama" && origin) {
		try {
			completion = await requestOllamaChat(origin, model, initialMessages, {
				numPredict: 900,
				disableThinkingHint: true,
			});

			const firstValid = extractValidatedFromCompletion(
				completion,
				localBaseline,
				model,
			);
			if (firstValid) return firstValid;

			// One retry merging system into user if output was empty/draft
			completion = await requestOllamaChat(
				origin,
				model,
				mergeSystemIntoUser(initialMessages),
				{ numPredict: 900, disableThinkingHint: true },
			);
		} catch (err) {
			if (!shouldRetryLocalRequest(err)) {
				throw err;
			}
			const rejectThink =
				err instanceof Error && err.message.toLowerCase().includes("think");
			completion = await requestOllamaChat(
				origin,
				model,
				mergeSystemIntoUser(initialMessages),
				{ numPredict: 900, disableThinkingHint: !rejectThink },
			);
		}
	} else if (settings.aiProvider === "lmstudio") {
		try {
			// Attempt 1: standard messages + best-effort thinking disable hint
			completion = await requestCompletion(
				endpoint,
				apiKey,
				model,
				initialMessages,
				{
					maxTokens: 900,
					disableThinkingHint: true,
				},
			);

			const firstValid = extractValidatedFromCompletion(
				completion,
				localBaseline,
				model,
			);
			if (firstValid) return firstValid;

			// Attempt 2: merge system into user with larger token budget if output was empty/draft
			completion = await requestCompletion(
				endpoint,
				apiKey,
				model,
				mergeSystemIntoUser(initialMessages),
				{ maxTokens: 1600, disableThinkingHint: true },
			);
		} catch (err) {
			if (!shouldRetryLocalRequest(err)) {
				throw err;
			}
			// Fallback retry without system role and without thinking hints (in case server rejected them)
			completion = await requestCompletion(
				endpoint,
				apiKey,
				model,
				mergeSystemIntoUser(initialMessages),
				{ maxTokens: 1600, disableThinkingHint: false },
			);
		}
	} else {
		completion = await requestCompletion(
			endpoint,
			apiKey,
			model,
			initialMessages,
			{
				maxTokens: 900,
				disableThinkingHint: false,
			},
		);
	}

	const validated = extractValidatedFromCompletion(
		completion,
		localBaseline,
		model,
	);
	if (validated) {
		return validated;
	}

	// Clean fallback to deterministic local analyzer with honest status note
	return {
		...localBaseline,
		statusNote: DRAFT_FALLBACK_NOTE,
	};
}
