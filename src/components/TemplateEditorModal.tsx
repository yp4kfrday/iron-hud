import { useState } from 'react';
import { ClipboardPaste, Plus, Trash2, X } from 'lucide-react';
import { MUSCLE_GROUPS, QUICK_EXERCISES, TEMPLATE_EXERCISE_SUGGESTIONS } from '../data/presets';
import {
  CustomTemplateExercise,
  CustomWorkoutTemplate,
  Language,
  MuscleGroup,
} from '../types/workout';
import { getMuscleGroupLabel } from '../utils/i18n';
import { parseTemplateExercisesFromText } from '../utils/storage';

interface TemplateEditorModalProps {
  lang: Language;
  initial?: CustomWorkoutTemplate | null;
  isEditingExisting: boolean;
  onSave: (template: CustomWorkoutTemplate) => void;
  onDelete?: (templateId: string) => void;
  onClose: () => void;
}

export function TemplateEditorModal({
  lang,
  initial,
  isEditingExisting,
  onSave,
  onDelete,
  onClose,
}: TemplateEditorModalProps) {
  const [name, setName] = useState(initial?.name || '');
  const [exercises, setExercises] = useState<CustomTemplateExercise[]>(
    initial?.exercises ? initial.exercises.map((e) => ({ ...e })) : []
  );
  const [newExName, setNewExName] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<MuscleGroup | 'all'>('all');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const filteredSuggestions =
    selectedGroup === 'all'
      ? QUICK_EXERCISES.slice(0, 6)
      : TEMPLATE_EXERCISE_SUGGESTIONS.filter((item) => item.muscleGroup === selectedGroup).slice(0, 6);

  const customExerciseGroup: MuscleGroup = selectedGroup === 'all' ? 'всё тело' : selectedGroup;

  const handleParsePaste = () => {
    const parsed = parseTemplateExercisesFromText(pasteText);
    if (parsed.length === 0) return;
    setExercises((prev) => [...prev, ...parsed]);
    setPasteText('');
    setShowPasteBox(false);
  };

  const addExercise = (exName: string, muscleGroup: MuscleGroup) => {
    const trimmed = exName.trim();
    if (!trimmed) return;
    setExercises((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: trimmed,
        muscleGroup,
        defaultSets: 3,
        defaultWeight: 0,
        defaultReps: 10,
      },
    ]);
    setNewExName('');
  };

  const updateExercise = (
    id: string,
    field: 'defaultSets' | 'defaultWeight' | 'defaultReps',
    raw: string
  ) => {
    const num = Math.max(0, Number(raw.replace(',', '.')) || 0);
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === id
          ? {
              ...ex,
              [field]: field === 'defaultSets' ? Math.max(1, Math.min(20, Math.round(num))) : num,
            }
          : ex
      )
    );
  };

  const removeExercise = (id: string) => {
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || exercises.length === 0) return;
    const now = new Date().toISOString();
    onSave({
      id: isEditingExisting && initial ? initial.id : crypto.randomUUID(),
      name: trimmedName,
      exercises,
      createdAt: isEditingExisting && initial ? initial.createdAt : now,
      updatedAt: now,
    });
  };

  return (
    <div className="fixed inset-0 z-50 hud-backdrop backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="hud-surface-elevated rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b hud-border">
          <h3 className="font-mono text-xs font-bold uppercase tracking-widest hud-text">
            {isEditingExisting
              ? lang === 'en'
                ? 'EDIT TEMPLATE'
                : 'РЕДАКТИРОВАТЬ ШАБЛОН'
              : lang === 'en'
                ? 'NEW TEMPLATE'
                : 'НОВЫЙ ШАБЛОН'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary w-8 h-8 rounded-lg flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Template Name */}
        <div className="space-y-1">
          <label className="block font-mono text-[10px] uppercase hud-text-muted">
            {lang === 'en' ? 'Template name' : 'Название шаблона'}
          </label>
          <input
            type="text"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === 'en' ? 'e.g. Upper A' : 'Напр.: Верх А / Грудь + Спина'}
            className="hud-input w-full h-10 rounded-xl px-3 text-sm font-normal placeholder:text-xs placeholder:font-normal"
          />
        </div>

        {/* Exercise List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase hud-text-muted">
              {lang === 'en' ? 'Exercises' : 'Упражнения'} ({exercises.length})
            </span>
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="font-mono text-[10px] font-bold uppercase hud-text-secondary hover:hud-text flex items-center gap-1"
            >
              <ClipboardPaste className="w-3 h-3" />
              {lang === 'en' ? 'Paste text' : 'Из текста'}
            </button>
          </div>

          {showPasteBox && (
            <div className="rounded-xl hud-surface p-2.5 space-y-2">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  lang === 'en'
                    ? 'Bench press — 4x8 60kg\nPull-ups — 3x10\nSquats — 4x6 @ 80'
                    : 'Жим лёжа — 4x8 60кг\nПодтягивания — 3x10\nПриседания — 4x6 @ 80'
                }
                className="hud-input w-full rounded-lg p-2.5 text-xs font-mono leading-relaxed"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(false)}
                  className="btn-secondary h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase"
                >
                  {lang === 'en' ? 'Cancel' : 'Отмена'}
                </button>
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={handleParsePaste}
                  className="btn-primary h-8 px-3 rounded-lg font-mono text-[10px] font-bold uppercase"
                >
                  {lang === 'en' ? 'Parse lines' : 'Разобрать'}
                </button>
              </div>
            </div>
          )}

          {exercises.length > 0 && (
            <div className="space-y-1.5">
              {exercises.map((ex, idx) => (
                <div key={ex.id} className="rounded-xl hud-subtle p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold hud-text truncate">
                      <span className="font-mono hud-text-muted mr-1.5">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {ex.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExercise(ex.id)}
                      className="hud-text-muted hover:hud-text p-0.5 shrink-0"
                      aria-label="Remove exercise"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 font-mono">
                    <label className="space-y-0.5">
                      <span className="block text-[9px] uppercase hud-text-muted">
                        {lang === 'en' ? 'Sets' : 'Подх.'}
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={20}
                        value={ex.defaultSets}
                        onChange={(e) => updateExercise(ex.id, 'defaultSets', e.target.value)}
                        className="hud-input w-full h-8 rounded-lg px-2 text-center text-xs font-bold tabular-nums"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[9px] uppercase hud-text-muted">
                        {lang === 'en' ? 'Weight (kg)' : 'Вес (кг)'}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min={0}
                        value={ex.defaultWeight === 0 ? '' : ex.defaultWeight}
                        placeholder="0"
                        onChange={(e) => updateExercise(ex.id, 'defaultWeight', e.target.value)}
                        className="hud-input w-full h-8 rounded-lg px-2 text-center text-xs font-bold tabular-nums"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="block text-[9px] uppercase hud-text-muted">
                        {lang === 'en' ? 'Reps' : 'Повт.'}
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={ex.defaultReps}
                        onChange={(e) => updateExercise(ex.id, 'defaultReps', e.target.value)}
                        className="hud-input w-full h-8 rounded-lg px-2 text-center text-xs font-bold tabular-nums"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add Exercise Inline */}
          <div className="rounded-xl hud-surface p-2.5 space-y-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newExName}
                onChange={(e) => setNewExName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addExercise(newExName, customExerciseGroup);
                  }
                }}
                placeholder={lang === 'en' ? 'Add exercise...' : 'Добавить упражнение...'}
                className="hud-input flex-1 h-9 rounded-lg px-2.5 text-xs"
              />
              <button
                type="button"
                disabled={!newExName.trim()}
                onClick={() => addExercise(newExName, customExerciseGroup)}
                className="btn-secondary h-9 px-2.5 rounded-lg flex items-center justify-center shrink-0"
                aria-label="Add exercise"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-nowrap gap-1 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedGroup('all')}
                className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-md font-mono text-[9px] uppercase font-bold ${
                  selectedGroup === 'all' ? 'hud-pill-active' : 'hud-pill'
                }`}
              >
                {lang === 'en' ? 'All' : 'Все'}
              </button>
              {MUSCLE_GROUPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGroup(g)}
                  className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-md font-mono text-[9px] uppercase font-bold ${
                    selectedGroup === g ? 'hud-pill-active' : 'hud-pill'
                  }`}
                >
                  {getMuscleGroupLabel(g, lang)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1 pt-1 border-t hud-border">
              {filteredSuggestions.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => addExercise(item.name, item.muscleGroup)}
                  className="hud-pill px-2 py-1 rounded-md text-[10px]"
                >
                  + {item.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t hud-border">
          {isEditingExisting && initial && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(initial.id)}
              className="btn-danger-ghost h-10 px-3 rounded-xl font-mono text-[10px] font-bold uppercase flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {lang === 'en' ? 'DELETE' : 'УДАЛИТЬ'}
            </button>
          )}
          <button
            type="submit"
            disabled={!name.trim() || exercises.length === 0}
            className="btn-primary flex-1 h-10 rounded-xl font-mono text-xs font-bold uppercase tracking-wider"
          >
            {lang === 'en' ? 'SAVE TEMPLATE' : 'СОХРАНИТЬ ШАБЛОН'}
          </button>
        </div>
      </form>
    </div>
  );
}
