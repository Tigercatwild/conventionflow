import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated, isAdmin } from "./auth";
import passport from "passport";
import bcrypt from "bcryptjs";
import { 
  insertConventionSchema, 
  insertSessionSchema, 
  insertPaperSchema, 
  insertPersonSchema,
  insertTopicAreaSchema,
  insertGenreSchema,
  insertMethodologySchema,
  insertThemeSchema,
  insertAuthorSchema,
  insertRoomSchema,
  insertRoomAvailabilitySchema,
  insertRoundtablePresenterSchema,
  insertTimeSlotSchema,
  registerUserSchema,
  loginUserSchema,
  sessionTypeEnum
} from "@shared/schema";
import { z } from "zod";
import type { User } from "@shared/schema";

interface ImportResult {
  successful: number;
  failed: number;
  failures: Array<{
    row: number;
    data: any;
    error: any;
  }>;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Registration endpoint
  app.post('/api/register', async (req, res) => {
    try {
      const validatedData = registerUserSchema.parse(req.body);
      
      // Check if user already exists
      const existingUser = await storage.getUserByEmail(validatedData.email);
      if (existingUser) {
        return res.status(400).json({ message: "Email already registered" });
      }
      
      // Hash password
      const hashedPassword = await bcrypt.hash(validatedData.password, 10);
      
      // Create user
      const user = await storage.createUser(
        validatedData.email,
        hashedPassword,
        validatedData.firstName,
        validatedData.lastName
      );
      
      // Log user in automatically
      req.login(user, (err) => {
        if (err) {
          return res.status(500).json({ message: "Failed to log in after registration" });
        }
        res.json(user);
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      console.error("Error during registration:", error);
      res.status(500).json({ message: "Failed to register" });
    }
  });

  // Login endpoint
  app.post('/api/login', (req, res, next) => {
    try {
      loginUserSchema.parse(req.body);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
    }
    
    passport.authenticate('local', (err: any, user: User | false, info: any) => {
      if (err) {
        return next(err);
      }
      if (!user) {
        return res.status(401).json({ message: info?.message || "Invalid email or password" });
      }
      req.login(user, (err) => {
        if (err) {
          return next(err);
        }
        return res.json(user);
      });
    })(req, res, next);
  });

  // Logout endpoint
  app.post('/api/logout', (req, res) => {
    req.logout(() => {
      res.status(200).json({ message: "Logged out successfully" });
    });
  });

  // Get current user
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const user = req.user as User;
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Convention routes
  app.get("/api/conventions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const conventions = await storage.getConventions(userId);
      res.json(conventions);
    } catch (error) {
      console.error("Error fetching conventions:", error);
      res.status(500).json({ message: "Failed to fetch conventions" });
    }
  });

  app.get("/api/conventions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      res.json(convention);
    } catch (error) {
      console.error("Error fetching convention:", error);
      res.status(500).json({ message: "Failed to fetch convention" });
    }
  });

  app.post("/api/conventions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const validatedData = insertConventionSchema.parse(req.body);
      const convention = await storage.createConvention(userId, validatedData);
      res.json(convention);
    } catch (error: any) {
      console.error("Error creating convention:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create convention" });
    }
  });

  app.patch("/api/conventions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      if (convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Keep dates as ISO strings - no timezone conversion needed
      const updated = await storage.updateConvention(req.params.id, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Error updating convention:", error);
      res.status(500).json({ message: "Failed to update convention" });
    }
  });

  app.delete("/api/conventions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      if (convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteConvention(req.params.id);
      res.json({ message: "Convention deleted" });
    } catch (error) {
      console.error("Error deleting convention:", error);
      res.status(500).json({ message: "Failed to delete convention" });
    }
  });

  // Session routes
  app.get("/api/conventions/:id/sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const sessions = await storage.getSessions(req.params.id);
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching sessions:", error);
      res.status(500).json({ message: "Failed to fetch sessions" });
    }
  });

  app.post("/api/conventions/:id/sessions", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Extract moderatorId and chairId from the request
      const { moderatorId, chairId, ...sessionData } = req.body;
      
      const validatedData = insertSessionSchema.parse({
        ...sessionData,
        conventionId: req.params.id,
      });
      const session = await storage.createSession(validatedData);
      
      // Update role assignments if moderatorId or chairId are provided
      if (moderatorId !== undefined || chairId !== undefined) {
        const roleUpdates: { moderatorId?: string | null; chairId?: string | null } = {};
        if (moderatorId !== undefined) roleUpdates.moderatorId = moderatorId || null;
        if (chairId !== undefined) roleUpdates.chairId = chairId || null;
        await storage.updateSessionRoles(session.id, roleUpdates);
      }
      
      res.json(session);
    } catch (error: any) {
      console.error("Error creating session:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create session" });
    }
  });

  // Bulk create multiple sessions at once (for concurrent sessions)
  app.post("/api/conventions/:id/sessions/bulk-create", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate input with Zod schema
      const bulkCreateSchema = z.object({
        count: z.number().int().min(1, "Must create at least 1 session").max(50, "Maximum 50 sessions at once"),
        baseTitle: z.string().min(1, "Base title is required").max(150),
        letterPrefix: z.string().min(1, "Letter prefix is required").max(5),
        startNumber: z.number().int().min(0, "Start number must be 0 or greater").default(1),
        type: sessionTypeEnum,
        day: z.number().int().min(1).max(convention.days || 99, `Day must be between 1 and ${convention.days || 99}`),
        startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
        endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Must be in HH:mm format"),
        description: z.string().max(500).optional().nullable(),
        isNonConcurrent: z.boolean().optional().default(false),
      }).refine((val) => {
        const [startHours, startMins] = val.startTime.split(':').map(Number);
        const [endHours, endMins] = val.endTime.split(':').map(Number);
        const startMinutes = startHours * 60 + startMins;
        const endMinutes = endHours * 60 + endMins;
        return startMinutes < endMinutes;
      }, {
        message: "Start time must be before end time",
        path: ["startTime"],
      });
      
      const validatedInput = bulkCreateSchema.parse(req.body);
      
      // Generate session data with formatted titles (e.g., "Session A-01")
      const sessionsToCreate = [];
      const startNum = validatedInput.startNumber;
      for (let i = 0; i < validatedInput.count; i++) {
        const num = startNum + i;
        const paddedNum = num.toString().padStart(2, '0');
        sessionsToCreate.push({
          conventionId: req.params.id,
          title: `${validatedInput.baseTitle} ${validatedInput.letterPrefix}-${paddedNum}`,
          type: validatedInput.type,
          day: validatedInput.day,
          startTime: validatedInput.startTime,
          endTime: validatedInput.endTime,
          description: validatedInput.description || null,
          isNonConcurrent: validatedInput.isNonConcurrent,
        });
      }
      
      // Validate all sessions with insertSessionSchema (ensures all fields meet session requirements)
      const validatedSessions = sessionsToCreate.map(s => insertSessionSchema.parse(s));
      
      // Bulk create
      const createdSessions = await storage.bulkCreateSessions(validatedSessions);
      
      res.json({ 
        created: createdSessions.length,
        sessions: createdSessions 
      });
    } catch (error: any) {
      console.error("Error bulk creating sessions:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create sessions" });
    }
  });

  app.post("/api/conventions/:id/sessions/bulk-import", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { sessions: sessionData } = req.body;
      if (!Array.isArray(sessionData)) {
        return res.status(400).json({ message: "Invalid data: sessions must be an array" });
      }
      
      if (sessionData.length === 0) {
        return res.status(400).json({ message: "No session data provided" });
      }
      
      if (sessionData.length > 1000) {
        return res.status(400).json({ message: "Maximum 1000 sessions per import" });
      }
      
      const results = {
        successful: [] as any[],
        failed: [] as any[],
      };
      
      for (let i = 0; i < sessionData.length; i++) {
        try {
          const validatedData = insertSessionSchema.parse({
            ...sessionData[i],
            conventionId: req.params.id,
          });
          const session = await storage.createSession(validatedData);
          results.successful.push({ row: i + 1, session });
        } catch (error: any) {
          results.failed.push({ 
            row: i + 1, 
            data: sessionData[i],
            error: error.name === 'ZodError' ? error.errors : error.message 
          });
        }
      }
      
      res.json({
        message: `Import complete: ${results.successful.length} successful, ${results.failed.length} failed`,
        successful: results.successful.length,
        failed: results.failed.length,
        failures: results.failed,
      });
    } catch (error: any) {
      console.error("Error bulk importing sessions:", error);
      res.status(500).json({ message: "Failed to import sessions" });
    }
  });

  app.patch("/api/sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(session.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Extract moderatorId and chairId from the request
      const { moderatorId, chairId, ...sessionData } = req.body;
      
      // Update role assignments if moderatorId or chairId are present in request
      if (moderatorId !== undefined || chairId !== undefined) {
        const roleUpdates: { moderatorId?: string | null; chairId?: string | null } = {};
        if (moderatorId !== undefined) roleUpdates.moderatorId = moderatorId || null;
        if (chairId !== undefined) roleUpdates.chairId = chairId || null;
        await storage.updateSessionRoles(req.params.id, roleUpdates);
      }
      
      const updated = await storage.updateSession(req.params.id, sessionData);
      res.json(updated);
    } catch (error) {
      console.error("Error updating session:", error);
      res.status(500).json({ message: "Failed to update session" });
    }
  });

  app.delete("/api/sessions/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(session.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteSession(req.params.id);
      res.json({ message: "Session deleted" });
    } catch (error) {
      console.error("Error deleting session:", error);
      res.status(500).json({ message: "Failed to delete session" });
    }
  });

  // Paper routes
  app.get("/api/sessions/:id/papers", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // Check access to the convention (owner or collaborator)
      const access = await storage.checkUserAccess(session.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const papers = await storage.getPapers(req.params.id);
      res.json(papers);
    } catch (error) {
      console.error("Error fetching papers:", error);
      res.status(500).json({ message: "Failed to fetch papers" });
    }
  });

  app.post("/api/sessions/:id/papers", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      // Check access to the convention (owner or collaborator)
      const access = await storage.checkUserAccess(session.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertPaperSchema.parse({
        ...req.body,
        conventionId: session.conventionId,
        sessionId: req.params.id,
      });
      const paper = await storage.createPaper(validatedData);
      res.json(paper);
    } catch (error: any) {
      console.error("Error creating paper:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create paper" });
    }
  });

  app.delete("/api/papers/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      // We'll need to get the paper first to check access
      const { db } = await import("./db");
      const { papers } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");
      
      const [paper] = await db
        .select()
        .from(papers)
        .where(eq(papers.id, req.params.id));
      
      if (!paper) {
        return res.status(404).json({ message: "Paper not found" });
      }
      
      // Check access to the convention (owner or collaborator)
      const access = await storage.checkUserAccess(paper.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deletePaper(req.params.id);
      res.json({ message: "Paper deleted" });
    } catch (error) {
      console.error("Error deleting paper:", error);
      res.status(500).json({ message: "Failed to delete paper" });
    }
  });

  // Update paper (for session assignment)
  app.patch("/api/papers/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const { db } = await import("./db");
      const { papers } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");
      
      const [paper] = await db
        .select()
        .from(papers)
        .where(eq(papers.id, req.params.id));
      
      if (!paper) {
        return res.status(404).json({ message: "Paper not found" });
      }
      
      // Check access to the convention
      const access = await storage.checkUserAccess(paper.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate and update paper
      const updateSchema = z.object({
        sessionId: z.string().nullable().optional(),
      });
      const validatedData = updateSchema.parse(req.body);
      
      // Validate session belongs to same convention if assigning
      if (validatedData.sessionId) {
        const session = await storage.getSession(validatedData.sessionId);
        if (!session) {
          return res.status(404).json({ message: "Session not found" });
        }
        if (session.conventionId !== paper.conventionId) {
          return res.status(400).json({ message: "Session must belong to the same convention as the paper" });
        }
      }
      
      const updatedPaper = await storage.updatePaper(req.params.id, validatedData);
      res.json(updatedPaper);
    } catch (error: any) {
      console.error("Error updating paper:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update paper" });
    }
  });

  // Bulk assign papers to a session
  app.post("/api/conventions/:conventionId/papers/bulk-assign", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const { conventionId } = req.params;
      
      // Check access to the convention
      const access = await storage.checkUserAccess(conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate request body
      const bulkAssignSchema = z.object({
        paperIds: z.array(z.string()).min(1, "At least one paper ID is required"),
        sessionId: z.string().nullable(),
      });
      
      const { paperIds, sessionId } = bulkAssignSchema.parse(req.body);
      
      // Perform bulk assignment
      const result = await storage.bulkAssignPapers(conventionId, paperIds, sessionId);
      
      res.json({
        message: result.assigned.length > 0 
          ? `Successfully assigned ${result.assigned.length} paper(s)` 
          : "No papers were assigned",
        assigned: result.assigned,
        failed: result.failed,
      });
    } catch (error: any) {
      console.error("Error bulk assigning papers:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk assign papers" });
    }
  });

  // Reorder papers within a session
  app.put("/api/sessions/:id/papers/reorder", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { paperIds } = req.body;
      if (!Array.isArray(paperIds)) {
        return res.status(400).json({ message: "Invalid paper IDs" });
      }
      
      await storage.reorderSessionPapers(req.params.id, paperIds);
      res.json({ message: "Papers reordered successfully" });
    } catch (error) {
      console.error("Error reordering papers:", error);
      res.status(500).json({ message: "Failed to reorder papers" });
    }
  });

  // Roundtable presenter routes
  app.get("/api/sessions/:id/roundtable-presenters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const presenters = await storage.getRoundtablePresenters(req.params.id);
      res.json(presenters);
    } catch (error) {
      console.error("Error fetching roundtable presenters:", error);
      res.status(500).json({ message: "Failed to fetch roundtable presenters" });
    }
  });

  app.post("/api/sessions/:id/roundtable-presenters", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertRoundtablePresenterSchema.parse({
        ...req.body,
        sessionId: req.params.id,
      });
      const presenter = await storage.createRoundtablePresenter(validatedData);
      res.json(presenter);
    } catch (error: any) {
      console.error("Error creating roundtable presenter:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') { // Unique constraint violation
        return res.status(400).json({ message: "This session already has an organizer" });
      }
      res.status(500).json({ message: "Failed to create roundtable presenter" });
    }
  });

  app.patch("/api/roundtable-presenters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      // Get the presenter to check ownership through session
      const [presenter] = await require("./db").db
        .select()
        .from(require("@shared/schema").roundtablePresenters)
        .where(require("drizzle-orm").eq(require("@shared/schema").roundtablePresenters.id, req.params.id));
      
      if (!presenter) {
        return res.status(404).json({ message: "Presenter not found" });
      }
      
      const session = await storage.getSession(presenter.sessionId);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updated = await storage.updateRoundtablePresenter(req.params.id, req.body);
      res.json(updated);
    } catch (error: any) {
      console.error("Error updating roundtable presenter:", error);
      if (error.code === '23505') { // Unique constraint violation
        return res.status(400).json({ message: "This session already has an organizer" });
      }
      res.status(500).json({ message: "Failed to update roundtable presenter" });
    }
  });

  app.delete("/api/roundtable-presenters/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      // Get the presenter to check ownership through session
      const [presenter] = await require("./db").db
        .select()
        .from(require("@shared/schema").roundtablePresenters)
        .where(require("drizzle-orm").eq(require("@shared/schema").roundtablePresenters.id, req.params.id));
      
      if (!presenter) {
        return res.status(404).json({ message: "Presenter not found" });
      }
      
      const session = await storage.getSession(presenter.sessionId);
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteRoundtablePresenter(req.params.id);
      res.json({ message: "Presenter deleted" });
    } catch (error) {
      console.error("Error deleting roundtable presenter:", error);
      res.status(500).json({ message: "Failed to delete roundtable presenter" });
    }
  });

  app.put("/api/sessions/:id/roundtable-presenters/reorder", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { presenterIds } = req.body;
      if (!Array.isArray(presenterIds)) {
        return res.status(400).json({ message: "Invalid presenter IDs" });
      }
      
      await storage.reorderRoundtablePresenters(req.params.id, presenterIds);
      res.json({ message: "Presenters reordered successfully" });
    } catch (error) {
      console.error("Error reordering roundtable presenters:", error);
      res.status(500).json({ message: "Failed to reorder presenters" });
    }
  });

  // Schedule routes
  app.get("/api/conventions/:id/schedule", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const schedule = await storage.getSchedule(req.params.id);
      res.json(schedule);
    } catch (error) {
      console.error("Error fetching schedule:", error);
      res.status(500).json({ message: "Failed to fetch schedule" });
    }
  });

  app.post("/api/conventions/:id/initialize-schedule", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.initializeSchedule(req.params.id);
      res.json({ message: "Schedule initialized" });
    } catch (error) {
      console.error("Error initializing schedule:", error);
      res.status(500).json({ message: "Failed to initialize schedule" });
    }
  });

  app.patch("/api/sessions/:id/assign", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { timeSlotId, slotIndex, roomId } = req.body;
      const updated = await storage.assignSession(req.params.id, timeSlotId, slotIndex, roomId);
      res.json(updated);
    } catch (error) {
      console.error("Error assigning session:", error);
      res.status(500).json({ message: "Failed to assign session" });
    }
  });

  app.patch("/api/sessions/:id/unassign", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const updated = await storage.unassignSession(req.params.id);
      res.json(updated);
    } catch (error) {
      console.error("Error unassigning session:", error);
      res.status(500).json({ message: "Failed to unassign session" });
    }
  });

  // Stats routes
  app.get("/api/conventions/:id/stats", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const stats = await storage.getConventionStats(req.params.id);
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  app.get("/api/conventions/:id/capacity", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const baseCapacityData = await storage.getCapacityPlanningData(req.params.id);
      
      const schedule = await storage.getSchedule(req.params.id);
      const rooms = await storage.getRooms(req.params.id);
      
      const { DEFAULT_PLANNING_SETTINGS, migratePlanningSettings } = await import("@shared/schema");
      const rawSettings = convention.planningSettings || DEFAULT_PLANNING_SETTINGS;
      const planningSettings = migratePlanningSettings(rawSettings, convention.days);
      
      const { calculateCapacity } = await import("./lib/capacity-calculator");
      const calculations = calculateCapacity(
        planningSettings,
        schedule.map((slot: any) => ({
          day: slot.day,
          maxConcurrentSessions: slot.maxConcurrentSessions || 1,
        })),
        rooms.map((room: any) => ({
          type: (room.type as "concurrent" | "single-event") || "concurrent",
        }))
      );
      
      res.json({
        ...baseCapacityData,
        calculations,
        planningSettings,
      });
    } catch (error) {
      console.error("Error fetching capacity data:", error);
      res.status(500).json({ message: "Failed to fetch capacity data" });
    }
  });

  app.patch("/api/conventions/:id/planning-settings", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const access = await storage.checkUserAccess(req.params.id, userId);
      
      console.log(`Planning settings update: userId=${userId}, conventionId=${req.params.id}, hasAccess=${access.hasAccess}, role=${access.role}, isOwner=${access.isOwner}`);
      
      if (!access.hasAccess) {
        console.log(`Access denied for user ${userId} on convention ${req.params.id}`);
        return res.status(403).json({ message: "Access denied" });
      }
      
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      const { planningSettingsSchema } = await import("@shared/schema");
      const validated = planningSettingsSchema.parse(req.body);
      
      const updated = await storage.updateConvention(req.params.id, {
        planningSettings: validated,
      });
      
      res.json(updated);
    } catch (error: any) {
      if (error?.name === "ZodError") {
        return res.status(400).json({ message: "Invalid planning settings", errors: error.errors });
      }
      console.error("Error updating planning settings:", error);
      res.status(500).json({ message: "Failed to update planning settings" });
    }
  });

  // Collaborator routes
  app.get("/api/conventions/:id/collaborators", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const access = await storage.checkUserAccess(req.params.id, userId);
      
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const collaborators = await storage.getCollaborators(req.params.id);
      res.json(collaborators);
    } catch (error) {
      console.error("Error fetching collaborators:", error);
      res.status(500).json({ message: "Failed to fetch collaborators" });
    }
  });

  app.post("/api/conventions/:id/collaborators", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Only owner can add collaborators
      if (convention.userId !== userId) {
        return res.status(403).json({ message: "Only the owner can invite collaborators" });
      }
      
      const { email, role } = req.body;
      
      // Find user by email
      const targetUser = await storage.getUserByEmail(email);
      if (!targetUser) {
        return res.status(404).json({ message: "User with that email not found. They must sign in to ConventionFlow first." });
      }
      
      // Don't allow adding owner as collaborator
      if (targetUser.id === userId) {
        return res.status(400).json({ message: "Cannot add yourself as collaborator" });
      }
      
      const collaborator = await storage.addCollaborator({
        conventionId: req.params.id,
        userId: targetUser.id,
        role: role || "viewer",
        invitedBy: userId,
      });
      
      res.json(collaborator);
    } catch (error) {
      console.error("Error adding collaborator:", error);
      res.status(500).json({ message: "Failed to add collaborator" });
    }
  });

  app.patch("/api/collaborators/:id/role", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const { role } = req.body;
      
      const collab = await storage.getCollaborator(req.params.id);
      if (!collab) {
        return res.status(404).json({ message: "Collaborator not found" });
      }
      
      const convention = await storage.getConvention(collab.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Only the owner can change roles" });
      }
      
      const updated = await storage.updateCollaboratorRole(req.params.id, role);
      res.json(updated);
    } catch (error) {
      console.error("Error updating role:", error);
      res.status(500).json({ message: "Failed to update role" });
    }
  });

  app.delete("/api/collaborators/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      
      const collab = await storage.getCollaborator(req.params.id);
      if (!collab) {
        return res.status(404).json({ message: "Collaborator not found" });
      }
      
      const convention = await storage.getConvention(collab.conventionId);
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Owner can remove anyone, collaborator can remove themselves
      if (convention.userId !== userId && collab.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.removeCollaborator(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Error removing collaborator:", error);
      res.status(500).json({ message: "Failed to remove collaborator" });
    }
  });

  // People directory routes
  const updatePersonSchema = insertPersonSchema.partial().omit({ conventionId: true });
  
  app.get("/api/conventions/:id/people", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const people = await storage.getPeople(req.params.id);
      res.json(people);
    } catch (error) {
      console.error("Error fetching people:", error);
      res.status(500).json({ message: "Failed to fetch people" });
    }
  });

  app.post("/api/conventions/:id/people", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertPersonSchema.parse({
        ...req.body,
        conventionId: req.params.id,
      });
      const person = await storage.createPerson(validatedData);
      res.status(201).json(person);
    } catch (error: any) {
      console.error("Error creating person:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create person" });
    }
  });

  app.post("/api/conventions/:id/people/bulk-import", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate request body
      if (!Array.isArray(req.body.people)) {
        return res.status(400).json({ message: "Request body must contain an array of people" });
      }
      
      if (req.body.people.length === 0) {
        return res.status(400).json({ message: "No people data provided" });
      }
      
      if (req.body.people.length > 1000) {
        return res.status(400).json({ message: "Maximum 1000 people per import" });
      }
      
      const results: ImportResult = {
        successful: 0,
        failed: 0,
        failures: []
      };
      
      // Process each person
      for (let i = 0; i < req.body.people.length; i++) {
        const personData = req.body.people[i];
        try {
          const validatedData = insertPersonSchema.parse({
            ...personData,
            conventionId: req.params.id,
          });
          await storage.createPerson(validatedData);
          results.successful++;
        } catch (error: any) {
          results.failed++;
          results.failures.push({
            row: i + 1,
            data: personData,
            error: error.name === 'ZodError' 
              ? error.errors.map((e: any) => `${e.path.join('.')}: ${e.message}`).join(', ')
              : error.message || "Unknown error"
          });
        }
      }
      
      res.status(200).json(results);
    } catch (error: any) {
      console.error("Error in bulk person import:", error);
      res.status(500).json({ message: "Failed to process bulk import" });
    }
  });

  app.patch("/api/conventions/:conventionId/people/:personId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = updatePersonSchema.parse(req.body);
      
      // Reject empty payloads
      if (Object.keys(validatedData).length === 0) {
        return res.status(400).json({ message: "No valid fields to update" });
      }
      
      const person = await storage.updatePerson(req.params.personId, req.params.conventionId, validatedData);
      
      if (!person) {
        return res.status(404).json({ message: "Person not found" });
      }
      
      res.json(person);
    } catch (error: any) {
      console.error("Error updating person:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update person" });
    }
  });

  app.delete("/api/conventions/:conventionId/people/:personId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deletePerson(req.params.personId, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting person:", error);
      if (error.message === "Cannot delete person who is assigned to sessions") {
        return res.status(409).json({ message: error.message });
      }
      if (error.message === "Person not found or does not belong to this convention") {
        return res.status(404).json({ message: "Person not found" });
      }
      res.status(500).json({ message: "Failed to delete person" });
    }
  });

  // Time Block (Time Slot) Management Routes
  app.get("/api/conventions/:id/time-blocks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const schedule = await storage.getSchedule(req.params.id);
      res.json(schedule);
    } catch (error: any) {
      console.error("Error fetching time blocks:", error);
      res.status(500).json({ message: "Failed to fetch time blocks" });
    }
  });

  app.post("/api/conventions/:id/time-blocks", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertTimeSlotSchema.parse({
        ...req.body,
        conventionId: req.params.id,
      });
      const timeBlock = await storage.createTimeSlot(validatedData);
      res.status(201).json(timeBlock);
    } catch (error: any) {
      console.error("Error creating time block:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create time block" });
    }
  });

  app.patch("/api/time-blocks/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      
      // Get the time block to check access
      const timeBlock = await storage.getTimeSlot(req.params.id);
      
      if (!timeBlock) {
        return res.status(404).json({ message: "Time block not found" });
      }
      
      // Check if user has access to the convention
      const access = await storage.checkUserAccess(timeBlock.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Validate the update data (partial update)
      const updateSchema = insertTimeSlotSchema.partial().omit({ conventionId: true });
      const validatedData = updateSchema.parse(req.body);
      
      // Update the time block
      const updatedBlock = await storage.updateTimeSlot(req.params.id, validatedData);
      res.json(updatedBlock);
    } catch (error: any) {
      console.error("Error updating time block:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update time block" });
    }
  });

  app.delete("/api/time-blocks/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      
      // Get the time block to check access
      const timeBlock = await storage.getTimeSlot(req.params.id);
      
      if (!timeBlock) {
        return res.status(404).json({ message: "Time block not found" });
      }
      
      // Check if user has access to the convention
      const access = await storage.checkUserAccess(timeBlock.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Delete the time block
      await storage.deleteTimeSlot(req.params.id);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting time block:", error);
      res.status(500).json({ message: "Failed to delete time block" });
    }
  });

  // Session role assignment routes
  const roleAssignmentSchema = z.object({
    personId: z.string(),
    role: z.enum(["moderator", "chair"]),
  });

  const chairReorderSchema = z.object({
    orderedAssignmentIds: z.array(z.string()),
  });

  app.get("/api/sessions/:id/roles", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const roles = await storage.getSessionRoles(req.params.id);
      res.json(roles);
    } catch (error) {
      console.error("Error fetching session roles:", error);
      res.status(500).json({ message: "Failed to fetch session roles" });
    }
  });

  app.post("/api/sessions/:id/roles", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = roleAssignmentSchema.parse(req.body);
      
      let assignment;
      if (validatedData.role === "moderator") {
        assignment = await storage.setSessionModerator(req.params.id, validatedData.personId);
      } else {
        assignment = await storage.addSessionChair(req.params.id, validatedData.personId);
      }
      
      res.json(assignment);
    } catch (error: any) {
      console.error("Error assigning role:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.message === "Person is already assigned to this session" || 
          error.message === "Person is already assigned as a chair to this session") {
        return res.status(409).json({ message: error.message });
      }
      if (error.message === "Person not found" || error.message === "Session not found") {
        return res.status(404).json({ message: error.message });
      }
      if (error.message === "Person and session must belong to same convention") {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to assign role" });
    }
  });

  app.delete("/api/sessions/:sessionId/roles/:assignmentId", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.sessionId);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      // Verify assignment belongs to this session
      const roles = await storage.getSessionRoles(req.params.sessionId);
      const assignment = roles.find(r => r.id === req.params.assignmentId);
      
      if (!assignment) {
        return res.status(404).json({ message: "Role assignment not found for this session" });
      }
      
      await storage.removeRoleAssignment(req.params.assignmentId);
      res.status(204).send();
    } catch (error) {
      console.error("Error removing role assignment:", error);
      res.status(500).json({ message: "Failed to remove role assignment" });
    }
  });

  app.put("/api/sessions/:id/roles/reorder", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const session = await storage.getSession(req.params.id);
      
      if (!session) {
        return res.status(404).json({ message: "Session not found" });
      }
      
      const convention = await storage.getConvention(session.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = chairReorderSchema.parse(req.body);
      await storage.reorderSessionChairs(req.params.id, validatedData.orderedAssignmentIds);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error reordering chairs:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.message === "Some assignment IDs are invalid or not chairs") {
        return res.status(400).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to reorder chairs" });
    }
  });

  // Topic Areas routes
  app.get("/api/conventions/:id/topic-areas", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const topicAreas = await storage.getTopicAreas(req.params.id);
      res.json(topicAreas);
    } catch (error) {
      console.error("Error fetching topic areas:", error);
      res.status(500).json({ message: "Failed to fetch topic areas" });
    }
  });

  app.post("/api/conventions/:id/topic-areas", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertTopicAreaSchema.parse({
        ...req.body,
        conventionId: req.params.id
      });
      const topicArea = await storage.createTopicArea(validatedData);
      res.json(topicArea);
    } catch (error: any) {
      console.error("Error creating topic area:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') {
        return res.status(409).json({ message: "A topic area with this name already exists" });
      }
      res.status(500).json({ message: "Failed to create topic area" });
    }
  });

  app.delete("/api/conventions/:conventionId/topic-areas/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteTopicArea(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting topic area:", error);
      if (error.code === '23503') {
        return res.status(409).json({ message: "Cannot delete topic area that is assigned to papers" });
      }
      res.status(500).json({ message: "Failed to delete topic area" });
    }
  });

  app.post("/api/conventions/:id/topic-areas/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { names } = z.object({ names: z.array(z.string().min(1)) }).parse(req.body);
      const result = await storage.bulkCreateTopicAreas(req.params.id, names);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating topic areas:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create topic areas" });
    }
  });

  // Genres routes
  app.get("/api/conventions/:id/genres", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const genres = await storage.getGenres(req.params.id);
      res.json(genres);
    } catch (error) {
      console.error("Error fetching genres:", error);
      res.status(500).json({ message: "Failed to fetch genres" });
    }
  });

  app.post("/api/conventions/:id/genres", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertGenreSchema.parse({
        ...req.body,
        conventionId: req.params.id
      });
      const genre = await storage.createGenre(validatedData);
      res.json(genre);
    } catch (error: any) {
      console.error("Error creating genre:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') {
        return res.status(409).json({ message: "A genre with this name already exists" });
      }
      res.status(500).json({ message: "Failed to create genre" });
    }
  });

  app.delete("/api/conventions/:conventionId/genres/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteGenre(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting genre:", error);
      if (error.code === '23503') {
        return res.status(409).json({ message: "Cannot delete genre that is assigned to papers" });
      }
      res.status(500).json({ message: "Failed to delete genre" });
    }
  });

  app.post("/api/conventions/:id/genres/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { names } = z.object({ names: z.array(z.string().min(1)) }).parse(req.body);
      const result = await storage.bulkCreateGenres(req.params.id, names);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating genres:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create genres" });
    }
  });

  // Critical Methodologies routes
  app.get("/api/conventions/:id/methodologies", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const methodologies = await storage.getMethodologies(req.params.id);
      res.json(methodologies);
    } catch (error) {
      console.error("Error fetching methodologies:", error);
      res.status(500).json({ message: "Failed to fetch methodologies" });
    }
  });

  app.post("/api/conventions/:id/methodologies", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertMethodologySchema.parse({
        ...req.body,
        conventionId: req.params.id
      });
      const methodology = await storage.createMethodology(validatedData);
      res.json(methodology);
    } catch (error: any) {
      console.error("Error creating methodology:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') {
        return res.status(409).json({ message: "A methodology with this name already exists" });
      }
      res.status(500).json({ message: "Failed to create methodology" });
    }
  });

  app.delete("/api/conventions/:conventionId/methodologies/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteMethodology(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting methodology:", error);
      if (error.code === '23503') {
        return res.status(409).json({ message: "Cannot delete methodology that is assigned to papers" });
      }
      res.status(500).json({ message: "Failed to delete methodology" });
    }
  });

  app.post("/api/conventions/:id/methodologies/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { names } = z.object({ names: z.array(z.string().min(1)) }).parse(req.body);
      const result = await storage.bulkCreateMethodologies(req.params.id, names);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating methodologies:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create methodologies" });
    }
  });

  // Themes routes
  app.get("/api/conventions/:id/themes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const themes = await storage.getThemes(req.params.id);
      res.json(themes);
    } catch (error) {
      console.error("Error fetching themes:", error);
      res.status(500).json({ message: "Failed to fetch themes" });
    }
  });

  app.post("/api/conventions/:id/themes", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertThemeSchema.parse({
        ...req.body,
        conventionId: req.params.id
      });
      const theme = await storage.createTheme(validatedData);
      res.json(theme);
    } catch (error: any) {
      console.error("Error creating theme:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') {
        return res.status(409).json({ message: "A theme with this name already exists" });
      }
      res.status(500).json({ message: "Failed to create theme" });
    }
  });

  app.delete("/api/conventions/:conventionId/themes/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteTheme(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting theme:", error);
      if (error.code === '23503') {
        return res.status(409).json({ message: "Cannot delete theme that is assigned to papers" });
      }
      res.status(500).json({ message: "Failed to delete theme" });
    }
  });

  app.post("/api/conventions/:id/themes/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { names } = z.object({ names: z.array(z.string().min(1)) }).parse(req.body);
      const result = await storage.bulkCreateThemes(req.params.id, names);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating themes:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create themes" });
    }
  });

  // Authors endpoints
  app.get("/api/conventions/:id/authors", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const authors = await storage.getAuthors(req.params.id);
      res.json(authors);
    } catch (error) {
      console.error("Error fetching authors:", error);
      res.status(500).json({ message: "Failed to fetch authors" });
    }
  });

  app.post("/api/conventions/:id/authors", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertAuthorSchema.parse({
        ...req.body,
        conventionId: req.params.id
      });
      const author = await storage.createAuthor(validatedData);
      res.json(author);
    } catch (error: any) {
      console.error("Error creating author:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.code === '23505') {
        return res.status(409).json({ message: "An author with this name already exists" });
      }
      res.status(500).json({ message: "Failed to create author" });
    }
  });

  app.delete("/api/conventions/:conventionId/authors/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteAuthor(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error: any) {
      console.error("Error deleting author:", error);
      if (error.message === "Author not found or access denied") {
        return res.status(404).json({ message: "Author not found" });
      }
      if (error.code === '23503') {
        return res.status(409).json({ message: "Cannot delete author that is assigned to papers" });
      }
      res.status(500).json({ message: "Failed to delete author" });
    }
  });

  app.post("/api/conventions/:id/authors/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { names } = z.object({ names: z.array(z.string().min(1)) }).parse(req.body);
      const result = await storage.bulkCreateAuthors(req.params.id, names);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating authors:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create authors" });
    }
  });

  // Paper bulk import endpoint
  app.get("/api/conventions/:id/papers", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const papers = await storage.getAllConventionPapers(req.params.id);
      res.json(papers);
    } catch (error) {
      console.error("Error fetching papers:", error);
      res.status(500).json({ message: "Failed to fetch papers" });
    }
  });

  app.post("/api/conventions/:id/papers/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const { papers } = z.object({ papers: z.array(insertPaperSchema) }).parse(req.body);
      const result = await storage.bulkCreatePapers(req.params.id, papers);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating papers:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create papers" });
    }
  });

  app.post("/api/conventions/:id/roundtables/bulk", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const roundtableSchema = z.object({
        roundtables: z.array(z.object({
          title: z.string(),
          presenters: z.array(z.object({
            name: z.string(),
            school: z.string().optional(),
            isOrganizer: z.boolean()
          }))
        }))
      });

      const { roundtables } = roundtableSchema.parse(req.body);
      const result = await storage.bulkCreateRoundtables(req.params.id, roundtables);
      res.json(result);
    } catch (error: any) {
      console.error("Error bulk creating roundtables:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to bulk create roundtables" });
    }
  });

  // Room routes
  app.get("/api/conventions/:id/rooms", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const rooms = await storage.getRooms(req.params.id);
      res.json(rooms);
    } catch (error) {
      console.error("Error fetching rooms:", error);
      res.status(500).json({ message: "Failed to fetch rooms" });
    }
  });

  app.post("/api/conventions/:id/rooms", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertRoomSchema.omit({ conventionId: true }).parse(req.body);
      const room = await storage.createRoom({ ...validatedData, conventionId: req.params.id });
      res.json(room);
    } catch (error: any) {
      console.error("Error creating room:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to create room" });
    }
  });

  app.patch("/api/conventions/:conventionId/rooms/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertRoomSchema.partial().parse(req.body);
      const room = await storage.updateRoom(req.params.id, req.params.conventionId, validatedData);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      
      res.json(room);
    } catch (error: any) {
      console.error("Error updating room:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      res.status(500).json({ message: "Failed to update room" });
    }
  });

  app.delete("/api/conventions/:conventionId/rooms/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteRoom(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting room:", error);
      res.status(500).json({ message: "Failed to delete room" });
    }
  });

  // Room map PDF routes
  app.post("/api/conventions/:id/room-map", express.raw({ type: 'application/pdf', limit: '50mb' }), isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }

      // Extract PDF buffer from request body
      const pdfBuffer = req.body;
      
      if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
        return res.status(400).json({ message: "Invalid PDF file" });
      }

      await storage.uploadRoomMap(req.params.id, pdfBuffer);
      res.json({ message: "Room map uploaded successfully" });
    } catch (error) {
      console.error("Error uploading room map:", error);
      res.status(500).json({ message: "Failed to upload room map" });
    }
  });

  app.get("/api/conventions/:id/room-map", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }

      const pdfBuffer = await storage.getRoomMap(req.params.id);
      
      if (!pdfBuffer) {
        return res.status(404).json({ message: "Room map not found" });
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="room-map.pdf"`);
      res.send(pdfBuffer);
    } catch (error) {
      console.error("Error retrieving room map:", error);
      res.status(500).json({ message: "Failed to retrieve room map" });
    }
  });

  // Room availability routes
  app.get("/api/conventions/:id/room-availability", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const availability = await storage.getRoomAvailability(req.params.id);
      res.json(availability);
    } catch (error) {
      console.error("Error fetching room availability:", error);
      res.status(500).json({ message: "Failed to fetch room availability" });
    }
  });

  app.get("/api/rooms/:id/availability", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const room = await storage.getRoom(req.params.id, req.query.conventionId as string);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }
      
      const convention = await storage.getConvention(room.conventionId);
      if (!convention || convention.userId !== userId) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const availability = await storage.getRoomAvailabilityByRoom(req.params.id, room.conventionId);
      res.json(availability);
    } catch (error) {
      console.error("Error fetching room availability:", error);
      res.status(500).json({ message: "Failed to fetch room availability" });
    }
  });

  app.post("/api/conventions/:id/room-availability", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.id);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.id, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertRoomAvailabilitySchema.omit({ conventionId: true }).parse(req.body);
      const availability = await storage.createRoomAvailability({ ...validatedData, conventionId: req.params.id });
      res.json(availability);
    } catch (error: any) {
      console.error("Error creating room availability:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.message && error.message.includes("overlap")) {
        return res.status(409).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to create room availability" });
    }
  });

  app.patch("/api/conventions/:conventionId/room-availability/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      const validatedData = insertRoomAvailabilitySchema.partial().parse(req.body);
      const availability = await storage.updateRoomAvailability(req.params.id, req.params.conventionId, validatedData);
      
      if (!availability) {
        return res.status(404).json({ message: "Room availability not found" });
      }
      
      res.json(availability);
    } catch (error: any) {
      console.error("Error updating room availability:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.message && error.message.includes("overlap")) {
        return res.status(409).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to update room availability" });
    }
  });

  app.delete("/api/conventions/:conventionId/room-availability/:id", isAuthenticated, async (req: any, res) => {
    try {
      const userId = (req.user as User).id;
      const convention = await storage.getConvention(req.params.conventionId);
      
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user has access (owner or collaborator)
      const access = await storage.checkUserAccess(req.params.conventionId, userId);
      if (!access.hasAccess) {
        return res.status(403).json({ message: "Access denied" });
      }
      
      await storage.deleteRoomAvailability(req.params.id, req.params.conventionId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting room availability:", error);
      res.status(500).json({ message: "Failed to delete room availability" });
    }
  });

  // Admin routes - chain isAuthenticated first to handle token refresh
  app.get("/api/admin/users", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users);
    } catch (error) {
      console.error("Error fetching all users:", error);
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.get("/api/admin/conventions", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const conventions = await storage.getAllConventionsWithCollaborators();
      res.json(conventions);
    } catch (error) {
      console.error("Error fetching all conventions:", error);
      res.status(500).json({ message: "Failed to fetch conventions" });
    }
  });

  app.post("/api/admin/assign", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const schema = z.object({
        userId: z.string(),
        conventionId: z.string(),
        role: z.enum(["viewer", "editor"]),
      });
      
      const { userId, conventionId, role } = schema.parse(req.body);
      
      // Check if convention exists
      const convention = await storage.getConvention(conventionId);
      if (!convention) {
        return res.status(404).json({ message: "Convention not found" });
      }
      
      // Check if user exists
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Add user as collaborator
      const invitedBy = (req.user as User).id;
      const collaborator = await storage.addCollaborator({
        conventionId,
        userId,
        role,
        invitedBy,
      });
      
      res.status(201).json(collaborator);
    } catch (error: any) {
      console.error("Error assigning user to convention:", error);
      if (error.name === 'ZodError') {
        return res.status(400).json({ message: "Invalid data", errors: error.errors });
      }
      if (error.message && error.message.includes("already a collaborator")) {
        return res.status(409).json({ message: error.message });
      }
      res.status(500).json({ message: "Failed to assign user" });
    }
  });

  app.delete("/api/admin/unassign/:collaboratorId", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      await storage.removeCollaborator(req.params.collaboratorId);
      res.status(204).send();
    } catch (error) {
      console.error("Error removing collaborator:", error);
      res.status(500).json({ message: "Failed to remove collaborator" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
