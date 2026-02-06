import {
  users,
  conventions,
  timeSlots,
  conventionSessions,
  papers,
  conventionCollaborators,
  conventionPeople,
  sessionRoleAssignments,
  topicAreas,
  genres,
  criticalMethodologies,
  themes,
  authors,
  rooms,
  roomAvailability,
  roundtablePresenters,
  timeToMinutes,
  type User,
  type UpsertUser,
  type Convention,
  type InsertConvention,
  type TimeSlot,
  type InsertTimeSlot,
  type ConventionSession,
  type InsertSession,
  type Paper,
  type InsertPaper,
  type Collaborator,
  type InsertCollaborator,
  type Person,
  type InsertPerson,
  type RoleAssignment,
  type InsertRoleAssignment,
  type TopicArea,
  type InsertTopicArea,
  type Genre,
  type InsertGenre,
  type Methodology,
  type InsertMethodology,
  type Theme,
  type InsertTheme,
  type Author,
  type InsertAuthor,
  type Room,
  type InsertRoom,
  type RoomAvailability,
  type InsertRoomAvailability,
  type RoundtablePresenter,
  type InsertRoundtablePresenter,
  type ConventionWithDetails,
  type SessionWithPapers,
  type TimeSlotWithSessions,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, or, not, sql, desc, inArray, isNull } from "drizzle-orm";

// Helper function to normalize time strings to HH:mm format (strip seconds)
function normalizeTime(time: string | null): string | null {
  if (!time) return null;
  const parts = time.split(":");
  if (parts.length < 2) return time;
  return `${parts[0]}:${parts[1]}`; // Only keep HH:mm
}

export interface IStorage {
  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByEmailWithPassword(email: string): Promise<{ password: string } & User | undefined>;
  createUser(email: string, password: string, firstName: string, lastName: string): Promise<User>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Convention operations
  getConventions(userId: string): Promise<ConventionWithDetails[]>;
  getConvention(id: string): Promise<ConventionWithDetails | undefined>;
  createConvention(userId: string, data: InsertConvention): Promise<Convention>;
  updateConvention(id: string, data: Partial<InsertConvention>): Promise<Convention | undefined>;
  deleteConvention(id: string): Promise<void>;
  
  // Room map operations
  uploadRoomMap(conventionId: string, pdfBuffer: Buffer): Promise<void>;
  getRoomMap(conventionId: string): Promise<Buffer | null>;
  
  // Session operations
  getSessions(conventionId: string): Promise<SessionWithPapers[]>;
  getSession(id: string): Promise<SessionWithPapers | undefined>;
  createSession(data: InsertSession): Promise<ConventionSession>;
  bulkCreateSessions(sessions: InsertSession[]): Promise<ConventionSession[]>;
  updateSession(id: string, data: Partial<InsertSession>): Promise<ConventionSession | undefined>;
  deleteSession(id: string): Promise<void>;
  assignSession(sessionId: string, timeSlotId: string, slotIndex: number | null, roomId?: string | null): Promise<ConventionSession>;
  unassignSession(sessionId: string): Promise<ConventionSession>;
  
  // Paper operations
  getPapers(sessionId: string): Promise<Paper[]>;
  createPaper(data: InsertPaper): Promise<Paper>;
  updatePaper(id: string, data: Partial<InsertPaper>): Promise<Paper | undefined>;
  deletePaper(id: string): Promise<void>;
  reorderSessionPapers(sessionId: string, orderedPaperIds: string[]): Promise<void>;
  bulkAssignPapers(conventionId: string, paperIds: string[], sessionId: string | null): Promise<{ assigned: string[]; failed: { id: string; reason: string }[] }>;
  
  // Roundtable presenter operations
  getRoundtablePresenters(sessionId: string): Promise<RoundtablePresenter[]>;
  createRoundtablePresenter(data: InsertRoundtablePresenter): Promise<RoundtablePresenter>;
  updateRoundtablePresenter(id: string, data: Partial<InsertRoundtablePresenter>): Promise<RoundtablePresenter | undefined>;
  deleteRoundtablePresenter(id: string): Promise<void>;
  reorderRoundtablePresenters(sessionId: string, orderedPresenterIds: string[]): Promise<void>;
  
  // Schedule operations
  getSchedule(conventionId: string): Promise<TimeSlotWithSessions[]>;
  getTimeSlot(id: string): Promise<TimeSlot | undefined>;
  createTimeSlot(data: InsertTimeSlot): Promise<TimeSlot>;
  updateTimeSlot(id: string, data: Partial<InsertTimeSlot>): Promise<TimeSlot | undefined>;
  deleteTimeSlot(id: string): Promise<void>;
  initializeSchedule(conventionId: string): Promise<void>;
  
  // Stats
  getConventionStats(conventionId: string): Promise<any>;
  
  // Collaborator operations
  getCollaborators(conventionId: string): Promise<(Collaborator & { user: User })[]>;
  getCollaborator(id: string): Promise<Collaborator | undefined>;
  addCollaborator(data: InsertCollaborator): Promise<Collaborator>;
  removeCollaborator(id: string): Promise<void>;
  updateCollaboratorRole(id: string, role: string): Promise<Collaborator | undefined>;
  checkUserAccess(conventionId: string, userId: string): Promise<{ hasAccess: boolean; role: string | null; isOwner: boolean }>;
  
  // Admin operations
  getAllUsers(): Promise<User[]>;
  getAllConventionsWithCollaborators(): Promise<(ConventionWithDetails & { collaborators: (Collaborator & { user: User })[] })[]>;
  
  // People directory operations
  getPeople(conventionId: string): Promise<Person[]>;
  getPerson(id: string, conventionId: string): Promise<Person | undefined>;
  createPerson(data: InsertPerson): Promise<Person>;
  updatePerson(id: string, conventionId: string, data: Partial<InsertPerson>): Promise<Person | undefined>;
  deletePerson(id: string, conventionId: string): Promise<void>;
  
  // Session role assignment operations
  getSessionRoles(sessionId: string): Promise<(RoleAssignment & { person: Person })[]>;
  setSessionModerator(sessionId: string, personId: string): Promise<RoleAssignment>;
  clearSessionModerator(sessionId: string): Promise<void>;
  addSessionChair(sessionId: string, personId: string, displayOrder?: number): Promise<RoleAssignment>;
  removeRoleAssignment(id: string): Promise<void>;
  reorderSessionChairs(sessionId: string, orderedAssignmentIds: string[]): Promise<void>;
  updateSessionRoles(sessionId: string, roles: { moderatorId?: string | null; chairId?: string | null }): Promise<void>;
  
  // Metadata operations - Topic Areas
  getTopicAreas(conventionId: string): Promise<TopicArea[]>;
  createTopicArea(data: InsertTopicArea): Promise<TopicArea>;
  deleteTopicArea(id: string, conventionId: string): Promise<void>;
  bulkCreateTopicAreas(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }>;
  
  // Metadata operations - Genres
  getGenres(conventionId: string): Promise<Genre[]>;
  createGenre(data: InsertGenre): Promise<Genre>;
  deleteGenre(id: string, conventionId: string): Promise<void>;
  bulkCreateGenres(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }>;
  
  // Metadata operations - Critical Methodologies
  getMethodologies(conventionId: string): Promise<Methodology[]>;
  createMethodology(data: InsertMethodology): Promise<Methodology>;
  deleteMethodology(id: string, conventionId: string): Promise<void>;
  bulkCreateMethodologies(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }>;
  
  // Metadata operations - Themes
  getThemes(conventionId: string): Promise<Theme[]>;
  createTheme(data: InsertTheme): Promise<Theme>;
  deleteTheme(id: string, conventionId: string): Promise<void>;
  bulkCreateThemes(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }>;
  
  // Metadata operations - Authors
  getAuthors(conventionId: string): Promise<Author[]>;
  createAuthor(data: InsertAuthor): Promise<Author>;
  deleteAuthor(id: string, conventionId: string): Promise<void>;
  bulkCreateAuthors(conventionId: string, names: string[]): Promise<{ created: Author[]; duplicates: string[] }>;
  
  // Paper operations with metadata
  getAllConventionPapers(conventionId: string): Promise<Paper[]>;
  bulkCreatePapers(conventionId: string, papersData: InsertPaper[]): Promise<{ created: Paper[]; errors: { row: number; error: string }[] }>;
  
  // Room operations
  getRooms(conventionId: string): Promise<Room[]>;
  getRoom(id: string, conventionId: string): Promise<Room | undefined>;
  createRoom(data: InsertRoom): Promise<Room>;
  updateRoom(id: string, conventionId: string, data: Partial<InsertRoom>): Promise<Room | undefined>;
  deleteRoom(id: string, conventionId: string): Promise<void>;
  
  // Room availability operations
  getRoomAvailability(conventionId: string): Promise<RoomAvailability[]>;
  getRoomAvailabilityByRoom(roomId: string, conventionId: string): Promise<RoomAvailability[]>;
  createRoomAvailability(data: InsertRoomAvailability): Promise<RoomAvailability>;
  updateRoomAvailability(id: string, conventionId: string, data: Partial<InsertRoomAvailability>): Promise<RoomAvailability | undefined>;
  deleteRoomAvailability(id: string, conventionId: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserByEmailWithPassword(email: string): Promise<{ password: string } & User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (!user) return undefined;
    return user as { password: string } & User;
  }

  async createUser(email: string, password: string, firstName: string, lastName: string): Promise<User> {
    const [newUser] = await db.insert(users).values({
      email,
      password,
      firstName,
      lastName,
    }).returning();
    
    const { password: _, ...userWithoutPassword } = newUser;
    return userWithoutPassword as User;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // Convention operations
  async getConventions(userId: string): Promise<ConventionWithDetails[]> {
    const results = await db
      .select({
        convention: conventions,
        sessionCount: sql<number>`count(distinct ${conventionSessions.id})`.as('session_count'),
        paperCount: sql<number>`count(distinct ${papers.id})`.as('paper_count'),
      })
      .from(conventions)
      .leftJoin(conventionSessions, eq(conventions.id, conventionSessions.conventionId))
      .leftJoin(papers, eq(conventions.id, papers.conventionId))
      .where(
        or(
          eq(conventions.userId, userId),
          sql`EXISTS (
            SELECT 1 FROM ${conventionCollaborators}
            WHERE ${conventionCollaborators.conventionId} = ${conventions.id}
            AND ${conventionCollaborators.userId} = ${userId}
          )`
        )
      )
      .groupBy(conventions.id)
      .orderBy(desc(conventions.updatedAt));

    return results.map(r => ({
      ...r.convention,
      sessionCount: Number(r.sessionCount),
      paperCount: Number(r.paperCount),
    }));
  }

  async getConvention(id: string): Promise<ConventionWithDetails | undefined> {
    const [result] = await db
      .select({
        convention: conventions,
        sessionCount: sql<number>`count(distinct ${conventionSessions.id})`.as('session_count'),
        paperCount: sql<number>`count(distinct ${papers.id})`.as('paper_count'),
      })
      .from(conventions)
      .leftJoin(conventionSessions, eq(conventions.id, conventionSessions.conventionId))
      .leftJoin(papers, eq(conventions.id, papers.conventionId))
      .where(eq(conventions.id, id))
      .groupBy(conventions.id);

    if (!result) return undefined;

    return {
      ...result.convention,
      sessionCount: Number(result.sessionCount),
      paperCount: Number(result.paperCount),
    };
  }

  async createConvention(userId: string, data: InsertConvention): Promise<Convention> {
    const [convention] = await db
      .insert(conventions)
      .values({ ...data, userId })
      .returning();
    return convention;
  }

  async updateConvention(id: string, data: Partial<InsertConvention>): Promise<Convention | undefined> {
    const [convention] = await db
      .update(conventions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(conventions.id, id))
      .returning();
    return convention;
  }

  async deleteConvention(id: string): Promise<void> {
    await db.delete(conventions).where(eq(conventions.id, id));
  }

  // Room map operations
  async uploadRoomMap(conventionId: string, pdfBuffer: Buffer): Promise<void> {
    await db
      .update(conventions)
      .set({ roomMapPdf: pdfBuffer, updatedAt: new Date() })
      .where(eq(conventions.id, conventionId));
  }

  async getRoomMap(conventionId: string): Promise<Buffer | null> {
    const result = await db
      .select({ roomMapPdf: conventions.roomMapPdf })
      .from(conventions)
      .where(eq(conventions.id, conventionId))
      .limit(1);
    
    return result[0]?.roomMapPdf || null;
  }

  // Session operations
  async getSessions(conventionId: string): Promise<SessionWithPapers[]> {
    const allSessions = await db
      .select()
      .from(conventionSessions)
      .where(eq(conventionSessions.conventionId, conventionId))
      .orderBy(conventionSessions.createdAt);

    const sessionIds = allSessions.map(s => s.id);
    const allPapers = sessionIds.length > 0
      ? await db
          .select()
          .from(papers)
          .where(inArray(papers.sessionId, sessionIds))
          .orderBy(papers.order, papers.createdAt)
      : [];

    const allPresenters = sessionIds.length > 0
      ? await db
          .select()
          .from(roundtablePresenters)
          .where(inArray(roundtablePresenters.sessionId, sessionIds))
          .orderBy(roundtablePresenters.displayOrder, roundtablePresenters.createdAt)
      : [];

    const allRoleAssignments = sessionIds.length > 0
      ? await db
          .select({
            assignment: sessionRoleAssignments,
            person: conventionPeople,
          })
          .from(sessionRoleAssignments)
          .innerJoin(conventionPeople, eq(sessionRoleAssignments.personId, conventionPeople.id))
          .where(inArray(sessionRoleAssignments.sessionId, sessionIds))
          .orderBy(
            sql`CASE WHEN ${sessionRoleAssignments.role} = 'moderator' THEN 0 ELSE 1 END`,
            sessionRoleAssignments.displayOrder
          )
      : [];

    return allSessions.map(session => ({
      ...session,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
      papers: allPapers.filter(p => p.sessionId === session.id),
      presenters: allPresenters.filter(p => p.sessionId === session.id),
      roleAssignments: allRoleAssignments
        .filter(r => r.assignment.sessionId === session.id)
        .map(r => ({ ...r.assignment, person: r.person })),
    }));
  }

  async getSession(id: string): Promise<SessionWithPapers | undefined> {
    const [session] = await db
      .select()
      .from(conventionSessions)
      .where(eq(conventionSessions.id, id));

    if (!session) return undefined;

    const sessionPapers = await db
      .select()
      .from(papers)
      .where(eq(papers.sessionId, id))
      .orderBy(papers.order, papers.createdAt);

    const sessionPresenters = await db
      .select()
      .from(roundtablePresenters)
      .where(eq(roundtablePresenters.sessionId, id))
      .orderBy(roundtablePresenters.displayOrder, roundtablePresenters.createdAt);

    const roleAssignments = await db
      .select({
        assignment: sessionRoleAssignments,
        person: conventionPeople,
      })
      .from(sessionRoleAssignments)
      .innerJoin(conventionPeople, eq(sessionRoleAssignments.personId, conventionPeople.id))
      .where(eq(sessionRoleAssignments.sessionId, id))
      .orderBy(
        sql`CASE WHEN ${sessionRoleAssignments.role} = 'moderator' THEN 0 ELSE 1 END`,
        sessionRoleAssignments.displayOrder
      );

    return {
      ...session,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
      papers: sessionPapers,
      presenters: sessionPresenters,
      roleAssignments: roleAssignments.map(r => ({ ...r.assignment, person: r.person })),
    };
  }

  async createSession(data: InsertSession): Promise<ConventionSession> {
    const normalizedData = {
      ...data,
      startTime: normalizeTime(data.startTime),
      endTime: normalizeTime(data.endTime),
    };
    const [session] = await db
      .insert(conventionSessions)
      .values(normalizedData)
      .returning();
    return {
      ...session,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
    };
  }

  async bulkCreateSessions(sessions: InsertSession[]): Promise<ConventionSession[]> {
    if (sessions.length === 0) return [];
    
    const normalizedSessions = sessions.map(data => ({
      ...data,
      startTime: normalizeTime(data.startTime),
      endTime: normalizeTime(data.endTime),
    }));
    
    const createdSessions = await db
      .insert(conventionSessions)
      .values(normalizedSessions)
      .returning();
    
    return createdSessions.map(session => ({
      ...session,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
    }));
  }

  async updateSession(id: string, data: Partial<InsertSession>): Promise<ConventionSession | undefined> {
    const normalizedData = {
      ...data,
      startTime: data.startTime !== undefined ? normalizeTime(data.startTime) : undefined,
      endTime: data.endTime !== undefined ? normalizeTime(data.endTime) : undefined,
    };
    const [session] = await db
      .update(conventionSessions)
      .set({ ...normalizedData, updatedAt: new Date() })
      .where(eq(conventionSessions.id, id))
      .returning();
    return session ? {
      ...session,
      startTime: normalizeTime(session.startTime),
      endTime: normalizeTime(session.endTime),
    } : undefined;
  }

  async deleteSession(id: string): Promise<void> {
    await db.delete(conventionSessions).where(eq(conventionSessions.id, id));
  }

  // Paper operations
  async getPapers(sessionId: string): Promise<Paper[]> {
    const results = await db
      .select()
      .from(papers)
      .where(eq(papers.sessionId, sessionId));
    
    // Sort by order (nulls last), then createdAt
    return results.sort((a, b) => {
      if (a.order === null && b.order === null) return new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime();
      if (a.order === null) return 1;
      if (b.order === null) return -1;
      return a.order - b.order;
    });
  }

  async createPaper(data: InsertPaper): Promise<Paper> {
    const [paper] = await db
      .insert(papers)
      .values(data)
      .returning();
    return paper;
  }

  async updatePaper(id: string, data: Partial<InsertPaper>): Promise<Paper | undefined> {
    const updateData: Record<string, any> = {};
    
    if (data.sessionId !== undefined) updateData.sessionId = data.sessionId;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.authors !== undefined) updateData.authors = data.authors;
    if (data.presenter !== undefined) updateData.presenter = data.presenter;
    if (data.duration !== undefined) updateData.duration = data.duration;
    if (data.topicAreaId !== undefined) updateData.topicAreaId = data.topicAreaId;
    if (data.genreId !== undefined) updateData.genreId = data.genreId;
    if (data.methodologyId !== undefined) updateData.methodologyId = data.methodologyId;
    if (data.theme1Id !== undefined) updateData.theme1Id = data.theme1Id;
    if (data.theme2Id !== undefined) updateData.theme2Id = data.theme2Id;
    if (data.theme3Id !== undefined) updateData.theme3Id = data.theme3Id;
    
    const [paper] = await db
      .update(papers)
      .set(updateData)
      .where(eq(papers.id, id))
      .returning();
    return paper;
  }

  async deletePaper(id: string): Promise<void> {
    await db.delete(papers).where(eq(papers.id, id));
  }

  async reorderSessionPapers(sessionId: string, orderedPaperIds: string[]): Promise<void> {
    // Update each paper's order based on its position in the array
    for (let i = 0; i < orderedPaperIds.length; i++) {
      await db
        .update(papers)
        .set({ order: i })
        .where(eq(papers.id, orderedPaperIds[i]));
    }
  }

  async bulkAssignPapers(conventionId: string, paperIds: string[], sessionId: string | null): Promise<{ assigned: string[]; failed: { id: string; reason: string }[] }> {
    const assigned: string[] = [];
    const failed: { id: string; reason: string }[] = [];

    // Validate session belongs to convention if assigning
    if (sessionId) {
      const session = await this.getSession(sessionId);
      if (!session) {
        return { assigned: [], failed: paperIds.map(id => ({ id, reason: "Session not found" })) };
      }
      if (session.conventionId !== conventionId) {
        return { assigned: [], failed: paperIds.map(id => ({ id, reason: "Session must belong to the same convention" })) };
      }
    }

    // Process each paper
    for (const paperId of paperIds) {
      try {
        const [paper] = await db
          .select()
          .from(papers)
          .where(eq(papers.id, paperId));

        if (!paper) {
          failed.push({ id: paperId, reason: "Paper not found" });
          continue;
        }

        if (paper.conventionId !== conventionId) {
          failed.push({ id: paperId, reason: "Paper does not belong to this convention" });
          continue;
        }

        // Only allow assigning unscheduled papers (enforce explicit unscheduling workflow)
        if (sessionId && paper.sessionId) {
          failed.push({ id: paperId, reason: "Paper is already assigned to a session. Unassign it first." });
          continue;
        }

        // Update the paper's session assignment
        await db
          .update(papers)
          .set({ sessionId })
          .where(eq(papers.id, paperId));

        assigned.push(paperId);
      } catch (error) {
        failed.push({ id: paperId, reason: "Database error" });
      }
    }

    return { assigned, failed };
  }

  // Roundtable presenter operations
  async getRoundtablePresenters(sessionId: string): Promise<RoundtablePresenter[]> {
    const results = await db
      .select()
      .from(roundtablePresenters)
      .where(eq(roundtablePresenters.sessionId, sessionId));
    
    // Sort by display order, with organizer first
    return results.sort((a, b) => {
      if (a.isOrganizer && !b.isOrganizer) return -1;
      if (!a.isOrganizer && b.isOrganizer) return 1;
      return (a.displayOrder || 0) - (b.displayOrder || 0);
    });
  }

  async createRoundtablePresenter(data: InsertRoundtablePresenter): Promise<RoundtablePresenter> {
    const [presenter] = await db
      .insert(roundtablePresenters)
      .values(data)
      .returning();
    return presenter;
  }

  async updateRoundtablePresenter(id: string, data: Partial<InsertRoundtablePresenter>): Promise<RoundtablePresenter | undefined> {
    const [updated] = await db
      .update(roundtablePresenters)
      .set(data)
      .where(eq(roundtablePresenters.id, id))
      .returning();
    return updated;
  }

  async deleteRoundtablePresenter(id: string): Promise<void> {
    await db.delete(roundtablePresenters).where(eq(roundtablePresenters.id, id));
  }

  async reorderRoundtablePresenters(sessionId: string, orderedPresenterIds: string[]): Promise<void> {
    // Update each presenter's display order based on its position in the array
    for (let i = 0; i < orderedPresenterIds.length; i++) {
      await db
        .update(roundtablePresenters)
        .set({ displayOrder: i })
        .where(eq(roundtablePresenters.id, orderedPresenterIds[i]));
    }
  }

  // Schedule operations
  async getSchedule(conventionId: string): Promise<TimeSlotWithSessions[]> {
    const slots = await db
      .select()
      .from(timeSlots)
      .where(eq(timeSlots.conventionId, conventionId))
      .orderBy(timeSlots.day, timeSlots.order);

    const slotIds = slots.map(s => s.id);
    const sessions = slotIds.length > 0
      ? await db
          .select()
          .from(conventionSessions)
          .where(inArray(conventionSessions.timeSlotId, slotIds))
      : [];

    return slots.map(slot => ({
      ...slot,
      sessions: sessions.filter(s => s.timeSlotId === slot.id),
    }));
  }

  async getTimeSlot(id: string): Promise<TimeSlot | undefined> {
    return await db.query.timeSlots.findFirst({
      where: eq(timeSlots.id, id),
    });
  }

  async createTimeSlot(data: InsertTimeSlot): Promise<TimeSlot> {
    const [slot] = await db
      .insert(timeSlots)
      .values(data)
      .returning();
    return slot;
  }

  async updateTimeSlot(id: string, data: Partial<InsertTimeSlot>): Promise<TimeSlot | undefined> {
    // Build update object, normalizing times if provided
    const updateData: Record<string, any> = {};
    
    if (data.label !== undefined) updateData.label = data.label;
    if (data.day !== undefined) updateData.day = data.day;
    if (data.order !== undefined) updateData.order = data.order;
    if (data.maxConcurrentSessions !== undefined) updateData.maxConcurrentSessions = data.maxConcurrentSessions;
    if (data.startTime !== undefined) updateData.startTime = normalizeTime(data.startTime);
    if (data.endTime !== undefined) updateData.endTime = normalizeTime(data.endTime);
    
    const [slot] = await db
      .update(timeSlots)
      .set(updateData)
      .where(eq(timeSlots.id, id))
      .returning();
    return slot;
  }

  async deleteTimeSlot(id: string): Promise<void> {
    await db.delete(timeSlots).where(eq(timeSlots.id, id));
  }

  async initializeSchedule(conventionId: string): Promise<void> {
    const convention = await this.getConvention(conventionId);
    if (!convention) throw new Error("Convention not found");

    // Delete existing time slots for this convention
    await db.delete(timeSlots).where(eq(timeSlots.conventionId, conventionId));

    // Generate default time slots based on convention days
    const defaultSlots = [
      { label: "Morning Session 1", startTime: "09:00", endTime: "10:30", order: 0 },
      { label: "Morning Session 2", startTime: "11:00", endTime: "12:30", order: 1 },
      { label: "Lunch Break", startTime: "12:30", endTime: "14:00", order: 2 },
      { label: "Afternoon Session 1", startTime: "14:00", endTime: "15:30", order: 3 },
      { label: "Afternoon Session 2", startTime: "16:00", endTime: "17:30", order: 4 },
    ];

    for (let day = 1; day <= convention.days; day++) {
      for (const slot of defaultSlots) {
        await db.insert(timeSlots).values({
          conventionId,
          day,
          label: slot.label,
          startTime: slot.startTime,
          endTime: slot.endTime,
          order: slot.order,
        });
      }
    }
  }

  async assignSession(sessionId: string, timeSlotId: string, slotIndex: number | null, roomId?: string | null): Promise<ConventionSession> {
    // Use a transaction to prevent race conditions
    return await db.transaction(async (tx) => {
      // Get the session to check convention ownership - use FOR UPDATE to lock the row
      const session = await tx.query.conventionSessions.findFirst({
        where: eq(conventionSessions.id, sessionId),
      });
      if (!session) {
        throw new Error("Session not found");
      }

      // Get the time slot to check capacity and convention ownership
      const timeSlot = await tx.query.timeSlots.findFirst({
        where: eq(timeSlots.id, timeSlotId),
      });
      if (!timeSlot) {
        throw new Error("Time slot not found");
      }

      // Validate time slot belongs to same convention
      if (timeSlot.conventionId !== session.conventionId) {
        throw new Error("Time slot does not belong to this convention");
      }

      // Validate slotIndex is within valid range
      const maxConcurrent = timeSlot.maxConcurrentSessions || 1;
      if (slotIndex !== null && (slotIndex < 0 || slotIndex >= maxConcurrent)) {
        throw new Error(`Slot index must be between 0 and ${maxConcurrent - 1}`);
      }

      // Check slot capacity - count current assignments (excluding this session if reassigning)
      const currentAssignments = await tx.query.conventionSessions.findMany({
        where: and(
          eq(conventionSessions.timeSlotId, timeSlotId),
          not(eq(conventionSessions.id, sessionId))
        ),
      });

      if (currentAssignments.length >= maxConcurrent) {
        throw new Error(`Time slot is full (${maxConcurrent} max concurrent sessions)`);
      }

      // Check for slotIndex collision if slotIndex is specified
      if (slotIndex !== null) {
        const indexConflict = currentAssignments.find(s => s.slotIndex === slotIndex);
        if (indexConflict) {
          throw new Error(`Slot index ${slotIndex} is already occupied in this time slot`);
        }
      }

      // Determine the final roomId - use provided roomId or keep existing
      const finalRoomId = roomId !== undefined ? roomId : session.roomId;

      // If there's a room assignment (new or existing), validate it against the target time slot
      if (finalRoomId) {
        const room = await tx.query.rooms.findFirst({
          where: eq(rooms.id, finalRoomId),
        });

        if (!room) {
          throw new Error("Room not found");
        }

        // Check convention ownership
        if (room.conventionId !== session.conventionId) {
          throw new Error("Room does not belong to this convention");
        }

        // Check room type compatibility
        const sessionType = session.type;
        const roomType = room.type;
        
        // Single-event rooms (keynote, ceremony) should only host single-event sessions
        if (roomType === "single-event" && sessionType !== "keynote" && sessionType !== "ceremony" && sessionType !== "plenary") {
          throw new Error("This room is designated for keynotes and special events only");
        }

        // Concurrent rooms should not host single-event sessions if there are better options
        if (roomType === "concurrent" && (sessionType === "keynote" || sessionType === "ceremony")) {
          // This is a warning rather than an error - allowed but not ideal
          console.warn(`Warning: Assigning ${sessionType} to a concurrent session room`);
        }

        // Check for double-booking - ensure room isn't already assigned to another session in this time slot
        const conflictingSession = await tx.query.conventionSessions.findFirst({
          where: and(
            eq(conventionSessions.roomId, finalRoomId),
            eq(conventionSessions.timeSlotId, timeSlotId),
            not(eq(conventionSessions.id, sessionId))
          ),
        });

        if (conflictingSession) {
          throw new Error("This room is already assigned to another session in this time slot");
        }
      }

      const updateData: any = {
        timeSlotId,
        slotIndex,
        updatedAt: new Date(),
      };
      
      // Update roomId if explicitly provided
      if (roomId !== undefined) {
        updateData.roomId = roomId;
      }
      
      const [updatedSession] = await tx
        .update(conventionSessions)
        .set(updateData)
        .where(eq(conventionSessions.id, sessionId))
        .returning();
      return updatedSession;
    });
  }

  async unassignSession(sessionId: string): Promise<ConventionSession> {
    const [session] = await db
      .update(conventionSessions)
      .set({
        timeSlotId: null,
        slotIndex: null,
        roomId: null,
        updatedAt: new Date(),
      })
      .where(eq(conventionSessions.id, sessionId))
      .returning();
    return session;
  }

  // Stats
  async getConventionStats(conventionId: string): Promise<any> {
    const [stats] = await db
      .select({
        totalSessions: sql<number>`count(distinct ${conventionSessions.id})`.as('total_sessions'),
        totalPapers: sql<number>`count(distinct ${papers.id})`.as('total_papers'),
        // Count unique time blocks based on sessions' actual day+start+end times
        // Only counts sessions that have been scheduled (have day, startTime, endTime)
        totalTimeBlocks: sql<number>`count(distinct case when ${conventionSessions.day} is not null and ${conventionSessions.startTime} is not null and ${conventionSessions.endTime} is not null then concat(${conventionSessions.day}, '-', ${conventionSessions.startTime}, '-', ${conventionSessions.endTime}) end)`.as('total_time_blocks'),
      })
      .from(conventions)
      .leftJoin(conventionSessions, eq(conventions.id, conventionSessions.conventionId))
      .leftJoin(papers, eq(conventions.id, papers.conventionId))
      .where(eq(conventions.id, conventionId))
      .groupBy(conventions.id);

    const sessionsByType = await db
      .select({
        type: conventionSessions.type,
        count: sql<number>`count(*)`.as('count'),
      })
      .from(conventionSessions)
      .where(eq(conventionSessions.conventionId, conventionId))
      .groupBy(conventionSessions.type);

    const typeCounts = sessionsByType.reduce((acc, { type, count }) => {
      acc[type] = Number(count);
      return acc;
    }, {} as Record<string, number>);

    const totalSessions = Number(stats.totalSessions);
    const totalTimeBlocks = Number(stats.totalTimeBlocks);

    return {
      totalSessions,
      totalPapers: Number(stats.totalPapers),
      totalTimeBlocks,
      sessionsByType: typeCounts,
      roomsRequired: totalSessions > 0 ? Math.max(...Object.values(typeCounts)) : 0,
      averageSessionsPerBlock: totalTimeBlocks > 0 ? totalSessions / totalTimeBlocks : 0,
    };
  }

  async getCapacityPlanningData(conventionId: string): Promise<any> {
    // Get papers grouped by metadata
    const papersByTopicArea = await db
      .select({
        metadataId: papers.topicAreaId,
        metadataName: topicAreas.name,
        count: sql<number>`count(*)`.as('count'),
        avgDuration: sql<number>`avg(${papers.duration})`.as('avg_duration'),
      })
      .from(papers)
      .innerJoin(topicAreas, eq(papers.topicAreaId, topicAreas.id))
      .where(eq(papers.conventionId, conventionId))
      .groupBy(papers.topicAreaId, topicAreas.name);

    const papersByGenre = await db
      .select({
        metadataId: papers.genreId,
        metadataName: genres.name,
        count: sql<number>`count(*)`.as('count'),
      })
      .from(papers)
      .innerJoin(genres, eq(papers.genreId, genres.id))
      .where(eq(papers.conventionId, conventionId))
      .groupBy(papers.genreId, genres.name);

    const papersByMethodology = await db
      .select({
        metadataId: papers.methodologyId,
        metadataName: criticalMethodologies.name,
        count: sql<number>`count(*)`.as('count'),
      })
      .from(papers)
      .innerJoin(criticalMethodologies, eq(papers.methodologyId, criticalMethodologies.id))
      .where(eq(papers.conventionId, conventionId))
      .groupBy(papers.methodologyId, criticalMethodologies.name);

    // Get session distribution
    const sessionDistribution = await db
      .select({
        type: conventionSessions.type,
        count: sql<number>`count(*)`.as('count'),
        assigned: sql<number>`count(${conventionSessions.timeSlotId})`.as('assigned'),
      })
      .from(conventionSessions)
      .where(eq(conventionSessions.conventionId, conventionId))
      .groupBy(conventionSessions.type);

    return {
      papersByTopicArea: papersByTopicArea.map(p => ({
        id: p.metadataId,
        name: p.metadataName,
        count: Number(p.count),
        avgDuration: Number(p.avgDuration) || 20,
      })),
      papersByGenre: papersByGenre.map(p => ({
        id: p.metadataId,
        name: p.metadataName,
        count: Number(p.count),
      })),
      papersByMethodology: papersByMethodology.map(p => ({
        id: p.metadataId,
        name: p.metadataName,
        count: Number(p.count),
      })),
      sessionDistribution: sessionDistribution.map(s => ({
        type: s.type,
        count: Number(s.count),
        assigned: Number(s.assigned),
      })),
    };
  }

  // Collaborator operations
  async getCollaborators(conventionId: string): Promise<(Collaborator & { user: User })[]> {
    const results = await db
      .select({
        collaborator: conventionCollaborators,
        user: users,
      })
      .from(conventionCollaborators)
      .innerJoin(users, eq(conventionCollaborators.userId, users.id))
      .where(eq(conventionCollaborators.conventionId, conventionId));
    
    return results.map((r) => ({ ...r.collaborator, user: r.user }));
  }

  async addCollaborator(data: InsertCollaborator): Promise<Collaborator> {
    const [collaborator] = await db
      .insert(conventionCollaborators)
      .values(data)
      .returning();
    return collaborator;
  }

  async getCollaborator(id: string): Promise<Collaborator | undefined> {
    const [collaborator] = await db
      .select()
      .from(conventionCollaborators)
      .where(eq(conventionCollaborators.id, id));
    return collaborator;
  }

  async removeCollaborator(id: string): Promise<void> {
    await db.delete(conventionCollaborators).where(eq(conventionCollaborators.id, id));
  }

  async updateCollaboratorRole(id: string, role: string): Promise<Collaborator | undefined> {
    const [collaborator] = await db
      .update(conventionCollaborators)
      .set({ role })
      .where(eq(conventionCollaborators.id, id))
      .returning();
    return collaborator;
  }

  async checkUserAccess(conventionId: string, userId: string): Promise<{ hasAccess: boolean; role: string | null; isOwner: boolean }> {
    const [convention] = await db
      .select()
      .from(conventions)
      .where(eq(conventions.id, conventionId));
    
    if (!convention) {
      return { hasAccess: false, role: null, isOwner: false };
    }

    const isOwner = convention.userId === userId;
    if (isOwner) {
      return { hasAccess: true, role: "owner", isOwner: true };
    }

    const [collaborator] = await db
      .select()
      .from(conventionCollaborators)
      .where(
        and(
          eq(conventionCollaborators.conventionId, conventionId),
          eq(conventionCollaborators.userId, userId)
        )
      );

    if (collaborator) {
      return { hasAccess: true, role: collaborator.role, isOwner: false };
    }

    return { hasAccess: false, role: null, isOwner: false };
  }

  // People directory operations
  async getPeople(conventionId: string): Promise<Person[]> {
    const people = await db
      .select()
      .from(conventionPeople)
      .where(eq(conventionPeople.conventionId, conventionId))
      .orderBy(conventionPeople.fullName);
    return people;
  }

  async getPerson(id: string, conventionId: string): Promise<Person | undefined> {
    const [person] = await db
      .select()
      .from(conventionPeople)
      .where(
        and(
          eq(conventionPeople.id, id),
          eq(conventionPeople.conventionId, conventionId)
        )
      );
    return person;
  }

  async createPerson(data: InsertPerson): Promise<Person> {
    const [person] = await db
      .insert(conventionPeople)
      .values(data)
      .returning();
    return person;
  }

  async updatePerson(id: string, conventionId: string, data: Partial<InsertPerson>): Promise<Person | undefined> {
    // Remove conventionId from data to prevent changing it
    const { conventionId: _, ...safeData } = data;
    
    const [person] = await db
      .update(conventionPeople)
      .set({ ...safeData, updatedAt: new Date() })
      .where(
        and(
          eq(conventionPeople.id, id),
          eq(conventionPeople.conventionId, conventionId)
        )
      )
      .returning();
    return person;
  }

  async deletePerson(id: string, conventionId: string): Promise<void> {
    // Use transaction to check assignments and delete atomically
    await db.transaction(async (tx) => {
      // Verify person belongs to this convention
      const [person] = await tx
        .select()
        .from(conventionPeople)
        .where(
          and(
            eq(conventionPeople.id, id),
            eq(conventionPeople.conventionId, conventionId)
          )
        );

      if (!person) {
        throw new Error("Person not found or does not belong to this convention");
      }

      // Check if person is assigned to any sessions
      const assignments = await tx
        .select()
        .from(sessionRoleAssignments)
        .where(eq(sessionRoleAssignments.personId, id))
        .limit(1);

      if (assignments.length > 0) {
        throw new Error("Cannot delete person who is assigned to sessions");
      }

      // Safe to delete
      await tx
        .delete(conventionPeople)
        .where(
          and(
            eq(conventionPeople.id, id),
            eq(conventionPeople.conventionId, conventionId)
          )
        );
    });
  }

  // Session role assignment operations
  async getSessionRoles(sessionId: string): Promise<(RoleAssignment & { person: Person })[]> {
    const results = await db
      .select({
        assignment: sessionRoleAssignments,
        person: conventionPeople,
      })
      .from(sessionRoleAssignments)
      .innerJoin(conventionPeople, eq(sessionRoleAssignments.personId, conventionPeople.id))
      .where(eq(sessionRoleAssignments.sessionId, sessionId))
      .orderBy(
        // Moderator first using CASE to ensure correct ordering
        sql`CASE WHEN ${sessionRoleAssignments.role} = 'moderator' THEN 0 ELSE 1 END`,
        sessionRoleAssignments.displayOrder
      );

    return results.map((r) => ({ ...r.assignment, person: r.person }));
  }

  async setSessionModerator(sessionId: string, personId: string): Promise<RoleAssignment> {
    // Use transaction to atomically replace moderator
    return await db.transaction(async (tx) => {
      // Verify person and session belong to same convention
      const [person] = await tx
        .select()
        .from(conventionPeople)
        .where(eq(conventionPeople.id, personId));
      
      if (!person) {
        throw new Error("Person not found");
      }

      const [session] = await tx
        .select()
        .from(conventionSessions)
        .where(eq(conventionSessions.id, sessionId));
      
      if (!session) {
        throw new Error("Session not found");
      }

      if (person.conventionId !== session.conventionId) {
        throw new Error("Person and session must belong to same convention");
      }

      // Check if this person is already assigned as chair
      const [existingAsChair] = await tx
        .select()
        .from(sessionRoleAssignments)
        .where(
          and(
            eq(sessionRoleAssignments.sessionId, sessionId),
            eq(sessionRoleAssignments.personId, personId),
            eq(sessionRoleAssignments.role, "chair")
          )
        )
        .limit(1);

      if (existingAsChair) {
        throw new Error("Person is already assigned as a chair to this session");
      }

      // Delete existing moderator
      await tx
        .delete(sessionRoleAssignments)
        .where(
          and(
            eq(sessionRoleAssignments.sessionId, sessionId),
            eq(sessionRoleAssignments.role, "moderator")
          )
        );

      // Insert new moderator
      const [assignment] = await tx
        .insert(sessionRoleAssignments)
        .values({
          sessionId,
          personId,
          role: "moderator",
          displayOrder: 0,
        })
        .returning();

      return assignment;
    });
  }

  async clearSessionModerator(sessionId: string): Promise<void> {
    await db
      .delete(sessionRoleAssignments)
      .where(
        and(
          eq(sessionRoleAssignments.sessionId, sessionId),
          eq(sessionRoleAssignments.role, "moderator")
        )
      );
  }

  async addSessionChair(sessionId: string, personId: string, displayOrder?: number): Promise<RoleAssignment> {
    return await db.transaction(async (tx) => {
      // Verify person and session belong to same convention
      const [person] = await tx
        .select()
        .from(conventionPeople)
        .where(eq(conventionPeople.id, personId));
      
      if (!person) {
        throw new Error("Person not found");
      }

      const [session] = await tx
        .select()
        .from(conventionSessions)
        .where(eq(conventionSessions.id, sessionId));
      
      if (!session) {
        throw new Error("Session not found");
      }

      if (person.conventionId !== session.conventionId) {
        throw new Error("Person and session must belong to same convention");
      }

      // Check for duplicate assignment
      const [existing] = await tx
        .select()
        .from(sessionRoleAssignments)
        .where(
          and(
            eq(sessionRoleAssignments.sessionId, sessionId),
            eq(sessionRoleAssignments.personId, personId)
          )
        )
        .limit(1);

      if (existing) {
        throw new Error("Person is already assigned to this session");
      }

      // If displayOrder not provided, calculate it
      let finalDisplayOrder = displayOrder;
      if (finalDisplayOrder === undefined) {
        const [result] = await tx
          .select({ maxOrder: sql<number>`COALESCE(MAX(${sessionRoleAssignments.displayOrder}), -1)` })
          .from(sessionRoleAssignments)
          .where(
            and(
              eq(sessionRoleAssignments.sessionId, sessionId),
              eq(sessionRoleAssignments.role, "chair")
            )
          );
        finalDisplayOrder = (result?.maxOrder ?? -1) + 1;
      }

      // Insert chair assignment
      const [assignment] = await tx
        .insert(sessionRoleAssignments)
        .values({
          sessionId,
          personId,
          role: "chair",
          displayOrder: finalDisplayOrder,
        })
        .returning();

      return assignment;
    });
  }

  async removeRoleAssignment(id: string): Promise<void> {
    await db
      .delete(sessionRoleAssignments)
      .where(eq(sessionRoleAssignments.id, id));
  }

  async reorderSessionChairs(sessionId: string, orderedAssignmentIds: string[]): Promise<void> {
    await db.transaction(async (tx) => {
      // Validate all IDs belong to this session and are chairs
      const assignments = await tx
        .select()
        .from(sessionRoleAssignments)
        .where(
          and(
            eq(sessionRoleAssignments.sessionId, sessionId),
            inArray(sessionRoleAssignments.id, orderedAssignmentIds),
            eq(sessionRoleAssignments.role, "chair")
          )
        );

      if (assignments.length !== orderedAssignmentIds.length) {
        throw new Error("Some assignment IDs are invalid or not chairs");
      }

      // Update displayOrder for each assignment
      for (let i = 0; i < orderedAssignmentIds.length; i++) {
        await tx
          .update(sessionRoleAssignments)
          .set({ displayOrder: i })
          .where(eq(sessionRoleAssignments.id, orderedAssignmentIds[i]));
      }
    });
  }

  async updateSessionRoles(sessionId: string, roles: { moderatorId?: string | null; chairId?: string | null }): Promise<void> {
    await db.transaction(async (tx) => {
      // Get session to verify it exists
      const [session] = await tx
        .select()
        .from(conventionSessions)
        .where(eq(conventionSessions.id, sessionId))
        .limit(1);

      if (!session) {
        throw new Error("Session not found");
      }

      const updates: { moderator?: string | null; chair?: string | null } = {};

      // STEP 1: Clear all roles that will be updated (to allow swapping)
      if (roles.moderatorId !== undefined) {
        await tx
          .delete(sessionRoleAssignments)
          .where(
            and(
              eq(sessionRoleAssignments.sessionId, sessionId),
              eq(sessionRoleAssignments.role, "moderator")
            )
          );
      }

      if (roles.chairId !== undefined) {
        await tx
          .delete(sessionRoleAssignments)
          .where(
            and(
              eq(sessionRoleAssignments.sessionId, sessionId),
              eq(sessionRoleAssignments.role, "chair")
            )
          );
      }

      // STEP 2: Add new moderator if provided
      if (roles.moderatorId !== undefined && roles.moderatorId) {
        // Verify person exists and belongs to same convention
        const [person] = await tx
          .select()
          .from(conventionPeople)
          .where(eq(conventionPeople.id, roles.moderatorId))
          .limit(1);

        if (!person) {
          throw new Error("Moderator not found");
        }

        if (person.conventionId !== session.conventionId) {
          throw new Error("Moderator and session must belong to same convention");
        }

        // Check if person will be assigned as both moderator and chair (same request)
        if (roles.chairId === roles.moderatorId) {
          throw new Error("Same person cannot be both moderator and chair");
        }

        // Add new moderator
        await tx
          .insert(sessionRoleAssignments)
          .values({
            sessionId,
            personId: roles.moderatorId,
            role: "moderator",
            displayOrder: 0,
          });

        updates.moderator = person.fullName;
      } else if (roles.moderatorId !== undefined) {
        updates.moderator = null;
      }

      // STEP 3: Add new chair if provided
      if (roles.chairId !== undefined && roles.chairId) {
        // Verify person exists and belongs to same convention
        const [person] = await tx
          .select()
          .from(conventionPeople)
          .where(eq(conventionPeople.id, roles.chairId))
          .limit(1);

        if (!person) {
          throw new Error("Chair not found");
        }

        if (person.conventionId !== session.conventionId) {
          throw new Error("Chair and session must belong to same convention");
        }

        // No need to check if already moderator - we cleared roles first
        // Just verify not same person (already checked above)

        // Add new chair
        await tx
          .insert(sessionRoleAssignments)
          .values({
            sessionId,
            personId: roles.chairId,
            role: "chair",
            displayOrder: 0,
          });

        updates.chair = person.fullName;
      } else if (roles.chairId !== undefined) {
        updates.chair = null;
      }

      // Update text fields on session for backward compatibility (only if roles were modified)
      if (Object.keys(updates).length > 0) {
        await tx
          .update(conventionSessions)
          .set({
            ...updates,
            updatedAt: new Date(),
          })
          .where(eq(conventionSessions.id, sessionId));
      }
    });
  }

  // Topic Areas operations
  async getTopicAreas(conventionId: string): Promise<TopicArea[]> {
    return await db
      .select()
      .from(topicAreas)
      .where(eq(topicAreas.conventionId, conventionId))
      .orderBy(topicAreas.name);
  }

  async createTopicArea(data: InsertTopicArea): Promise<TopicArea> {
    const [topicArea] = await db
      .insert(topicAreas)
      .values(data)
      .returning();
    return topicArea;
  }

  async deleteTopicArea(id: string, conventionId: string): Promise<void> {
    await db
      .delete(topicAreas)
      .where(and(eq(topicAreas.id, id), eq(topicAreas.conventionId, conventionId)));
  }

  async bulkCreateTopicAreas(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }> {
    const duplicates: string[] = [];
    let created = 0;

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        await this.createTopicArea({ conventionId, name: trimmedName });
        created++;
      } catch (error: any) {
        // Unique constraint violation
        if (error.code === '23505') {
          duplicates.push(trimmedName);
        } else {
          throw error;
        }
      }
    }

    return { created, duplicates };
  }

  // Genres operations
  async getGenres(conventionId: string): Promise<Genre[]> {
    return await db
      .select()
      .from(genres)
      .where(eq(genres.conventionId, conventionId))
      .orderBy(genres.name);
  }

  async createGenre(data: InsertGenre): Promise<Genre> {
    const [genre] = await db
      .insert(genres)
      .values(data)
      .returning();
    return genre;
  }

  async deleteGenre(id: string, conventionId: string): Promise<void> {
    await db
      .delete(genres)
      .where(and(eq(genres.id, id), eq(genres.conventionId, conventionId)));
  }

  async bulkCreateGenres(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }> {
    const duplicates: string[] = [];
    let created = 0;

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        await this.createGenre({ conventionId, name: trimmedName });
        created++;
      } catch (error: any) {
        if (error.code === '23505') {
          duplicates.push(trimmedName);
        } else {
          throw error;
        }
      }
    }

    return { created, duplicates };
  }

  // Critical Methodologies operations
  async getMethodologies(conventionId: string): Promise<Methodology[]> {
    return await db
      .select()
      .from(criticalMethodologies)
      .where(eq(criticalMethodologies.conventionId, conventionId))
      .orderBy(criticalMethodologies.name);
  }

  async createMethodology(data: InsertMethodology): Promise<Methodology> {
    const [methodology] = await db
      .insert(criticalMethodologies)
      .values(data)
      .returning();
    return methodology;
  }

  async deleteMethodology(id: string, conventionId: string): Promise<void> {
    await db
      .delete(criticalMethodologies)
      .where(and(eq(criticalMethodologies.id, id), eq(criticalMethodologies.conventionId, conventionId)));
  }

  async bulkCreateMethodologies(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }> {
    const duplicates: string[] = [];
    let created = 0;

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        await this.createMethodology({ conventionId, name: trimmedName });
        created++;
      } catch (error: any) {
        if (error.code === '23505') {
          duplicates.push(trimmedName);
        } else {
          throw error;
        }
      }
    }

    return { created, duplicates };
  }

  // Themes operations
  async getThemes(conventionId: string): Promise<Theme[]> {
    return await db
      .select()
      .from(themes)
      .where(eq(themes.conventionId, conventionId))
      .orderBy(themes.name);
  }

  async createTheme(data: InsertTheme): Promise<Theme> {
    const [theme] = await db
      .insert(themes)
      .values(data)
      .returning();
    return theme;
  }

  async deleteTheme(id: string, conventionId: string): Promise<void> {
    await db
      .delete(themes)
      .where(and(eq(themes.id, id), eq(themes.conventionId, conventionId)));
  }

  async bulkCreateThemes(conventionId: string, names: string[]): Promise<{ created: number; duplicates: string[] }> {
    const duplicates: string[] = [];
    let created = 0;

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        await this.createTheme({ conventionId, name: trimmedName });
        created++;
      } catch (error: any) {
        if (error.code === '23505') {
          duplicates.push(trimmedName);
        } else {
          throw error;
        }
      }
    }

    return { created, duplicates };
  }

  // Authors operations
  async getAuthors(conventionId: string): Promise<Author[]> {
    return await db
      .select()
      .from(authors)
      .where(eq(authors.conventionId, conventionId))
      .orderBy(authors.name);
  }

  async createAuthor(data: InsertAuthor): Promise<Author> {
    const [author] = await db
      .insert(authors)
      .values(data)
      .returning();
    return author;
  }

  async deleteAuthor(id: string, conventionId: string): Promise<void> {
    const [deleted] = await db
      .delete(authors)
      .where(and(eq(authors.id, id), eq(authors.conventionId, conventionId)))
      .returning();
    
    if (!deleted) {
      throw new Error("Author not found or access denied");
    }
  }

  async bulkCreateAuthors(conventionId: string, names: string[]): Promise<{ created: Author[]; duplicates: string[] }> {
    const duplicates: string[] = [];
    const created: Author[] = [];

    for (const name of names) {
      const trimmedName = name.trim();
      if (!trimmedName) continue;

      try {
        const author = await this.createAuthor({ conventionId, name: trimmedName });
        created.push(author);
      } catch (error: any) {
        if (error.code === '23505') {
          duplicates.push(trimmedName);
        } else {
          throw error;
        }
      }
    }

    return { created, duplicates };
  }

  // Paper operations with metadata
  async getAllConventionPapers(conventionId: string): Promise<Paper[]> {
    return await db
      .select()
      .from(papers)
      .where(eq(papers.conventionId, conventionId))
      .orderBy(sql`COALESCE(${papers.order}, 999999)`, papers.title);
  }

  async bulkCreatePapers(conventionId: string, papersData: InsertPaper[]): Promise<{ created: Paper[]; errors: { row: number; error: string }[] }> {
    const created: Paper[] = [];
    const errors: { row: number; error: string }[] = [];

    await db.transaction(async (tx) => {
      for (let i = 0; i < papersData.length; i++) {
        try {
          const paperData = papersData[i];
          
          // Validate metadata IDs belong to this convention
          const [topicArea] = await tx
            .select()
            .from(topicAreas)
            .where(and(
              eq(topicAreas.id, paperData.topicAreaId),
              eq(topicAreas.conventionId, conventionId)
            ))
            .limit(1);
          
          if (!topicArea) {
            errors.push({ row: i + 1, error: `Topic Area not found in this convention` });
            continue; // Skip this paper, continue with others
          }

          const [genre] = await tx
            .select()
            .from(genres)
            .where(and(
              eq(genres.id, paperData.genreId),
              eq(genres.conventionId, conventionId)
            ))
            .limit(1);
          
          if (!genre) {
            errors.push({ row: i + 1, error: `Genre not found in this convention` });
            continue; // Skip this paper, continue with others
          }

          const [methodology] = await tx
            .select()
            .from(criticalMethodologies)
            .where(and(
              eq(criticalMethodologies.id, paperData.methodologyId),
              eq(criticalMethodologies.conventionId, conventionId)
            ))
            .limit(1);
          
          if (!methodology) {
            errors.push({ row: i + 1, error: `Methodology not found in this convention` });
            continue; // Skip this paper, continue with others
          }

          const [theme1] = await tx
            .select()
            .from(themes)
            .where(and(
              eq(themes.id, paperData.theme1Id),
              eq(themes.conventionId, conventionId)
            ))
            .limit(1);
          
          if (!theme1) {
            errors.push({ row: i + 1, error: `Theme 1 not found in this convention` });
            continue; // Skip this paper, continue with others
          }

          // Validate optional theme2 if provided
          if (paperData.theme2Id) {
            const [theme2] = await tx
              .select()
              .from(themes)
              .where(and(
                eq(themes.id, paperData.theme2Id),
                eq(themes.conventionId, conventionId)
              ))
              .limit(1);
            
            if (!theme2) {
              errors.push({ row: i + 1, error: `Theme 2 not found in this convention` });
              continue; // Skip this paper, continue with others
            }
          }

          // Validate optional theme3 if provided
          if (paperData.theme3Id) {
            const [theme3] = await tx
              .select()
              .from(themes)
              .where(and(
                eq(themes.id, paperData.theme3Id),
                eq(themes.conventionId, conventionId)
              ))
              .limit(1);
            
            if (!theme3) {
              errors.push({ row: i + 1, error: `Theme 3 not found in this convention` });
              continue; // Skip this paper, continue with others
            }
          }

          // Ensure conventionId is set correctly
          const [paper] = await tx
            .insert(papers)
            .values({ ...paperData, conventionId })
            .returning();
          
          created.push(paper);
        } catch (error: any) {
          // Log unexpected errors but continue processing
          errors.push({ row: i + 1, error: error.message || "Unknown error" });
        }
      }
    });

    return { created, errors };
  }

  async bulkCreateRoundtables(
    conventionId: string, 
    roundtablesData: Array<{ title: string; presenters: Array<{ name: string; school?: string; isOrganizer: boolean }> }>
  ): Promise<{ created: ConventionSession[]; errors: { row: number; error: string }[] }> {
    const created: ConventionSession[] = [];
    const errors: { row: number; error: string }[] = [];

    await db.transaction(async (tx) => {
      for (let i = 0; i < roundtablesData.length; i++) {
        try {
          const roundtableData = roundtablesData[i];
          
          if (!roundtableData.title || !roundtableData.title.trim()) {
            errors.push({ row: i + 1, error: 'Title is required' });
            continue;
          }

          if (!roundtableData.presenters || roundtableData.presenters.length === 0) {
            errors.push({ row: i + 1, error: 'At least one presenter is required' });
            continue;
          }

          // Create unscheduled roundtable session
          const [session] = await tx
            .insert(conventionSessions)
            .values({
              conventionId,
              title: roundtableData.title,
              type: 'roundtable',
              description: null,
              day: null,
              startTime: null,
              endTime: null,
            })
            .returning();

          // Create roundtable presenters
          for (let j = 0; j < roundtableData.presenters.length; j++) {
            const presenter = roundtableData.presenters[j];
            
            if (!presenter.name || !presenter.name.trim()) {
              continue; // Skip empty presenter names
            }

            await tx.insert(roundtablePresenters).values({
              sessionId: session.id,
              name: presenter.name,
              school: presenter.school || null,
              isOrganizer: presenter.isOrganizer,
              displayOrder: j,
            });
          }

          created.push(session);
        } catch (error: any) {
          // Log unexpected errors but continue processing
          errors.push({ row: i + 1, error: error.message || "Unknown error" });
        }
      }
    });

    return { created, errors };
  }

  // Room operations
  async getRooms(conventionId: string): Promise<Room[]> {
    const results = await db
      .select()
      .from(rooms)
      .where(eq(rooms.conventionId, conventionId))
      .orderBy(rooms.type, rooms.name);
    return results;
  }

  async getRoom(id: string, conventionId: string): Promise<Room | undefined> {
    const [room] = await db
      .select()
      .from(rooms)
      .where(and(
        eq(rooms.id, id),
        eq(rooms.conventionId, conventionId)
      ));
    return room;
  }

  async createRoom(data: InsertRoom): Promise<Room> {
    const [room] = await db
      .insert(rooms)
      .values(data)
      .returning();
    return room;
  }

  async updateRoom(id: string, conventionId: string, data: Partial<InsertRoom>): Promise<Room | undefined> {
    const [room] = await db
      .update(rooms)
      .set({ ...data, updatedAt: new Date() })
      .where(and(
        eq(rooms.id, id),
        eq(rooms.conventionId, conventionId)
      ))
      .returning();
    return room;
  }

  async deleteRoom(id: string, conventionId: string): Promise<void> {
    await db.delete(rooms).where(and(
      eq(rooms.id, id),
      eq(rooms.conventionId, conventionId)
    ));
  }

  // Room availability operations with overlap validation
  async getRoomAvailability(conventionId: string): Promise<RoomAvailability[]> {
    return await db
      .select()
      .from(roomAvailability)
      .where(eq(roomAvailability.conventionId, conventionId))
      .orderBy(roomAvailability.day, roomAvailability.startTime);
  }

  async getRoomAvailabilityByRoom(roomId: string, conventionId: string): Promise<RoomAvailability[]> {
    return await db
      .select()
      .from(roomAvailability)
      .where(and(
        eq(roomAvailability.roomId, roomId),
        eq(roomAvailability.conventionId, conventionId)
      ))
      .orderBy(roomAvailability.day, roomAvailability.startTime);
  }

  async createRoomAvailability(data: InsertRoomAvailability): Promise<RoomAvailability> {
    // TODO Phase 2: Add EXCLUDE constraint to database for bulletproof overlap protection
    // Current implementation uses application-level validation with potential race condition risk
    
    // Validate ownership
    const room = await this.getRoom(data.roomId, data.conventionId);
    if (!room) {
      throw new Error("Room not found or access denied");
    }

    // Convert times to minutes for comparison
    const startMinutes = timeToMinutes(data.startTime);
    const endMinutes = timeToMinutes(data.endTime);

    // Validate start < end (also validated in schema, but double-check)
    if (startMinutes >= endMinutes) {
      throw new Error("Start time must be before end time");
    }

    // Check for overlapping availability on the same day for this room
    const existing = await db
      .select()
      .from(roomAvailability)
      .where(and(
        eq(roomAvailability.roomId, data.roomId),
        eq(roomAvailability.day, data.day)
      ));

    // Check for time overlaps using interval logic
    for (const avail of existing) {
      const existingStart = timeToMinutes(avail.startTime);
      const existingEnd = timeToMinutes(avail.endTime);

      // Check if intervals overlap: [start, end) intersects [existingStart, existingEnd)
      if (startMinutes < existingEnd && endMinutes > existingStart) {
        throw new Error(
          `Time overlap detected: ${avail.startTime}-${avail.endTime} conflicts with ${data.startTime}-${data.endTime}`
        );
      }
    }

    // No overlaps found, safe to insert
    const [availability] = await db
      .insert(roomAvailability)
      .values(data)
      .returning();
    
    return availability;
  }

  async updateRoomAvailability(
    id: string,
    conventionId: string,
    data: Partial<InsertRoomAvailability>
  ): Promise<RoomAvailability | undefined> {
    // Get existing availability
    const [existing] = await db
      .select()
      .from(roomAvailability)
      .where(and(
        eq(roomAvailability.id, id),
        eq(roomAvailability.conventionId, conventionId)
      ));

    if (!existing) {
      return undefined;
    }

    // Merge updates with existing data
    const updated = {
      ...existing,
      ...data,
    };

    // If time or day changed, validate for overlaps (excluding self)
    if (data.startTime || data.endTime || data.day) {
      const startMinutes = timeToMinutes(updated.startTime);
      const endMinutes = timeToMinutes(updated.endTime);

      if (startMinutes >= endMinutes) {
        throw new Error("Start time must be before end time");
      }

      // Check for overlaps with other availability entries (not including self)
      const others = await db
        .select()
        .from(roomAvailability)
        .where(and(
          eq(roomAvailability.roomId, updated.roomId),
          eq(roomAvailability.day, updated.day),
          not(eq(roomAvailability.id, id))
        ));

      for (const avail of others) {
        const existingStart = timeToMinutes(avail.startTime);
        const existingEnd = timeToMinutes(avail.endTime);

        if (startMinutes < existingEnd && endMinutes > existingStart) {
          throw new Error(
            `Time overlap detected: ${avail.startTime}-${avail.endTime} conflicts with ${updated.startTime}-${updated.endTime}`
          );
        }
      }
    }

    // Update the availability
    const [result] = await db
      .update(roomAvailability)
      .set({
        ...data,
        conventionId,
      })
      .where(and(
        eq(roomAvailability.id, id),
        eq(roomAvailability.conventionId, conventionId)
      ))
      .returning();

    return result;
  }

  async deleteRoomAvailability(id: string, conventionId: string): Promise<void> {
    await db.delete(roomAvailability).where(and(
      eq(roomAvailability.id, id),
      eq(roomAvailability.conventionId, conventionId)
    ));
  }

  // Admin operations
  async getAllUsers(): Promise<User[]> {
    const allUsers = await db.select().from(users);
    return allUsers;
  }

  async getAllConventionsWithCollaborators(): Promise<(ConventionWithDetails & { collaborators: (Collaborator & { user: User })[] })[]> {
    const allConventions = await db.select().from(conventions);
    
    const conventionsWithDetails = await Promise.all(
      allConventions.map(async (conv) => {
        const owner = await this.getUser(conv.userId);
        const collaborators = await this.getCollaborators(conv.id);
        
        return {
          ...conv,
          owner,
          collaborators,
        };
      })
    );
    
    return conventionsWithDetails;
  }
}

export const storage = new DatabaseStorage();
