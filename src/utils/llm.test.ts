import { describe, expect, it } from 'vitest';
import {
  extractJsonObjectWithVerdict,
  formatShortModelName,
  isValidRussianCoachLine,
  sanitizeStringList,
  stripThinkBlocks,
} from './llm';

describe('llm parsing & validation helpers', () => {
  describe('stripThinkBlocks', () => {
    it('removes closed and unclosed <think> blocks', () => {
      expect(stripThinkBlocks('<think>internal reasoning</think>{"verdict":"Норм"}')).toBe(
        '{"verdict":"Норм"}'
      );
      expect(stripThinkBlocks('Ответ <think>cut off mid-thought')).toBe('Ответ');
    });
  });

  describe('extractJsonObjectWithVerdict', () => {
    it('extracts JSON wrapped in markdown fences and prefers the last object with verdict', () => {
      const raw = [
        'Draft: {"foo": "bar"}',
        'Early: {"verdict": "черновик"}',
        '```json',
        '{"verdict": "Хорошая тренировка, веса пошли вверх.", "highlights": ["Жим вырос на 2.5 кг"]}',
        '```',
      ].join('\n');

      const parsed = extractJsonObjectWithVerdict(raw);
      expect(parsed).not.toBeNull();
      expect(parsed?.verdict).toBe('Хорошая тренировка, веса пошли вверх.');
    });

    it('returns null when no valid JSON object with verdict exists', () => {
      expect(extractJsonObjectWithVerdict('Just plain text without json')).toBeNull();
      expect(extractJsonObjectWithVerdict('{"foo": 123}')).toBeNull();
      expect(extractJsonObjectWithVerdict('{"verdict": broken}')).toBeNull();
    });
  });

  describe('isValidRussianCoachLine & sanitizeStringList', () => {
    it('accepts natural Russian coaching lines', () => {
      expect(isValidRussianCoachLine('Норм поработал, жим вырос на 2.5 кг.')).toBe(true);
      expect(isValidRussianCoachLine('Добавь +1 повтор в последнем подходе тяги.')).toBe(true);
    });

    it('rejects English drafts, reasoning headers, and prompt schema placeholders', () => {
      expect(isValidRussianCoachLine('Thinking Process: Step 1: Analyze the Data')).toBe(false);
      expect(isValidRussianCoachLine('1 short live phrase')).toBe(false);
      expect(isValidRussianCoachLine('2-3 facts up/down')).toBe(false);
      expect(isValidRussianCoachLine('что стоит на месте или пустой массив')).toBe(false);
      expect(isValidRussianCoachLine('Good workout overall, keep pushing!')).toBe(false);
      expect(isValidRussianCoachLine('ок')).toBe(false);
    });

    it('filters junk from arrays and enforces item limit', () => {
      const cleaned = sanitizeStringList(
        [
          'Step 1: Analyze the Data',
          'Жим лёжа вырос до 70 кг на 8 повторов.',
          'Хороший объём по спине без просадки.',
          'Третья строка, которая не должна попасть при лимите 2.',
        ],
        2
      );
      expect(cleaned).toEqual([
        'Жим лёжа вырос до 70 кг на 8 повторов.',
        'Хороший объём по спине без просадки.',
      ]);
    });
  });

  describe('formatShortModelName', () => {
    it('shortens long HuggingFace/GGUF and Ollama model IDs cleanly', () => {
      expect(formatShortModelName('hf.co/user/Qwen3-4B-Instruct-GGUF:Q4_K_M')).toBe('Qwen3 4B');
      expect(formatShortModelName('qwen3:8b')).toBe('qwen3 8B');
      expect(formatShortModelName('gpt-4o-mini')).toBe('gpt 4o mini');
      expect(formatShortModelName('')).toBe('LLM');
    });
  });
});
