import { eq, desc, sql, and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { leagues, type League, type InsertLeague } from "../shared/schema";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes(".neon.tech")
    ? { rejectUnauthorized: false }
    : false,
});

const db = drizzle(pool);

export interface IStorage {
  setPhoto(id: number, playerId: string, photo: string | null): Promise<void>;
  replaceWeek(id: number, previous: unknown, week: unknown): Promise<boolean>;
  createLeague(data: InsertLeague & { players: any[]; settings?: any }): Promise<League>;
  getLeagueByCode(joinCode: string): Promise<League | undefined>;
  getLeague(id: number): Promise<League | undefined>;
  updateLeague(id: number, data: Partial<{ players: any; currentWeek: any; history: any; settings: any }>): Promise<League | undefined>;
  getAllLeagues(): Promise<League[]>;
  deleteLeague(id: number): Promise<boolean>;
  touchLeague(id: number): Promise<void>;
}

class DatabaseStorage implements IStorage {
  async setPhoto(id: number, playerId: string, photo: string | null) {
    // Update one key without duplicating images in weekly snapshots or score responses.
    const photos = sql`coalesce(${leagues.settings}->'photos', '{}'::jsonb)`;
    const updated = photo === null ? sql`${photos} - ${playerId}::text`
      : sql`${photos} || jsonb_build_object(${playerId}::text, ${photo}::text)`;
    await db.update(leagues).set({
      settings: sql`jsonb_set(${leagues.settings}, '{photos}', ${updated})`,
    }).where(eq(leagues.id, id));
  }

  async replaceWeek(id: number, previous: unknown, week: unknown) {
    const rows = await db.update(leagues).set({ currentWeek: week })
      .where(and(eq(leagues.id, id), sql`${leagues.currentWeek} = ${JSON.stringify(previous)}::jsonb`))
      .returning({ id: leagues.id });
    return rows.length === 1;
  }

  async createLeague(data: InsertLeague & { players: any[]; settings?: any }): Promise<League> {
    const [league] = await db.insert(leagues).values({
      name: data.name,
      joinCode: data.joinCode,
      players: data.players,
      currentWeek: null,
      history: [],
      settings: data.settings || { playersPerTeam: 4, numTeams: 4 },
    }).returning();
    return league;
  }

  async getLeagueByCode(joinCode: string): Promise<League | undefined> {
    const [league] = await db.select().from(leagues).where(eq(leagues.joinCode, joinCode.toUpperCase()));
    return league;
  }

  async getLeague(id: number): Promise<League | undefined> {
    const [league] = await db.select().from(leagues).where(eq(leagues.id, id));
    return league;
  }

  async updateLeague(id: number, data: Partial<{ players: any; currentWeek: any; history: any }>): Promise<League | undefined> {
    const [league] = await db.update(leagues).set(data).where(eq(leagues.id, id)).returning();
    return league;
  }

  async getAllLeagues(): Promise<League[]> {
    return db.select().from(leagues).orderBy(desc(leagues.lastAccessedAt));
  }

  async deleteLeague(id: number): Promise<boolean> {
    const result = await db.delete(leagues).where(eq(leagues.id, id)).returning();
    return result.length > 0;
  }

  async touchLeague(id: number): Promise<void> {
    await db.update(leagues).set({ lastAccessedAt: new Date() }).where(eq(leagues.id, id));
  }
}

export const storage = new DatabaseStorage();
