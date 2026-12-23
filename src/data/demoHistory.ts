import { WorkoutSession } from "../types/workout";

export function buildDemoHistory(): WorkoutSession[] {
	const now = Date.now();
	const day = 86400 * 1000;

	return [
		{
			id: crypto.randomUUID(),
			title: "Жим (Push)",
			presetId: "push",
			startedAt: new Date(now - 3 * day).toISOString(),
			finishedAt: new Date(now - 3 * day + 48 * 60 * 1000).toISOString(),
			durationSec: 48 * 60,
			exercises: [
				{
					id: crypto.randomUUID(),
					name: "Жим штанги лёжа",
					muscleGroup: "грудь",
					sets: [
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 62.5, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 62.5, reps: 7, completed: true },
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
					],
				},
				{
					id: crypto.randomUUID(),
					name: "Жим гантелей на наклонной",
					muscleGroup: "грудь",
					sets: [
						{ id: crypto.randomUUID(), weight: 22, reps: 10, completed: true },
						{ id: crypto.randomUUID(), weight: 22, reps: 10, completed: true },
						{ id: crypto.randomUUID(), weight: 22, reps: 9, completed: true },
					],
				},
				{
					id: crypto.randomUUID(),
					name: "Армейский жим стоя",
					muscleGroup: "плечи",
					sets: [
						{ id: crypto.randomUUID(), weight: 40, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 40, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 40, reps: 7, completed: true },
					],
				},
			],
			totalTonnage: 3476,
			totalSets: 10,
			xpEarned: 345,
		},
		{
			id: crypto.randomUUID(),
			title: "Тяга (Pull)",
			presetId: "pull",
			startedAt: new Date(now - 6 * day).toISOString(),
			finishedAt: new Date(now - 6 * day + 52 * 60 * 1000).toISOString(),
			durationSec: 52 * 60,
			exercises: [
				{
					id: crypto.randomUUID(),
					name: "Подтягивания",
					muscleGroup: "спина",
					sets: [
						{ id: crypto.randomUUID(), weight: 0, reps: 9, completed: true },
						{ id: crypto.randomUUID(), weight: 0, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 0, reps: 8, completed: true },
					],
				},
				{
					id: crypto.randomUUID(),
					name: "Тяга штанги в наклоне",
					muscleGroup: "спина",
					sets: [
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
					],
				},
			],
			totalTonnage: 1440,
			totalSets: 6,
			xpEarned: 228,
		},
		{
			id: crypto.randomUUID(),
			title: "Жим (Push)",
			presetId: "push",
			startedAt: new Date(now - 10 * day).toISOString(),
			finishedAt: new Date(now - 10 * day + 45 * 60 * 1000).toISOString(),
			durationSec: 45 * 60,
			exercises: [
				{
					id: crypto.randomUUID(),
					name: "Жим штанги лёжа",
					muscleGroup: "грудь",
					sets: [
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 60, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 60, reps: 7, completed: true },
					],
				},
				{
					id: crypto.randomUUID(),
					name: "Армейский жим стоя",
					muscleGroup: "плечи",
					sets: [
						{ id: crypto.randomUUID(), weight: 37.5, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 37.5, reps: 8, completed: true },
						{ id: crypto.randomUUID(), weight: 37.5, reps: 8, completed: true },
					],
				},
			],
			totalTonnage: 2280,
			totalSets: 6,
			xpEarned: 215,
		},
	];
}
