import { describe, expect, it } from 'vitest';
import { WorkoutAnalysis } from '../types/workout';
import { sanitizeAnalysisOutput, sanitizeDisplayText, sanitizeMarkdownLine } from './sanitize';

describe('sanitize utilities', () => {
  describe('sanitizeDisplayText', () => {
    it('strips HTML tags and script payloads', () => {
      const dirty = '<script>alert(1)</script><b>Жим лёжа</b> <img src=x onerror=alert(1)>';
      expect(sanitizeDisplayText(dirty)).toBe('alert(1)Жим лёжа');
    });

    it('removes markdown images and dangerous javascript/data/vbscript URLs', () => {
      expect(sanitizeDisplayText('![img](https://evil.test/x.png)Привет')).toBe('Привет');
      expect(sanitizeDisplayText('[клик](javascript:alert(1))')).toBe('клик');
      expect(sanitizeDisplayText('[x](DATA:text/html,<svg>)')).toBe('x');
      expect(sanitizeDisplayText('vbscript:msgbox(1) тест')).toBe('msgbox(1) тест');
    });

    it('strips control chars, collapses whitespace, and enforces maxLen', () => {
      const dirty = 'Строка\u0000\u0007   с   пробелами';
      expect(sanitizeDisplayText(dirty)).toBe('Строка с пробелами');
      expect(sanitizeDisplayText('абвгдеёжз', 5)).toBe('абвгд');
    });
  });

  describe('sanitizeMarkdownLine', () => {
    it('escapes pipe characters to protect markdown tables', () => {
      expect(sanitizeMarkdownLine('Жим | 60 кг | <b>ок</b>')).toBe('Жим \\| 60 кг \\| ок');
    });
  });

  describe('sanitizeAnalysisOutput', () => {
    it('sanitizes all fields and enforces array limits', () => {
      const raw: WorkoutAnalysis = {
        mode: 'ai',
        generatedAt: '2026-01-01T00:00:00.000Z',
        verdict: '<b>Отличная</b> тренировка',
        tonnageDeltaPct: 12,
        volumeSummary: '12 подходов <script>x</script>',
        statusNote: '<i>Заметка</i>',
        highlights: ['h1', '<b>h2</b>', 'h3', 'h4', 'h5'],
        tips: ['t1', '[bad](javascript:alert(1))', 't3'],
        plateaus: ['p1', 'p2', 'p3', 'p4'],
      };

      const clean = sanitizeAnalysisOutput(raw);
      expect(clean.verdict).toBe('Отличная тренировка');
      expect(clean.volumeSummary).toBe('12 подходов x');
      expect(clean.statusNote).toBe('Заметка');
      expect(clean.highlights).toEqual(['h1', 'h2', 'h3', 'h4']);
      expect(clean.tips).toEqual(['t1', 'bad']);
      expect(clean.plateaus).toEqual(['p1', 'p2', 'p3']);
    });
  });
});
