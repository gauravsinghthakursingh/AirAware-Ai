import crypto from 'node:crypto';
import { Pool } from 'pg';
import type {
  CommunityChallenge,
  DailyActionLog,
  ImpactReportSummary,
} from '../../src/shared/types.ts';
import { safeLog } from '../config/security.ts';

const INITIAL_ACTIONS: DailyActionLog[] = [
  {
    id: 'act-1',
    title: 'Replace solo car commute with metro or bus',
    category: 'commute',
    completed: true,
    estimatedCo2Kg: 2.5,
    loggedDate: new Date().toISOString().slice(0, 10),
    notes: '20 km round trip via transit',
  },
  {
    id: 'act-2',
    title: 'Run kitchen range hood during cooking & wipe dust damp',
    category: 'indoor_air',
    completed: true,
    estimatedCo2Kg: 0,
    loggedDate: new Date().toISOString().slice(0, 10),
    notes: 'Reduces indoor PM2.5 cooking spikes',
  },
  {
    id: 'act-3',
    title: 'Lower thermostat by 1.5°C overnight & seal door draft',
    category: 'energy',
    completed: false,
    estimatedCo2Kg: 1.8,
    loggedDate: new Date().toISOString().slice(0, 10),
  },
  {
    id: 'act-4',
    title: 'Walk or cycle for local errands under 3 km during clean window',
    category: 'commute',
    completed: false,
    estimatedCo2Kg: 1.2,
    loggedDate: new Date().toISOString().slice(0, 10),
  },
  {
    id: 'act-5',
    title: 'Share local smog forecast & no-idling reminder with neighbors',
    category: 'community',
    completed: false,
    estimatedCo2Kg: 0.5,
    loggedDate: new Date().toISOString().slice(0, 10),
  },
];

const INITIAL_CHALLENGES: CommunityChallenge[] = [
  {
    id: 'chl-no-idle',
    title: 'Zero School-Zone Idling Week',
    description:
      'Turn off vehicle engines when waiting more than 30 seconds near schools and residential intersections.',
    targetAction: 'Log 5 consecutive no-idling commute days',
    durationDays: 7,
    joined: true,
    progressDays: 3,
    estimatedCo2KgPerParticipant: 4.2,
  },
  {
    id: 'chl-transit-winter',
    title: 'Winter Smog Transit Shift',
    description:
      'Swap at least 3 solo car commutes per week for public transit or shared carpools during winter inversion months.',
    targetAction: 'Complete 12 low-emission commutes in 30 days',
    durationDays: 30,
    joined: true,
    progressDays: 6,
    estimatedCo2KgPerParticipant: 24.8,
  },
  {
    id: 'chl-clean-indoor',
    title: 'Clean-Air Home Audit',
    description:
      'Inspect HEPA filters, verify kitchen exhaust venting, and replace indoor incense/candles during high-AQI days.',
    targetAction: 'Complete all 4 indoor air checks',
    durationDays: 14,
    joined: false,
    progressDays: 0,
    estimatedCo2KgPerParticipant: 2.0,
  },
  {
    id: 'chl-energy-trim',
    title: 'Peak-Winter Heating Efficiency',
    description:
      'Draft-proof windows and reduce unnecessary peak-hour electric/gas heating demand across participating households.',
    targetAction: 'Save 15+ kWh/week for 4 weeks',
    durationDays: 28,
    joined: false,
    progressDays: 0,
    estimatedCo2KgPerParticipant: 18.5,
  },
];

interface ImpactSnapshot {
  id: string;
  weekLabel: string;
  co2SavedKg: number;
  actionsCompleted: number;
  createdAt: string;
}

class PersistenceService {
  private pool: Pool | null = null;
  private storageMode: 'postgresql' | 'memory-local' = 'memory-local';
  private initPromise: Promise<void> | null = null;
  private readonly maxMemoryActions = 200;

  // In-memory store when PostgreSQL is not configured
  private actions: DailyActionLog[] = INITIAL_ACTIONS.map((a) => ({ ...a }));
  private challenges: CommunityChallenge[] = INITIAL_CHALLENGES.map((c) => ({ ...c }));
  private snapshots: ImpactSnapshot[] = [
    { id: 'snap-1', weekLabel: 'Week 1', co2SavedKg: 11.4, actionsCompleted: 5, createdAt: '' },
    { id: 'snap-2', weekLabel: 'Week 2', co2SavedKg: 16.2, actionsCompleted: 7, createdAt: '' },
    { id: 'snap-3', weekLabel: 'Week 3', co2SavedKg: 19.8, actionsCompleted: 8, createdAt: '' },
  ];

  async init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.performInit();
    }
    return this.initPromise;
  }

  private async performInit(): Promise<void> {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) {
      this.storageMode = 'memory-local';
      return;
    }

    try {
      this.pool = new Pool({
        connectionString: databaseUrl,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 4000,
      });

      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS daily_actions (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          completed BOOLEAN NOT NULL DEFAULT FALSE,
          estimated_co2_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
          logged_date TEXT NOT NULL,
          notes TEXT
        );
      `);

      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS community_challenges (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          target_action TEXT NOT NULL,
          duration_days INTEGER NOT NULL,
          joined BOOLEAN NOT NULL DEFAULT FALSE,
          progress_days INTEGER NOT NULL DEFAULT 0,
          estimated_co2_kg DOUBLE PRECISION NOT NULL DEFAULT 0
        );
      `);

      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS impact_snapshots (
          id TEXT PRIMARY KEY,
          week_label TEXT NOT NULL,
          co2_saved_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
          actions_completed INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      const actionCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM daily_actions');
      if ((actionCount.rows[0]?.cnt ?? 0) === 0) {
        for (const a of INITIAL_ACTIONS) {
          await this.pool.query(
            `INSERT INTO daily_actions (id, title, category, completed, estimated_co2_kg, logged_date, notes)
             VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
            [a.id, a.title, a.category, a.completed, a.estimatedCo2Kg, a.loggedDate, a.notes ?? null]
          );
        }
      }

      const chlCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM community_challenges');
      if ((chlCount.rows[0]?.cnt ?? 0) === 0) {
        for (const c of INITIAL_CHALLENGES) {
          await this.pool.query(
            `INSERT INTO community_challenges (id, title, description, target_action, duration_days, joined, progress_days, estimated_co2_kg)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
            [
              c.id,
              c.title,
              c.description,
              c.targetAction,
              c.durationDays,
              c.joined,
              c.progressDays,
              c.estimatedCo2KgPerParticipant,
            ]
          );
        }
      }

      const snapCount = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM impact_snapshots');
      if ((snapCount.rows[0]?.cnt ?? 0) === 0) {
        for (const s of this.snapshots) {
          await this.pool.query(
            `INSERT INTO impact_snapshots (id, week_label, co2_saved_kg, actions_completed)
             VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
            [s.id, s.weekLabel, s.co2SavedKg, s.actionsCompleted]
          );
        }
      }

      this.storageMode = 'postgresql';
      safeLog('info', 'Connected to PostgreSQL persistence layer');
    } catch (err) {
      safeLog('warn', 'PostgreSQL connection unavailable; falling back to local memory store', {
        error: err instanceof Error ? err.message : 'unknown',
      });
      if (this.pool) {
        await this.pool.end().catch(() => {});
        this.pool = null;
      }
      this.storageMode = 'memory-local';
    }
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
    }
  }

  getStorageMode(): 'postgresql' | 'memory-local' {
    return this.storageMode;
  }

  async getActions(): Promise<DailyActionLog[]> {
    await this.init();
    if (this.pool) {
      const res = await this.pool.query(
        'SELECT id, title, category, completed, estimated_co2_kg, logged_date, notes FROM daily_actions ORDER BY logged_date DESC, id ASC'
      );
      return res.rows.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        completed: Boolean(r.completed),
        estimatedCo2Kg: Number(r.estimated_co2_kg),
        loggedDate: r.logged_date,
        notes: r.notes ?? undefined,
      }));
    }
    return [...this.actions];
  }

  async createAction(input: {
    title: string;
    category: DailyActionLog['category'];
    estimatedCo2Kg: number;
    notes?: string;
  }): Promise<DailyActionLog> {
    await this.init();
    const action: DailyActionLog = {
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      category: input.category,
      completed: false,
      estimatedCo2Kg: Math.round(input.estimatedCo2Kg * 100) / 100,
      loggedDate: new Date().toISOString().slice(0, 10),
      notes: input.notes,
    };

    if (this.pool) {
      await this.pool.query(
        `INSERT INTO daily_actions (id, title, category, completed, estimated_co2_kg, logged_date, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          action.id,
          action.title,
          action.category,
          action.completed,
          action.estimatedCo2Kg,
          action.loggedDate,
          action.notes ?? null,
        ]
      );
    } else {
      this.actions.unshift(action);
      if (this.actions.length > this.maxMemoryActions) {
        this.actions.length = this.maxMemoryActions;
      }
    }
    return action;
  }

  async toggleAction(id: string, completed: boolean): Promise<DailyActionLog | null> {
    await this.init();
    if (this.pool) {
      const res = await this.pool.query(
        `UPDATE daily_actions SET completed = $1 WHERE id = $2
         RETURNING id, title, category, completed, estimated_co2_kg, logged_date, notes`,
        [completed, id]
      );
      if (res.rowCount === 0) return null;
      const r = res.rows[0];
      return {
        id: r.id,
        title: r.title,
        category: r.category,
        completed: Boolean(r.completed),
        estimatedCo2Kg: Number(r.estimated_co2_kg),
        loggedDate: r.logged_date,
        notes: r.notes ?? undefined,
      };
    }

    const found = this.actions.find((a) => a.id === id);
    if (!found) return null;
    found.completed = completed;
    return { ...found };
  }

  async deleteAction(id: string): Promise<boolean> {
    await this.init();
    if (this.pool) {
      const res = await this.pool.query('DELETE FROM daily_actions WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    }
    const idx = this.actions.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    this.actions.splice(idx, 1);
    return true;
  }

  async getChallenges(): Promise<CommunityChallenge[]> {
    await this.init();
    if (this.pool) {
      const res = await this.pool.query(
        'SELECT id, title, description, target_action, duration_days, joined, progress_days, estimated_co2_kg FROM community_challenges ORDER BY id ASC'
      );
      return res.rows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        targetAction: r.target_action,
        durationDays: Number(r.duration_days),
        joined: Boolean(r.joined),
        progressDays: Number(r.progress_days),
        estimatedCo2KgPerParticipant: Number(r.estimated_co2_kg),
      }));
    }
    return [...this.challenges];
  }

  async updateChallenge(
    id: string,
    joined: boolean,
    progressDays?: number
  ): Promise<CommunityChallenge | null> {
    await this.init();
    if (this.pool) {
      const current = await this.pool.query(
        'SELECT duration_days, progress_days FROM community_challenges WHERE id = $1',
        [id]
      );
      if (current.rowCount === 0) return null;
      const maxDays = Number(current.rows[0].duration_days);
      const nextDays =
        progressDays !== undefined
          ? Math.max(0, Math.min(maxDays, progressDays))
          : joined
          ? Math.max(1, Number(current.rows[0].progress_days))
          : 0;
      const res = await this.pool.query(
        `UPDATE community_challenges SET joined = $1, progress_days = $2 WHERE id = $3
         RETURNING id, title, description, target_action, duration_days, joined, progress_days, estimated_co2_kg`,
        [joined, nextDays, id]
      );
      const r = res.rows[0];
      return {
        id: r.id,
        title: r.title,
        description: r.description,
        targetAction: r.target_action,
        durationDays: Number(r.duration_days),
        joined: Boolean(r.joined),
        progressDays: Number(r.progress_days),
        estimatedCo2KgPerParticipant: Number(r.estimated_co2_kg),
      };
    }

    const found = this.challenges.find((c) => c.id === id);
    if (!found) return null;
    found.joined = joined;
    found.progressDays =
      progressDays !== undefined
        ? Math.max(0, Math.min(found.durationDays, progressDays))
        : joined
        ? Math.max(1, found.progressDays)
        : 0;
    return { ...found };
  }

  async logSimulationToActions(weeklyCo2Kg: number, distanceAvoidedKm: number): Promise<DailyActionLog> {
    return this.createAction({
      title: `Committed What-If Plan (${distanceAvoidedKm} km car travel avoided/wk)`,
      category: 'commute',
      estimatedCo2Kg: weeklyCo2Kg,
      notes: 'Logged directly from What-If Environmental Impact Simulator',
    });
  }

  async getReportSummary(): Promise<ImpactReportSummary> {
    await this.init();
    const [actions, challenges] = await Promise.all([
      this.getActions(),
      this.getChallenges(),
    ]);

    const completedActions = actions.filter((a) => a.completed);

    const calcRatio = (cat: DailyActionLog['category']) => {
      const catAll = actions.filter((a) => a.category === cat);
      if (catAll.length === 0) return 0;
      const catDone = catAll.filter((a) => a.completed).length;
      return catDone / catAll.length;
    };

    const commuteRatio = calcRatio('commute');
    const indoorRatio = calcRatio('indoor_air');
    const energyRatio = calcRatio('energy');
    const joinedChallenges = challenges.filter((c) => c.joined);
    const challengeRatio =
      challenges.length > 0
        ? Math.min(1, joinedChallenges.length / Math.max(2, Math.ceil(challenges.length / 2)))
        : 0;

    const scoreBreakdown = [
      {
        metric: 'Low-Emission Commuting',
        weightPct: 35,
        achievedPct: Math.round(commuteRatio * 100),
        points: Math.round(commuteRatio * 35),
        explanation: 'Share of logged commute actions completed this week.',
      },
      {
        metric: 'Indoor Air Protection',
        weightPct: 25,
        achievedPct: Math.round(indoorRatio * 100),
        points: Math.round(indoorRatio * 25),
        explanation: 'Share of HEPA, ventilation, and indoor smoke-control actions completed.',
      },
      {
        metric: 'Household Energy Efficiency',
        weightPct: 25,
        achievedPct: Math.round(energyRatio * 100),
        points: Math.round(energyRatio * 25),
        explanation: 'Share of household heating and electricity efficiency tasks completed.',
      },
      {
        metric: 'Community Participation',
        weightPct: 15,
        achievedPct: Math.round(challengeRatio * 100),
        points: Math.round(challengeRatio * 15),
        explanation: 'Active participation in neighborhood smog-reduction challenges.',
      },
    ];

    const weeklySustainabilityScore = scoreBreakdown.reduce(
      (sum, item) => sum + item.points,
      0
    );

    const currentWeekCo2 =
      Math.round(
        completedActions.reduce((sum, a) => sum + a.estimatedCo2Kg, 0) * 100
      ) / 100;

    let historicalSnapshots = this.snapshots.map((s) => ({
      weekLabel: s.weekLabel,
      co2SavedKg: s.co2SavedKg,
      actionsCompleted: s.actionsCompleted,
    }));

    if (this.pool) {
      const snapRes = await this.pool.query(
        'SELECT week_label, co2_saved_kg, actions_completed FROM impact_snapshots ORDER BY id ASC'
      );
      if (snapRes.rows.length > 0) {
        historicalSnapshots = snapRes.rows.map((r) => ({
          weekLabel: String(r.week_label),
          co2SavedKg: Number(r.co2_saved_kg),
          actionsCompleted: Number(r.actions_completed),
        }));
      }
    }

    const monthlySeries = [
      ...historicalSnapshots,
      {
        weekLabel: 'Current Week',
        co2SavedKg: currentWeekCo2,
        actionsCompleted: completedActions.length,
      },
    ];

    const totalEstimatedCo2SavedKg =
      Math.round(
        monthlySeries.reduce((sum, item) => sum + item.co2SavedKg, 0) * 100
      ) / 100;

    return {
      storageMode: this.storageMode,
      weeklySustainabilityScore,
      scoreBreakdown,
      totalCompletedActions: completedActions.length,
      totalEstimatedCo2SavedKg,
      monthlySeries,
      actions,
      challenges,
    };
  }
}

export const persistenceService = new PersistenceService();
