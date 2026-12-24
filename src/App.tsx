import { useCallback, useEffect, useRef, useState } from "react";
import { ActiveWorkoutView } from "./components/ActiveWorkoutView";
import { BottomNav, TabId } from "./components/BottomNav";
import { DesktopTopBar } from "./components/DesktopTopBar";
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
	SyncStatus,
	UserMemoryItem,
	WorkoutAnalysis,
	WorkoutPreset,
	WorkoutSession,
} from "./types/workout";
import {
	AuthResponse,
	clearUserMemory,
	createUserMemory,
	deleteUserMemory,
	exportUserMemory,
	fetchCurrentUser,
	fetchHealth,
	fetchUserMemory,
	fetchUserState,
	forgotPassword,
	loginAccount,
	logoutAccount,
	registerAccount,
	resendVerificationCode,
	resetPassword,
	syncUserState,
	verifyEmailCode,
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
	getDefaultSettings,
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

interface GuestSnapshot {
	history: WorkoutSession[];
	customTemplates: CustomWorkoutTemplate[];
	settings: AppSettings;
}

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
	const [restRemainingSec, setRestRemainingSec] = useState<number | null>(null);
	const [xpToast, setXpToast] = useState<{ id: number; delta: number } | null>(
		null,
	);

	const [backendAvailable, setBackendAvailable] = useState(false);
	const [serverCloudAiConfigured, setServerCloudAiConfigured] = useState(false);
	const [authUser, setAuthUser] = useState<AuthUser | null>(null);
	const [isHydrated, setIsHydrated] = useState(false);
	const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
	const [syncError, setSyncError] = useState<string | null>(null);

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

	const skipNextAutoSyncRef = useRef(false);
	const settingsMountedRef = useRef(false);

	const hydrateAuthenticatedAccount = useCallback(
		async (
			user: AuthUser,
			guestSnapshot: GuestSnapshot | null,
			isCancelled?: () => boolean,
		) => {
			setIsHydrated(false);
			setSyncStatus("syncing");
			setSyncError(null);
			setAuthUser(user);

			try {
				const [state, mem] = await Promise.all([
					fetchUserState(),
					fetchUserMemory(),
				]);
				if (isCancelled?.()) return;

				const isServerEmpty =
					state.workouts.length === 0 && state.customTemplates.length === 0;
				const hasGuestData = Boolean(
					guestSnapshot &&
						(guestSnapshot.history.length > 0 ||
							guestSnapshot.customTemplates.length > 0),
				);

				if (isServerEmpty && guestSnapshot && hasGuestData) {
					// Brand-new empty account: migrate guest workouts & custom templates once
					const mergedSettings: AppSettings = {
						...getDefaultSettings(),
						...guestSnapshot.settings,
						...state.settings,
					};
					await syncUserState(
						mergedSettings,
						guestSnapshot.history,
						guestSnapshot.customTemplates,
					);
					if (isCancelled?.()) return;

					// Clear migrated guest workouts/templates so they won't leak into another account on logout
					saveHistory([]);
					saveCustomTemplates([]);

					skipNextAutoSyncRef.current = true;
					setHistory(guestSnapshot.history);
					setCustomTemplates(guestSnapshot.customTemplates);
					setSettings(mergedSettings);
					setMemoryItems(mem);
				} else {
					// Returning account (or empty account with no guest data): load server state cleanly
					skipNextAutoSyncRef.current = true;
					setHistory(state.workouts);
					setCustomTemplates(state.customTemplates);
					setSettings({ ...getDefaultSettings(), ...state.settings });
					setMemoryItems(mem);
				}

				if (guestSnapshot) {
					setActiveWorkout(null);
					setSelectedSessionId(null);
					setRestEndMs(null);
					setRestRemainingSec(null);
				}

				setIsHydrated(true);
				setSyncStatus("synced");
			} catch (err) {
				if (isCancelled?.()) return;
				// Keep isHydrated = false so auto-sync NEVER overwrites server data
				setIsHydrated(false);
				setSyncStatus("error");
				setSyncError(
					err instanceof Error ? err.message : "Failed to load account state",
				);
			}
		},
		[],
	);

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
			await hydrateAuthenticatedAccount(me, null, () => cancelled);
		})();
		return () => {
			cancelled = true;
		};
	}, [hydrateAuthenticatedAccount]);

	// Persist guest data strictly when NOT signed in (prevents leaking account data into guest storage)
	useEffect(() => {
		if (!authUser) {
			saveHistory(history);
		}
	}, [authUser, history]);

	useEffect(() => {
		if (!authUser) {
			saveCustomTemplates(customTemplates);
		}
	}, [authUser, customTemplates]);

	useEffect(() => {
		if (!authUser) {
			saveActiveWorkout(activeWorkout);
		}
	}, [authUser, activeWorkout]);

	useEffect(() => {
		if (!authUser) {
			saveGuestMemory(memoryItems);
		}
	}, [authUser, memoryItems]);

	useEffect(() => {
		if (settingsMountedRef.current) {
			if (!authUser) {
				saveSettings(settings);
			}
		} else {
			settingsMountedRef.current = true;
		}
		document.documentElement.setAttribute("data-theme", settings.theme);
		const metaTheme = document.querySelector('meta[name="theme-color"]');
		if (metaTheme) {
			metaTheme.setAttribute(
				"content",
				settings.theme === "light" ? "#f4f4f5" : "#09090b",
			);
		}
	}, [authUser, settings]);

	// Debounced sync to server ONLY when authenticated AND hydrated
	useEffect(() => {
		if (!authUser || !backendAvailable || !isHydrated) return;
		if (skipNextAutoSyncRef.current) {
			skipNextAutoSyncRef.current = false;
			return;
		}

		setSyncStatus("syncing");
		setSyncError(null);
		const id = window.setTimeout(() => {
			void syncUserState(settings, history, customTemplates)
				.then(() => {
					setSyncStatus("synced");
				})
				.catch((err) => {
					setSyncStatus("error");
					setSyncError(
						err instanceof Error ? err.message : "Failed to sync state",
					);
				});
		}, 600);
		return () => window.clearTimeout(id);
	}, [authUser, backendAvailable, isHydrated, settings, history, customTemplates]);

	const handleLogin = async (
		email: string,
		password: string,
	): Promise<AuthResponse> => {
		const guestSnapshot: GuestSnapshot = {
			history,
			customTemplates,
			settings,
		};
		const res = await loginAccount(email, password);
		if ("user" in res) {
			await hydrateAuthenticatedAccount(res.user, guestSnapshot);
		}
		return res;
	};

	const handleRegister = async (
		email: string,
		password: string,
	): Promise<AuthResponse> => {
		const guestSnapshot: GuestSnapshot = {
			history,
			customTemplates,
			settings,
		};
		const res = await registerAccount(email, password);
		if ("user" in res) {
			await hydrateAuthenticatedAccount(res.user, guestSnapshot);
		}
		return res;
	};

	const handleVerifyEmail = async (email: string, code: string) => {
		const guestSnapshot: GuestSnapshot = {
			history,
			customTemplates,
			settings,
		};
		const user = await verifyEmailCode(email, code);
		await hydrateAuthenticatedAccount(user, guestSnapshot);
	};

	const handleResendCode = async (email: string) => {
		return resendVerificationCode(email);
	};

	const handleForgotPassword = async (email: string) => {
		return forgotPassword(email);
	};

	const handleResetPassword = async (
		email: string,
		code: string,
		newPassword: string,
	) => {
		const guestSnapshot: GuestSnapshot = {
			history,
			customTemplates,
			settings,
		};
		const user = await resetPassword(email, code, newPassword);
		await hydrateAuthenticatedAccount(user, guestSnapshot);
	};

	const handleRetrySync = async () => {
		if (!authUser || !backendAvailable) return;
		if (!isHydrated) {
			await hydrateAuthenticatedAccount(authUser, null);
			return;
		}
		setSyncStatus("syncing");
		setSyncError(null);
		try {
			await syncUserState(settings, history, customTemplates);
			setSyncStatus("synced");
		} catch (err) {
			setSyncStatus("error");
			setSyncError(err instanceof Error ? err.message : "Sync failed");
		}
	};

	const handleLogout = async () => {
		await logoutAccount().catch(() => {});
		setIsHydrated(false);
		setSyncStatus("idle");
		setSyncError(null);
		setAuthUser(null);
		// Restore React state strictly from isolated guest storage (never keeps previous account state)
		setHistory(loadHistory());
		setCustomTemplates(loadCustomTemplates());
		setSettings(loadSettings());
		setMemoryItems(loadGuestMemory());
		setActiveWorkout(loadActiveWorkout());
		setSelectedSessionId(null);
		setRestEndMs(null);
		setRestRemainingSec(null);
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

			<DesktopTopBar
				activeTab={tab}
				lang={settings.language}
				onSelect={setTab}
				hasActiveWorkout={Boolean(activeWorkout)}
				historyCount={history.length}
				backendAvailable={backendAvailable}
				user={authUser}
				syncStatus={syncStatus}
				syncError={syncError}
			/>

			<main className="max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-3.5 md:px-6 safe-top">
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
							backendAvailable={backendAvailable}
							user={authUser}
							syncStatus={syncStatus}
							onOpenSettings={() => setTab("settings")}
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
						syncStatus={syncStatus}
						syncError={syncError}
						onRetrySync={handleRetrySync}
						memoryItems={memoryItems}
						onLogin={handleLogin}
						onRegister={handleRegister}
						onVerifyEmail={handleVerifyEmail}
						onResendCode={handleResendCode}
						onForgotPassword={handleForgotPassword}
						onResetPassword={handleResetPassword}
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
					useServerProxy={Boolean(
						authUser && backendAvailable && serverCloudAiConfigured,
					)}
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
