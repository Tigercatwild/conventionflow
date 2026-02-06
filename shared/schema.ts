import { sql } from "drizzle-orm";
import { 
  pgTable, 
  text, 
  varchar, 
  timestamp, 
  date,
  integer, 
  jsonb, 
  index,
  boolean,
  unique,
  uniqueIndex
} from "drizzle-orm/pg-core";
import { customType } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Custom bytea type for storing binary data (PDFs, images, etc.)
export const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  },
  toDriver(value: Buffer) {
    return value;
  },
  fromDriver(value: unknown) {
    return value as Buffer;
  },
});

// Helper function to convert HH:mm time string to minutes from midnight
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// Helper function to convert minutes from midnight to HH:mm time string
export function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

// Session type enum (defined early for use in planning settings)
export const sessionTypeEnum = z.enum(["paper", "poster", "workshop", "keynote", "ceremony", "plenary", "roundtable"]);
export type SessionType = z.infer<typeof sessionTypeEnum>;

// Planning Settings Types and Schemas for Convention Room Calculator
export interface SessionMixEntry {
  type: SessionType;
  percentage: number;
  totalSessions?: number;
}

export interface DailyCapacitySlotOverride {
  timeSlotId?: string;
  label: string;
  targetConcurrentSessions: number;
}

export interface DailyCapacityOverride {
  day: number;
  availableRooms: number;
  sessionLengthMinutes: number;
  slots: DailyCapacitySlotOverride[];
}

export interface PlanningSettings {
  paperDemand: {
    totalPapers: number;
    averagePapersPerSession: number;
    concurrentPresentationsPerRoom: number;
  };
  sessionDemand: {
    roundtableSessions: {
      totalExpected: number;
      averagePresentersPerRoundtable?: number;
    };
    sessionMix?: SessionMixEntry[];
  };
  supply: {
    overflowRooms?: number;
    dailyCapacityOverrides: DailyCapacityOverride[];
  };
  calculationOptions: {
    roundToWholeSessions: boolean;
    preferEvenDistribution: boolean;
  };
}

export const sessionMixEntrySchema = z.object({
  type: sessionTypeEnum,
  percentage: z.number().min(0).max(1),
  totalSessions: z.number().int().min(0).optional(),
});

export const dailyCapacitySlotOverrideSchema = z.object({
  timeSlotId: z.string().min(1).optional(),
  label: z.string().min(1),
  targetConcurrentSessions: z.number().int().min(0),
});

export const dailyCapacityOverrideSchema = z.object({
  day: z.number().int().min(1),
  availableRooms: z.number().int().min(0),
  sessionLengthMinutes: z.number().int().min(15),
  slots: z.array(dailyCapacitySlotOverrideSchema).min(1),
});

export const planningSettingsSchema = z.object({
  paperDemand: z.object({
    totalPapers: z.number().int().min(0),
    averagePapersPerSession: z.number().positive(),
    concurrentPresentationsPerRoom: z.number().int().min(1),
  }),
  sessionDemand: z.object({
    roundtableSessions: z.object({
      totalExpected: z.number().int().min(0),
      averagePresentersPerRoundtable: z.number().positive().optional(),
    }),
    sessionMix: z.array(sessionMixEntrySchema).optional(),
  }),
  supply: z.object({
    overflowRooms: z.number().int().min(0).optional(),
    dailyCapacityOverrides: z.array(dailyCapacityOverrideSchema).min(1),
  }),
  calculationOptions: z.object({
    roundToWholeSessions: z.boolean(),
    preferEvenDistribution: z.boolean(),
  }),
});

export function createDefaultPlanningSettings(conventionDays: number): PlanningSettings {
  return {
    paperDemand: {
      totalPapers: 0,
      averagePapersPerSession: 4,
      concurrentPresentationsPerRoom: 1,
    },
    sessionDemand: {
      roundtableSessions: {
        totalExpected: 0,
        averagePresentersPerRoundtable: undefined,
      },
      sessionMix: [{ type: "paper", percentage: 1 }],
    },
    supply: {
      overflowRooms: 0,
      dailyCapacityOverrides: Array.from({ length: conventionDays }, (_, i) => ({
        day: i + 1,
        availableRooms: 0,
        sessionLengthMinutes: 90,
        slots: [
          { label: "Morning Session", targetConcurrentSessions: 3 },
          { label: "Afternoon Session", targetConcurrentSessions: 3 },
        ],
      })),
    },
    calculationOptions: {
      roundToWholeSessions: true,
      preferEvenDistribution: true,
    },
  };
}

export const DEFAULT_PLANNING_SETTINGS: PlanningSettings = createDefaultPlanningSettings(1);

export function migratePlanningSettings(
  settings: any,
  conventionDays: number
): PlanningSettings {
  const existingOverrides = settings?.supply?.dailyCapacityOverrides || [];
  
  const legacyGlobalRooms = typeof settings?.supply?.availableRooms === 'number' && settings.supply.availableRooms > 0
    ? settings.supply.availableRooms
    : 14;
  const rawSessionLength = 
    settings?.sessionDemand?.sessionLengthMinutes ?? 
    settings?.supply?.sessionLengthMinutes ?? 
    90;
  const legacyGlobalSessionLength = Math.max(15, rawSessionLength);
  
  const existingByDay = new Map<number, any>();
  for (const override of existingOverrides) {
    if (!existingByDay.has(override.day)) {
      existingByDay.set(override.day, override);
    }
  }
  
  const normalizeSlots = (slots: any[]): DailyCapacitySlotOverride[] => {
    if (!slots || slots.length === 0) {
      return [
        { label: "Morning Session", targetConcurrentSessions: 3 },
        { label: "Afternoon Session", targetConcurrentSessions: 3 },
      ];
    }
    
    return slots.map((slot, index) => ({
      timeSlotId: slot.timeSlotId,
      label: (slot.label && slot.label.trim()) || `Slot ${index + 1}`,
      targetConcurrentSessions: Math.max(0, parseInt(slot.targetConcurrentSessions) || 0),
    }));
  };
  
  const allDaysOverrides = Array.from({ length: conventionDays }, (_, i) => {
    const day = i + 1;
    const existing = existingByDay.get(day);
    
    if (existing) {
      const availableRooms = typeof existing.availableRooms === 'number' && existing.availableRooms >= 0
        ? existing.availableRooms
        : legacyGlobalRooms;
      const rawSessionLength = typeof existing.sessionLengthMinutes === 'number'
        ? existing.sessionLengthMinutes
        : legacyGlobalSessionLength;
      const sessionLengthMinutes = Math.max(15, rawSessionLength);
      
      return {
        ...existing,
        day,
        availableRooms,
        sessionLengthMinutes,
        slots: normalizeSlots(existing.slots),
      };
    }
    
    return {
      day,
      availableRooms: legacyGlobalRooms,
      sessionLengthMinutes: legacyGlobalSessionLength,
      slots: normalizeSlots([]),
    };
  });
  
  return {
    paperDemand: {
      totalPapers: settings?.paperDemand?.totalPapers ?? 0,
      averagePapersPerSession: settings?.paperDemand?.averagePapersPerSession ?? 4,
      concurrentPresentationsPerRoom: settings?.paperDemand?.concurrentPresentationsPerRoom ?? 1,
    },
    sessionDemand: {
      roundtableSessions: {
        totalExpected: settings?.sessionDemand?.roundtableSessions?.totalExpected ?? 0,
        averagePresentersPerRoundtable: settings?.sessionDemand?.roundtableSessions?.averagePresentersPerRoundtable,
      },
      sessionMix: settings?.sessionDemand?.sessionMix || [{ type: "paper", percentage: 1 }],
    },
    supply: {
      overflowRooms: settings?.supply?.overflowRooms ?? 0,
      dailyCapacityOverrides: allDaysOverrides,
    },
    calculationOptions: {
      roundToWholeSessions: settings?.calculationOptions?.roundToWholeSessions ?? true,
      preferEvenDistribution: settings?.calculationOptions?.preferEvenDistribution ?? true,
    },
  };
}

// Session storage table (required for Replit Auth)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table (required for Replit Auth)
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique().notNull(),
  password: varchar("password").notNull(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  isAdmin: boolean("is_admin").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Convention projects
export const conventions = pgTable("conventions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  startDate: date("start_date"), // Calendar date only, no timezone
  endDate: date("end_date"), // Calendar date only, no timezone
  days: integer("days").notNull().default(3),
  concurrentSessions: integer("concurrent_sessions").notNull().default(4),
  roomCapacity: integer("room_capacity").default(100),
  planningSettings: jsonb("planning_settings").$type<PlanningSettings>(),
  roomMapPdf: bytea("room_map_pdf"), // Store venue floor plan PDF
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Time slots for conventions
export const timeSlots = pgTable("time_slots", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  day: integer("day").notNull(),
  label: text("label").notNull(), // e.g., "9:00 AM - 10:30 AM"
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  order: integer("order").notNull(),
  maxConcurrentSessions: integer("max_concurrent_sessions").default(1), // How many concurrent sessions this slot supports
  createdAt: timestamp("created_at").defaultNow(),
});

// Rooms/venues for conventions
export const rooms = pgTable("rooms", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // e.g., "Ballroom 1-2", "Kings Garden 1"
  capacity: integer("capacity").default(100),
  type: text("type").notNull().default("concurrent"), // Default fallback: "concurrent" for regular sessions, "single-event" for keynotes/ceremonies
  building: text("building"), // Optional building/area grouping
  floor: text("floor"), // Optional floor information
  notes: text("notes"), // Additional information
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  uniqueConventionName: uniqueIndex("rooms_convention_name_unique").on(table.conventionId, table.name),
}));

// Room availability scheduling - when rooms are available for concurrent use
export const roomAvailability = pgTable("room_availability", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  roomId: varchar("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  day: integer("day").notNull(), // 1-based day number
  timeSlotId: varchar("time_slot_id").references(() => timeSlots.id, { onDelete: "set null" }), // Optional link to predefined time slot
  startTime: text("start_time").notNull(), // "09:00" in HH:mm format
  endTime: text("end_time").notNull(), // "12:00" in HH:mm format
  isConcurrent: boolean("is_concurrent").notNull().default(true), // true = available for concurrent sessions, false = single-event only
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Prevent overlapping availability for same room on same day
  uniqueRoomDaySlot: uniqueIndex("room_availability_room_day_slot_unique").on(
    table.roomId,
    table.day,
    table.timeSlotId
  ),
}));

// Sessions (paper sessions, workshops, keynotes, roundtables, etc.)
export const conventionSessions = pgTable("convention_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  type: text("type").notNull(), // paper, poster, workshop, keynote, ceremony, plenary, roundtable
  description: text("description"),
  code: text("code"), // Optional session code for detailed programme (e.g., "A-01", "B-03")
  chair: text("chair"),
  moderator: text("moderator"),
  room: text("room"), // Deprecated - use roomId instead
  roomId: varchar("room_id").references(() => rooms.id, { onDelete: "set null" }),
  // Session timing (actual start/end times)
  day: integer("day"), // Which day of the convention (1-based)
  startTime: text("start_time"), // "09:00" in HH:mm format
  endTime: text("end_time"), // "10:30" in HH:mm format
  // Legacy schedule placement (optional - kept for backward compatibility)
  timeSlotId: varchar("time_slot_id").references(() => timeSlots.id, { onDelete: "set null" }),
  slotIndex: integer("slot_index"), // For concurrent sessions (0-based index)
  isNonConcurrent: boolean("is_non_concurrent").default(false), // All-attendee events
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Metadata tables for paper categorization
export const topicAreas = pgTable("topic_areas", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Prevent duplicate names within same convention
  uniqueConventionName: uniqueIndex("topic_areas_convention_name_unique").on(table.conventionId, table.name),
}));

export const genres = pgTable("genres", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueConventionName: uniqueIndex("genres_convention_name_unique").on(table.conventionId, table.name),
}));

export const criticalMethodologies = pgTable("critical_methodologies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueConventionName: uniqueIndex("methodologies_convention_name_unique").on(table.conventionId, table.name),
}));

export const themes = pgTable("themes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueConventionName: uniqueIndex("themes_convention_name_unique").on(table.conventionId, table.name),
}));

export const authors = pgTable("authors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  uniqueConventionName: uniqueIndex("authors_convention_name_unique").on(table.conventionId, table.name),
}));

// Papers to be assigned to sessions
export const papers = pgTable("papers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  sessionId: varchar("session_id").references(() => conventionSessions.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  authors: text("authors").notNull(), // Legacy text field, kept for backwards compatibility
  authorId: varchar("author_id").references(() => authors.id, { onDelete: "set null" }), // New FK to authors table
  presenter: text("presenter"),
  school: text("school"), // Optional affiliation/institution
  duration: integer("duration").default(20), // minutes
  order: integer("order"), // Order within session
  // Required metadata
  topicAreaId: varchar("topic_area_id").notNull().references(() => topicAreas.id, { onDelete: "restrict" }),
  genreId: varchar("genre_id").notNull().references(() => genres.id, { onDelete: "restrict" }),
  methodologyId: varchar("methodology_id").notNull().references(() => criticalMethodologies.id, { onDelete: "restrict" }),
  theme1Id: varchar("theme1_id").notNull().references(() => themes.id, { onDelete: "restrict" }),
  // Optional metadata
  theme2Id: varchar("theme2_id").references(() => themes.id, { onDelete: "restrict" }),
  theme3Id: varchar("theme3_id").references(() => themes.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  // Indexes on FK columns for better query performance
  topicAreaIdx: index("papers_topic_area_idx").on(table.topicAreaId),
  genreIdx: index("papers_genre_idx").on(table.genreId),
  methodologyIdx: index("papers_methodology_idx").on(table.methodologyId),
  theme1Idx: index("papers_theme1_idx").on(table.theme1Id),
  theme2Idx: index("papers_theme2_idx").on(table.theme2Id),
  theme3Idx: index("papers_theme3_idx").on(table.theme3Id),
  authorIdx: index("papers_author_idx").on(table.authorId),
}));

// Convention collaborators
export const conventionCollaborators = pgTable("convention_collaborators", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("viewer"), // "viewer" or "editor"
  invitedBy: varchar("invited_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// Convention people (moderators, chairs, etc.)
export const conventionPeople = pgTable("convention_people", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  conventionId: varchar("convention_id").notNull().references(() => conventions.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  email: text("email"),
  affiliation: text("affiliation"),
  notes: text("notes"),
  role: text("role", { enum: ["moderator", "chair"] }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Round table presenters (for roundtable sessions)
export const roundtablePresenters = pgTable("roundtable_presenters", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => conventionSessions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  school: text("school"), // Optional affiliation/institution
  isOrganizer: boolean("is_organizer").default(false), // Main organizer of the roundtable
  displayOrder: integer("display_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  // Ensure only one organizer per roundtable session
  uniqueOrganizerPerSession: uniqueIndex("unique_organizer_per_roundtable").on(table.sessionId).where(sql`${table.isOrganizer} = true`),
}));

// Session role assignments (links people to sessions with roles)
export const sessionRoleAssignments = pgTable("session_role_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull().references(() => conventionSessions.id, { onDelete: "cascade" }),
  personId: varchar("person_id").notNull().references(() => conventionPeople.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["moderator", "chair"] }).notNull(),
  displayOrder: integer("display_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  // Ensure no duplicate person assignments to same session
  uniquePersonSession: unique().on(table.sessionId, table.personId),
  // Ensure only one moderator per session
  uniqueModeratorPerSession: uniqueIndex("unique_moderator_per_session").on(table.sessionId).where(sql`${table.role} = 'moderator'`),
}));

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  conventions: many(conventions),
}));

export const conventionsRelations = relations(conventions, ({ one, many }) => ({
  user: one(users, {
    fields: [conventions.userId],
    references: [users.id],
  }),
  timeSlots: many(timeSlots),
  sessions: many(conventionSessions),
  papers: many(papers),
  collaborators: many(conventionCollaborators),
  people: many(conventionPeople),
  rooms: many(rooms),
  roomAvailability: many(roomAvailability),
  topicAreas: many(topicAreas),
  genres: many(genres),
  methodologies: many(criticalMethodologies),
  themes: many(themes),
}));

export const timeSlotsRelations = relations(timeSlots, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [timeSlots.conventionId],
    references: [conventions.id],
  }),
  sessions: many(conventionSessions),
}));

export const roomsRelations = relations(rooms, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [rooms.conventionId],
    references: [conventions.id],
  }),
  sessions: many(conventionSessions),
  availability: many(roomAvailability),
}));

export const roomAvailabilityRelations = relations(roomAvailability, ({ one }) => ({
  room: one(rooms, {
    fields: [roomAvailability.roomId],
    references: [rooms.id],
  }),
  convention: one(conventions, {
    fields: [roomAvailability.conventionId],
    references: [conventions.id],
  }),
  timeSlot: one(timeSlots, {
    fields: [roomAvailability.timeSlotId],
    references: [timeSlots.id],
  }),
}));

export const conventionSessionsRelations = relations(conventionSessions, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [conventionSessions.conventionId],
    references: [conventions.id],
  }),
  timeSlot: one(timeSlots, {
    fields: [conventionSessions.timeSlotId],
    references: [timeSlots.id],
  }),
  room: one(rooms, {
    fields: [conventionSessions.roomId],
    references: [rooms.id],
  }),
  papers: many(papers),
  roleAssignments: many(sessionRoleAssignments),
}));

export const papersRelations = relations(papers, ({ one }) => ({
  convention: one(conventions, {
    fields: [papers.conventionId],
    references: [conventions.id],
  }),
  session: one(conventionSessions, {
    fields: [papers.sessionId],
    references: [conventionSessions.id],
  }),
  topicArea: one(topicAreas, {
    fields: [papers.topicAreaId],
    references: [topicAreas.id],
  }),
  genre: one(genres, {
    fields: [papers.genreId],
    references: [genres.id],
  }),
  methodology: one(criticalMethodologies, {
    fields: [papers.methodologyId],
    references: [criticalMethodologies.id],
  }),
  theme1: one(themes, {
    fields: [papers.theme1Id],
    references: [themes.id],
  }),
  theme2: one(themes, {
    fields: [papers.theme2Id],
    references: [themes.id],
  }),
  theme3: one(themes, {
    fields: [papers.theme3Id],
    references: [themes.id],
  }),
}));

export const topicAreasRelations = relations(topicAreas, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [topicAreas.conventionId],
    references: [conventions.id],
  }),
  papers: many(papers),
}));

export const genresRelations = relations(genres, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [genres.conventionId],
    references: [conventions.id],
  }),
  papers: many(papers),
}));

export const criticalMethodologiesRelations = relations(criticalMethodologies, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [criticalMethodologies.conventionId],
    references: [conventions.id],
  }),
  papers: many(papers),
}));

export const themesRelations = relations(themes, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [themes.conventionId],
    references: [conventions.id],
  }),
  papers: many(papers),
}));

export const conventionCollaboratorsRelations = relations(conventionCollaborators, ({ one }) => ({
  convention: one(conventions, {
    fields: [conventionCollaborators.conventionId],
    references: [conventions.id],
  }),
  user: one(users, {
    fields: [conventionCollaborators.userId],
    references: [users.id],
  }),
  inviter: one(users, {
    fields: [conventionCollaborators.invitedBy],
    references: [users.id],
  }),
}));

export const conventionPeopleRelations = relations(conventionPeople, ({ one, many }) => ({
  convention: one(conventions, {
    fields: [conventionPeople.conventionId],
    references: [conventions.id],
  }),
  roleAssignments: many(sessionRoleAssignments),
}));

export const sessionRoleAssignmentsRelations = relations(sessionRoleAssignments, ({ one }) => ({
  session: one(conventionSessions, {
    fields: [sessionRoleAssignments.sessionId],
    references: [conventionSessions.id],
  }),
  person: one(conventionPeople, {
    fields: [sessionRoleAssignments.personId],
    references: [conventionPeople.id],
  }),
}));

// Zod schemas for inserts
export const insertConventionSchema = createInsertSchema(conventions).omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTimeSlotSchema = createInsertSchema(timeSlots).omit({
  id: true,
  createdAt: true,
});

export const insertSessionSchema = createInsertSchema(conventionSessions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  room: true, // Deprecated field
}).extend({
  type: sessionTypeEnum,
  day: z.number().int().min(1).optional(), // Optional: which day of convention (null = unscheduled)
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format").optional(), // Optional: session start time (null = unscheduled)
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format").optional(), // Optional: session end time (null = unscheduled)
}).refine((val) => {
  // Only validate start/end time order if both are provided
  if (val.startTime && val.endTime) {
    const startMinutes = timeToMinutes(val.startTime);
    const endMinutes = timeToMinutes(val.endTime);
    return startMinutes < endMinutes;
  }
  return true; // Valid if times are missing (unscheduled)
}, {
  message: "Start time must be before end time",
  path: ["startTime"],
});

export const insertPaperSchema = createInsertSchema(papers).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertCollaboratorSchema = createInsertSchema(conventionCollaborators).omit({
  id: true,
  createdAt: true,
});

export const insertPersonSchema = createInsertSchema(conventionPeople).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertRoleAssignmentSchema = createInsertSchema(sessionRoleAssignments).omit({
  id: true,
  createdAt: true,
});

export const insertTopicAreaSchema = createInsertSchema(topicAreas).omit({
  id: true,
  createdAt: true,
});

export const insertGenreSchema = createInsertSchema(genres).omit({
  id: true,
  createdAt: true,
});

export const insertMethodologySchema = createInsertSchema(criticalMethodologies).omit({
  id: true,
  createdAt: true,
});

export const insertThemeSchema = createInsertSchema(themes).omit({
  id: true,
  createdAt: true,
});

export const insertAuthorSchema = createInsertSchema(authors).omit({
  id: true,
  createdAt: true,
});

export const insertRoomSchema = createInsertSchema(rooms).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// Base schema without refinement for API use (.omit, .partial work on this)
export const insertRoomAvailabilitySchema = createInsertSchema(roomAvailability).omit({
  id: true,
  createdAt: true,
});

// Refined schema with validation (use for direct validation, not in API routes)
export const insertRoomAvailabilitySchemaWithValidation = insertRoomAvailabilitySchema.refine((val) => {
  const startMinutes = timeToMinutes(val.startTime);
  const endMinutes = timeToMinutes(val.endTime);
  return startMinutes < endMinutes;
}, {
  message: "Start time must be before end time",
  path: ["startTime"],
});

export const insertRoundtablePresenterSchema = createInsertSchema(roundtablePresenters).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

// User registration and login schemas
export const registerUserSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
});

export const loginUserSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = Omit<typeof users.$inferSelect, 'password'>;

export type InsertConvention = z.infer<typeof insertConventionSchema>;
export type Convention = typeof conventions.$inferSelect;

export type InsertTimeSlot = z.infer<typeof insertTimeSlotSchema>;
export type TimeSlot = typeof timeSlots.$inferSelect;

export type InsertSession = z.infer<typeof insertSessionSchema>;
export type ConventionSession = typeof conventionSessions.$inferSelect;

export type InsertPaper = z.infer<typeof insertPaperSchema>;
export type Paper = typeof papers.$inferSelect;

export type InsertCollaborator = z.infer<typeof insertCollaboratorSchema>;
export type Collaborator = typeof conventionCollaborators.$inferSelect;

export type InsertPerson = z.infer<typeof insertPersonSchema>;
export type Person = typeof conventionPeople.$inferSelect;

export type InsertRoleAssignment = z.infer<typeof insertRoleAssignmentSchema>;
export type RoleAssignment = typeof sessionRoleAssignments.$inferSelect;

export type InsertTopicArea = z.infer<typeof insertTopicAreaSchema>;
export type TopicArea = typeof topicAreas.$inferSelect;

export type InsertGenre = z.infer<typeof insertGenreSchema>;
export type Genre = typeof genres.$inferSelect;

export type InsertMethodology = z.infer<typeof insertMethodologySchema>;
export type Methodology = typeof criticalMethodologies.$inferSelect;

export type InsertTheme = z.infer<typeof insertThemeSchema>;
export type Theme = typeof themes.$inferSelect;

export type InsertAuthor = z.infer<typeof insertAuthorSchema>;
export type Author = typeof authors.$inferSelect;

export type InsertRoom = z.infer<typeof insertRoomSchema>;
export type Room = typeof rooms.$inferSelect;

export type InsertRoomAvailability = z.infer<typeof insertRoomAvailabilitySchema>;
export type RoomAvailability = typeof roomAvailability.$inferSelect;

export type InsertRoundtablePresenter = z.infer<typeof insertRoundtablePresenterSchema>;
export type RoundtablePresenter = typeof roundtablePresenters.$inferSelect;

// Extended types for frontend use
export type ConventionWithDetails = Convention & {
  timeSlots?: TimeSlot[];
  sessions?: ConventionSession[];
  papers?: Paper[];
  sessionCount?: number;
  paperCount?: number;
};

export type SessionWithPapers = ConventionSession & {
  papers?: Paper[];
  presenters?: RoundtablePresenter[];
  roleAssignments?: (RoleAssignment & { person: Person })[];
};

export type TimeSlotWithSessions = TimeSlot & {
  sessions?: ConventionSession[];
};
