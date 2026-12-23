import { useEffect, useState } from "react";
import { ActiveWorkoutView } from "./components/ActiveWorkoutView";
import { BottomNav, TabId } from "./components/BottomNav";
import { HistoryView } from "./components/HistoryView";
import { SettingsView } from "./components/SettingsView";
import { StartView } from "./components/StartView";
import { SummaryModal } from "./components/SummaryModal";
import { TemplateEditorModal } from "./components/TemplateEditorModal";
import { buildDemoHistory } from "./data/demoHistory";
import {
	AppSettings,
	AuthUser,
	CustomWorkoutTemplate,
	MemoryCategory,
	UserMemoryItem,
	WorkoutAnalysis,
	WorkoutPreset,
	WorkoutSession,
} from "./types/workout";
import {
	clearUserMemory,
	createUserMemory,
	deleteUserMemory,
	exportUserMemory,
	fetchCurrentUser,
	fetchHealth,
	fetchUserMemory,
	fetchUserState,
	loginAccount,
	logoutAccount,
	registerAccount,
	syncUserState,
} from "./utils/api";
import {
	playSetCompleteSound,
	playTimerDoneSound,
	playVictorySound,
	triggerHaptic,
} from "./utils/audio";
import { sanitizeDisplayText } from "./utils/sanitize";
import {
	findPreviousExercise,
	loadActiveWorkout,
	loadCustomTemplates,
	loadGuestMemory,
	loadHistory,
	loadSettings,
	saveActiveWorkout,
	saveCustomTemplates,
	saveGuestMemory,
	saveHistory,
	saveSettings,
} from "./utils/storage";
import { calcSessionMetrics } from "./utils/xp";

export function App() {
	const [tab, setTab] = useState<TabId>("workout");
	const [history, setHistory] = useState<WorkoutSession[]>(() => loadHistory());
	const [activeWorkout, setActiveWorkout] = useState<WorkoutSession | null>(
		() => loadActiveWorkout(),
	);
	const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
	const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
		null,
	);

	const [restEndMs, setRestEndMs] = useState<number | null>(null);
	const [restTotalSec, setRestTotalSec] = useState<number>(
		settings.defaultRestSec,
	);
	const [backendAvailable, setBackendAvailable] = useState(false);
	const [serverCloudAiConfigured, setServerCloudAiConfigured] = useState(false);
	const [authUser, setAuthUser] = useState<AuthUser | null>(null);
	const [memoryItems, setMemoryItems] = useState<UserMemoryItem[]>(() =>
		loadGuestMemory(),
	);
	const [customTemplates, setCustomTemplates] = useState<
		CustomWorkoutTemplate[]
	>(() => loadCustomTemplates());
	const [templateModal, setTemplateModal] = useState<{
		initial: CustomWorkoutTemplate | null;
		isEditingExisting: boolean;
	} | null>(null);

	// Check optional backend health & existing HttpOnly session on mount (falls back to guest mode seamlessly)
	useEffect(() => {
		let cancelled = false;
		void (async () => {
			const health = await fetchHealth();
			if (cancelled || !health.available) return;
			setBackendAvailable(true);
			setServerCloudAiConfigured(health.serverCloudAiConfigured);
			const me = await fetchCurrentUser();
			if (cancelled || !me) return;
			setAuthUser(me);
			try {
				const [state, mem] = await Promise.all([
					fetchUserState(),
					fetchUserMemory(),
				]);
				if (cancelled) return;
				if (state.workouts.length > 0) setHistory(state.workouts);
				if (state.customTemplates.length > 0) {
					setCustomTemplates(state.customTemplates);
				}
				if (state.settings && Object.keys(state.settings).length > 0) {
					setSettings((prev) => ({ ...prev, ...state.settings }));
				}
				setMemoryItems(mem);
			} catch {
				// keep local state if sync fails
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	// Persist custom templates locally
	useEffect(() => {
		saveCustomTemplates(customTemplates);
	}, [customTemplates]);

	// Sync structured user state (settings + workouts + customTemplates) when authenticated
	useEffect(() => {
		if (!authUser || !backendAvailable) return;
		const id = window.setTimeout(() => {
			void syncUserState(settings, history, customTemplates).catch(() => {});
		}, 600);
		return () => window.clearTimeout(id);
	}, [authUser, backendAvailable, settings, history, customTemplates]);

	// Persist guest memory locally when not signed in
	useEffect(() => {
		if (!authUser) {
			saveGuestMemory(memoryItems);
		}
	}, [authUser, memoryItems]);

	const handleAuthSuccess = async (user: AuthUser) => {
		setAuthUser(user);
		try {
			const [state, mem] = await Promise.all([
				fetchUserState(),
				fetchUserMemory(),
			]);
			if (state.workouts.length > 0) setHistory(state.workouts);
			else if (history.length > 0)
				await syncUserState(settings, history, customTemplates);
			if (state.customTemplates.length > 0) {
				setCustomTemplates(state.customTemplates);
			}
			if (state.settings && Object.keys(state.settings).length > 0) {
				setSettings((prev) => ({ ...prev, ...state.settings }));
			}
			setMemoryItems(mem);
		} catch {
			// ignore
		}
	};

	const handleLogin = async (email: string, password: string) => {
		const user = await loginAccount(email, password);
		await handleAuthSuccess(user);
	};

	const handleRegister = async (email: string, password: string) => {
		const user = await registerAccount(email, password);
		await handleAuthSuccess(user);
	};

	const handleLogout = async () => {
		await logoutAccount().catch(() => {});
		setAuthUser(null);
		setMemoryItems(loadGuestMemory());
	};

	const handleAddMemory = async (category: MemoryCategory, content: string) => {
		const clean = sanitizeDisplayText(content, 240);
		if (!clean) return;
		if (authUser && backendAvailable) {
			const created = await createUserMemory(category, clean);
			setMemoryItems((prev) => [created, ...prev]);
		} else {
			const now = new Date().toISOString();
			const item: UserMemoryItem = {
				id: crypto.randomUUID(),
				userId: "guest",
				category,
				content: clean,
				createdAt: now,
				updatedAt: now,
			};
			setMemoryItems((prev) => [item, ...prev]);
		}
	};

	const handleDeleteMemory = async (id: string) => {
		if (authUser && backendAvailable) {
			await deleteUserMemory(id);
		}
		setMemoryItems((prev) => prev.filter((item) => item.id !== id));
	};

	const handleClearMemory = async () => {
		if (authUser && backendAvailable) {
			await clearUserMemory();
		}
		setMemoryItems([]);
	};

	const handleExportMemory = async (): Promise<string> => {
		if (authUser && backendAvailable) {
			return exportUserMemory();
		}
		return JSON.stringify(
			{
				exportedAt: new Date().toISOString(),
				userId: "guest",
				items: memoryItems,
			},
			null,
			2,
		);
	};
	const [restRemainingSec, setRestRemainingSec] = useState<number | null>(null);
	const [xpToast, setXpToast] = useState<{ id: number; delta: number } | null>(
		null,
	);

	useEffect(() => {
		saveHistory(history);
	}, [history]);

	useEffect(() => {
		saveActiveWorkout(activeWorkout);
	}, [activeWorkout]);

	useEffect(() => {
		saveSettings(settings);
		document.documentElement.setAttribute("data-theme", settings.theme);
		const metaTheme = document.querySelector('meta[name="theme-color"]');
		if (metaTheme) {
			metaTheme.setAttribute(
				"content",
				settings.theme === "light" ? "#f4f4f5" : "#09090b",
			);
		}
	}, [settings]);

	useEffect(() => {
		if (restEndMs === null) {
			setRestRemainingSec(null);
			return;
		}

		const tick = () => {
			const rem = Math.max(0, Math.ceil((restEndMs - Date.now()) / 1000));
			setRestRemainingSec(rem);
			if (rem <= 0) {
				setRestEndMs(null);
				playTimerDoneSound(settings.soundEnabled);
				triggerHaptic(settings.hapticsEnabled, [40, 60, 40]);
			}
		};

		tick();
		const id = window.setInterval(tick, 250);
		return () => window.clearInterval(id);
	}, [restEndMs, settings.soundEnabled, settings.hapticsEnabled]);

	const startRestTimer = (seconds?: number) => {
		const dur = Math.max(10, seconds ?? settings.defaultRestSec);
		setRestTotalSec(dur);
		setRestEndMs(Date.now() + dur * 1000);
	};

	const adjustRestTimer = (deltaSec: number) => {
		if (restEndMs === null) return;
		const nextEnd = Math.max(Date.now() + 1000, restEndMs + deltaSec * 1000);
		const nextRem = Math.ceil((nextEnd - Date.now()) / 1000);
		if (nextRem > restTotalSec) {
			setRestTotalSec(nextRem);
		}
		setRestEndMs(nextEnd);
	};

	const skipRestTimer = () => {
		setRestEndMs(null);
		setRestRemainingSec(null);
	};

	const handleStartPreset = (preset: WorkoutPreset) => {
		const newSession: WorkoutSession = {
			id: crypto.randomUUID(),
			title: preset.name,
			presetId: preset.id,
			startedAt: new Date().toISOString(),
			durationSec: 0,
			totalTonnage: 0,
			totalSets: 0,
			xpEarned: 0,
			exercises: preset.exercises.map((ex) => {
				const prev = findPreviousExercise(ex.name, history);
				const w = prev ? prev.bestWeight : ex.defaultWeight;
				const r = prev ? prev.bestRepsAtMax : ex.defaultReps;
				return {
					id: crypto.randomUUID(),
					name: ex.name,
					muscleGroup: ex.muscleGroup,
					sets: Array.from({ length: ex.defaultSets }, () => ({
						id: crypto.randomUUID(),
						weight: w,
						reps: r,
						completed: false,
					})),
				};
			}),
		};
		setActiveWorkout(newSession);
		setTab("workout");
	};

	const handleStartCustomTemplate = (template: CustomWorkoutTemplate) => {
		const newSession: WorkoutSession = {
			id: crypto.randomUUID(),
			title: template.name,
			presetId: `custom:${template.id}`,
			startedAt: new Date().toISOString(),
			durationSec: 0,
			totalTonnage: 0,
			totalSets: 0,
			xpEarned: 0,
			exercises: template.exercises.map((ex) => {
				const prev = findPreviousExercise(ex.name, history);
				const w = prev ? prev.bestWeight : ex.defaultWeight;
				const r = prev ? prev.bestRepsAtMax : ex.defaultReps;
				return {
					id: crypto.randomUUID(),
					name: ex.name,
					muscleGroup: ex.muscleGroup,
					sets: Array.from({ length: Math.max(1, ex.defaultSets) }, () => ({
						id: crypto.randomUUID(),
						weight: w,
						reps: r,
						completed: false,
					})),
				};
			}),
		};
		setActiveWorkout(newSession);
		setTab("workout");
	};

	const handleSaveTemplate = (tpl: CustomWorkoutTemplate) => {
		setCustomTemplates((prev) => {
			const exists = prev.some((item) => item.id === tpl.id);
			return exists
				? prev.map((item) => (item.id === tpl.id ? tpl : item))
				: [tpl, ...prev];
		});
		setTemplateModal(null);
	};

	const handleDeleteTemplate = (templateId: string) => {
		setCustomTemplates((prev) => prev.filter((item) => item.id !== templateId));
		setTemplateModal(null);
	};

	const handleImportTemplates = (imported: CustomWorkoutTemplate[]) => {
		setCustomTemplates((prev) => {
			const existingIds = new Set(prev.map((item) => item.id));
			const merged = imported.map((tpl) =>
				existingIds.has(tpl.id) ? { ...tpl, id: crypto.randomUUID() } : tpl,
			);
			return [...merged, ...prev].slice(0, 50);
		});
	};

	const handleSaveSessionAsTemplate = (session: WorkoutSession) => {
		const now = new Date().toISOString();
		const draft: CustomWorkoutTemplate = {
			id: crypto.randomUUID(),
			name: session.title,
			createdAt: now,
			updatedAt: now,
			exercises: session.exercises.map((ex) => {
				const done = ex.sets.filter((s) => s.completed);
				const source = done.length > 0 ? done : ex.sets;
				const first = source[0];
				return {
					id: crypto.randomUUID(),
					name: ex.name,
					muscleGroup: ex.muscleGroup,
					defaultSets: Math.max(1, source.length),
					defaultWeight: first ? first.weight : 0,
					defaultReps: first ? first.reps : 10,
				};
			}),
		};
		setTemplateModal({ initial: draft, isEditingExisting: false });
	};

	const handleStartCustom = () => {
		setActiveWorkout({
			id: crypto.randomUUID(),
			title: "Своя тренировка",
			startedAt: new Date().toISOString(),
			durationSec: 0,
			totalTonnage: 0,
			totalSets: 0,
			xpEarned: 0,
			exercises: [],
		});
		setTab("workout");
	};

	const handleToggleSet = (exerciseId: string, setId: string) => {
		if (!activeWorkout) return;

		const targetSet = activeWorkout.exercises
			.find((ex) => ex.id === exerciseId)
			?.sets.find((s) => s.id === setId);
		if (!targetSet) return;

		const nextCompleted = !targetSet.completed;
		const prevMetrics = calcSessionMetrics(activeWorkout.exercises);

		const nextExercises = activeWorkout.exercises.map((ex) =>
			ex.id !== exerciseId
				? ex
				: {
						...ex,
						sets: ex.sets.map((s) =>
							s.id !== setId
								? s
								: {
										...s,
										completed: nextCompleted,
										completedAt: nextCompleted
											? new Date().toISOString()
											: undefined,
									},
						),
					},
		);

		const nextMetrics = calcSessionMetrics(nextExercises);
		setActiveWorkout({
			...activeWorkout,
			exercises: nextExercises,
			totalTonnage: nextMetrics.totalTonnage,
			totalSets: nextMetrics.totalSets,
			xpEarned: nextMetrics.xpEarned,
		});

		if (nextCompleted) {
			const delta = Math.max(10, nextMetrics.xpEarned - prevMetrics.xpEarned);
			setXpToast({ id: Date.now(), delta });
			playSetCompleteSound(settings.soundEnabled);
			triggerHaptic(settings.hapticsEnabled, 18);
			startRestTimer(settings.defaultRestSec);
		}
	};

	const handleFinishWorkout = () => {
		if (!activeWorkout) return;
		const nowIso = new Date().toISOString();
		const durationSec = Math.max(
			1,
			Math.floor(
				(Date.now() - new Date(activeWorkout.startedAt).getTime()) / 1000,
			),
		);
		const metrics = calcSessionMetrics(activeWorkout.exercises);

		const finished: WorkoutSession = {
			...activeWorkout,
			finishedAt: nowIso,
			durationSec,
			totalTonnage: metrics.totalTonnage,
			totalSets: metrics.totalSets,
			xpEarned: metrics.xpEarned,
		};

		setHistory((prev) => [finished, ...prev]);
		setActiveWorkout(null);
		skipRestTimer();
		playVictorySound(settings.soundEnabled);
		triggerHaptic(settings.hapticsEnabled, [25, 40, 35]);
		setSelectedSessionId(finished.id);
		setTab("history");
	};

	const handleCancelWorkout = () => {
		setActiveWorkout(null);
		skipRestTimer();
	};

	const handleUpdateAnalysis = (
		sessionId: string,
		analysis: WorkoutAnalysis,
	) => {
		setHistory((prev) =>
			prev.map((s) => (s.id === sessionId ? { ...s, analysis } : s)),
		);
	};

	const handleDeleteSession = (sessionId: string) => {
		setHistory((prev) => prev.filter((s) => s.id !== sessionId));
		if (selectedSessionId === sessionId) {
			setSelectedSessionId(null);
		}
	};

	const selectedSession = selectedSessionId
		? history.find((s) => s.id === selectedSessionId) || null
		: null;

	return (
		<div className="min-h-screen hud-canvas">
			<div aria-hidden="true" className="safe-status-bar" />
			<main className="max-w-lg mx-auto px-3.5 safe-top">
				{tab === "workout" &&
					(activeWorkout ? (
						<ActiveWorkoutView
							session={activeWorkout}
							history={history}
							settings={settings}
							restRemainingSec={restRemainingSec}
							restTotalSec={restTotalSec}
							xpToast={xpToast}
							onUpdateSession={setActiveWorkout}
							onToggleSet={handleToggleSet}
							onStartRest={startRestTimer}
							onAdjustRest={adjustRestTimer}
							onSkipRest={skipRestTimer}
							onFinish={handleFinishWorkout}
							onCancel={handleCancelWorkout}
							onSaveAsTemplate={handleSaveSessionAsTemplate}
						/>
					) : (
						<StartView
							history={history}
							customTemplates={customTemplates}
							lang={settings.language}
							onStartPreset={handleStartPreset}
							onStartCustomTemplate={handleStartCustomTemplate}
							onCreateTemplate={() =>
								setTemplateModal({ initial: null, isEditingExisting: false })
							}
							onEditTemplate={(tpl) =>
								setTemplateModal({ initial: tpl, isEditingExisting: true })
							}
							onImportTemplates={handleImportTemplates}
							onStartCustom={handleStartCustom}
							onLoadDemoHistory={() => setHistory(buildDemoHistory())}
						/>
					))}

				{tab === "history" && (
					<HistoryView
						history={history}
						lang={settings.language}
						onSelectSession={(s) => setSelectedSessionId(s.id)}
						onDeleteSession={handleDeleteSession}
					/>
				)}

				{tab === "settings" && (
					<SettingsView
						settings={settings}
						history={history}
						backendAvailable={backendAvailable}
						serverCloudAiConfigured={serverCloudAiConfigured}
						user={authUser}
						memoryItems={memoryItems}
						onLogin={handleLogin}
						onRegister={handleRegister}
						onLogout={handleLogout}
						onAddMemory={handleAddMemory}
						onDeleteMemory={handleDeleteMemory}
						onClearMemory={handleClearMemory}
						onExportMemory={handleExportMemory}
						onChangeSettings={setSettings}
						onImportData={(importedHistory, importedSettings) => {
							setHistory(importedHistory);
							if (importedSettings) setSettings(importedSettings);
						}}
						onResetAll={() => {
							setHistory([]);
							setSelectedSessionId(null);
						}}
					/>
				)}
			</main>

			<BottomNav
				activeTab={tab}
				lang={settings.language}
				onSelect={setTab}
				hasActiveWorkout={Boolean(activeWorkout)}
				historyCount={history.length}
			/>

			{selectedSession && (
				<SummaryModal
					session={selectedSession}
					history={history}
					settings={settings}
					memoryItems={memoryItems}
					useServerProxy={Boolean(authUser && backendAvailable && serverCloudAiConfigured)}
					onUpdateAnalysis={handleUpdateAnalysis}
					onSaveAsTemplate={handleSaveSessionAsTemplate}
					onClose={() => setSelectedSessionId(null)}
				/>
			)}

			{templateModal && (
				<TemplateEditorModal
					lang={settings.language}
					initial={templateModal.initial}
					isEditingExisting={templateModal.isEditingExisting}
					onSave={handleSaveTemplate}
					onDelete={handleDeleteTemplate}
					onClose={() => setTemplateModal(null)}
				/>
			)}
		</div>
	);
}

export default App;
