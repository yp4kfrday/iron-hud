import { AppSettings, WorkoutSession } from '../types/workout';
import { sanitizeMarkdownLine } from './sanitize';
import { formatDuration } from './xp';

export function formatRussianDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatIsoDate(iso: string): string {
  return iso.slice(0, 10);
}

export function buildMarkdownReport(session: WorkoutSession): string {
  const dateIso = formatIsoDate(session.finishedAt || session.startedAt);
  const dateRu = formatRussianDate(session.finishedAt || session.startedAt);

  const lines: string[] = [
    '---',
    `date: ${dateIso}`,
    `workout: "${session.title}"`,
    `duration_sec: ${session.durationSec}`,
    `tonnage_kg: ${session.totalTonnage}`,
    `sets: ${session.totalSets}`,
    `xp: ${session.xpEarned}`,
    'tags: [тренировка, iron-hud]',
    '---',
    '',
    `# ${session.title} — ${dateRu}`,
    '',
    `- **Длительность:** ${formatDuration(session.durationSec)}`,
    `- **Тоннаж:** ${session.totalTonnage.toLocaleString('ru-RU')} кг`,
    `- **Рабочих подходов:** ${session.totalSets}`,
    `- **Получено XP:** +${session.xpEarned} XP`,
    '',
    '## Упражнения',
    '',
    '| Упражнение | Группа | Подходы (вес × повт.) | Тоннаж |',
    '| --- | --- | --- | --- |',
  ];

  for (const ex of session.exercises) {
    const done = ex.sets.filter((s) => s.completed);
    if (done.length === 0) continue;
    const setsText = done
      .map((s) => (s.weight > 0 ? `${s.weight}×${s.reps}` : `б/в×${s.reps}`))
      .join(', ');
    const exTonnage = Math.round(done.reduce((sum, s) => sum + s.weight * s.reps, 0));
    lines.push(`| ${ex.name} | ${ex.muscleGroup} | ${setsText} | ${exTonnage} кг |`);
  }

  if (session.analysis) {
    lines.push('', '## Анализ тренировки', '');
    lines.push(
      `> **Вердикт (${session.analysis.mode === 'ai' ? `ИИ: ${sanitizeMarkdownLine(session.analysis.modelName || 'LLM', 60)}` : 'Локальный анализ'}):** ${sanitizeMarkdownLine(session.analysis.verdict)}`
    );
    lines.push('', `- **Объём:** ${sanitizeMarkdownLine(session.analysis.volumeSummary)}`);
    if (session.analysis.tonnageDeltaPct !== null) {
      const sign = session.analysis.tonnageDeltaPct >= 0 ? '+' : '';
      lines.push(`- **Дельта тоннажа:** ${sign}${session.analysis.tonnageDeltaPct}%`);
    }
    if (session.analysis.highlights.length > 0) {
      lines.push('', '### Ключевые наблюдения');
      for (const h of session.analysis.highlights) {
        lines.push(`- ${sanitizeMarkdownLine(h)}`);
      }
    }
    if (session.analysis.plateaus.length > 0) {
      lines.push('', '### Плато');
      for (const p of session.analysis.plateaus) {
        lines.push(`- ${sanitizeMarkdownLine(p)}`);
      }
    }
    if (session.analysis.tips.length > 0) {
      lines.push('', '### Рекомендации на следующую сессию');
      for (const tip of session.analysis.tips) {
        lines.push(`- ${sanitizeMarkdownLine(tip)}`);
      }
    }
  }

  return lines.join('\n');
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch {
      return false;
    }
  }
}

export function downloadTextFile(content: string, filename: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildObsidianUri(session: WorkoutSession, settings: AppSettings): string {
  const dateIso = formatIsoDate(session.finishedAt || session.startedAt);
  const safeTitle = `${dateIso} ${session.title}`.replace(/[\\/:*?"<>|]/g, '-');
  const folder = settings.obsidianFolder.trim().replace(/^\/+|\/+$/g, '');
  const filePath = folder ? `${folder}/${safeTitle}` : safeTitle;
  const content = buildMarkdownReport(session);

  const params = new URLSearchParams();
  if (settings.obsidianVault.trim()) {
    params.set('vault', settings.obsidianVault.trim());
  }
  params.set('file', filePath);
  params.set('content', content);

  return `obsidian://new?${params.toString()}`;
}
