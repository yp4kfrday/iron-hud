import { WorkoutAnalysis } from '../types/workout';

/**
 * Strips raw HTML tags, dangerous URI schemes (javascript:, data:text/html, vbscript:),
 * control characters, and Markdown link/image injection payloads from untrusted LLM or user strings.
 */
export function sanitizeDisplayText(raw: string, maxLen = 400): string {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\(\s*(?:javascript|data|vbscript):(?:[^()]|\([^)]*\))*\)/gi, '$1')
    .replace(/(?:javascript|vbscript):/gi, '')
    .replace(/data:text\/html/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Sanitizes Markdown cell/line text before exporting to .md/.txt or Obsidian URI.
 */
export function sanitizeMarkdownLine(raw: string, maxLen = 400): string {
  return sanitizeDisplayText(raw, maxLen).replace(/\|/g, '\\|');
}

export function sanitizeAnalysisOutput(analysis: WorkoutAnalysis): WorkoutAnalysis {
  return {
    ...analysis,
    verdict: sanitizeDisplayText(analysis.verdict, 260),
    volumeSummary: sanitizeDisplayText(analysis.volumeSummary, 200),
    statusNote: analysis.statusNote ? sanitizeDisplayText(analysis.statusNote, 180) : undefined,
    highlights: analysis.highlights
      .map((h) => sanitizeDisplayText(h, 240))
      .filter(Boolean)
      .slice(0, 4),
    tips: analysis.tips
      .map((tip) => sanitizeDisplayText(tip, 240))
      .filter(Boolean)
      .slice(0, 2),
    plateaus: analysis.plateaus
      .map((p) => sanitizeDisplayText(p, 240))
      .filter(Boolean)
      .slice(0, 3),
  };
}
