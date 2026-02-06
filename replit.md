# ConventionFlow - Academic Conference Planning Platform

## Overview

ConventionFlow is a SaaS platform designed for organizing academic conventions and conferences. The application enables conference organizers to manage concurrent sessions, schedule papers, optimize room allocation, and visualize schedules. It follows a modern productivity-focused design approach inspired by Linear, Notion, and Asana, prioritizing clarity, efficiency, and data density.

**Architecture: Explicit Time Block Model**  
Sessions can be created with or without scheduling information (day, startTime, endTime). Unscheduled sessions can be assigned later to manually defined time blocks. The Visual Schedule uses explicit time blocks (defined by organizers) rather than deriving them from session times. Each time block has a label, time range, and maximum concurrent session capacity. Sessions are matched to time blocks by day and normalized time (HH:mm format). Time slots remain in the database for backward compatibility but the Visual Schedule now uses the time blocks system.

The platform allows users to:
- Create and manage multiple convention projects
- **Collaborate with team members**: Invite collaborators by email to view or edit conventions together (each using their own registered account)
- Define convention parameters (days, concurrent sessions, room capacity)
- Manage venue inventory with room types (concurrent multi-session rooms vs single-event ballrooms)
- Create different types of sessions (paper sessions, posters, workshops, keynotes, ceremonies, plenary, roundtables)
- **Create unscheduled sessions**: Sessions can be created without day/time information for later assignment
- **Define time blocks manually**: Organizers create explicit time blocks with custom labels (e.g., "Morning Session", "Afternoon Panel")
- **Assign unscheduled sessions to time blocks**: Dropdown interface for scheduling unscheduled sessions with capacity tracking
- Schedule sessions with specific start and end times (6:00 AM - 10:00 PM start window)
- Visual schedule displays manually defined time blocks with labels, capacity (e.g., "2/5 sessions"), and time ranges
- Manage roundtable sessions with dedicated organizer and multiple presenters
- Manage a reusable directory of people (moderators and chairs) for assignment to sessions
- Moderators are required only for paper sessions; other session types can have optional moderators
- Import papers and sessions in bulk via CSV with optional time fields for unscheduled imports
- Assign papers to sessions with presenter and timing information
- Assign sessions to specific rooms from pre-configured room inventory (dropdown selection)
- Generate analytics and reports on convention planning progress

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Technology Stack:**
- React with TypeScript using Vite as the build tool
- Wouter for client-side routing (lightweight alternative to React Router)
- TanStack Query (React Query) for server state management and API calls
- Shadcn UI component library built on Radix UI primitives
- Tailwind CSS with custom design system based on "new-york" style

**Design System:**
- Typography: Inter font family from Google Fonts
- Layout: Tailwind spacing primitives (2, 4, 8, 12, 16, 20, 24)
- Color-coded session types with gradient backgrounds (purple for papers, pink for posters, orange for workshops, red for keynotes, teal gradients for ceremonies/plenary, blue-to-indigo for roundtables)
- Component library includes landing pages, dashboards, modals, and schedule builders

**State Management:**
- TanStack Query for API data with infinite stale time (no automatic refetching)
- Global 401 error handling automatically invalidates user query and triggers AuthPage display
- Custom query client configured with shared instance for error handling
- Form state managed with React Hook Form and Zod validation
- Pure SPA navigation without page reloads (reactive routing based on authentication state)

**Key Routes:**
- `/` - Auth page (login/registration) for unauthenticated users, or Home dashboard for authenticated users
- `/convention/:id` - Convention builder with tabbed interface for configuration, sessions, people, rooms, schedule, and analytics
- `/admin` - Admin dashboard for managing users and conventions (admin only)

### Backend Architecture

**Server Framework:**
- Express.js running on Node.js
- TypeScript throughout the entire stack
- ESM module system

**API Design:**
- RESTful API endpoints under `/api` prefix
- Session-based authentication using Passport Local strategy
- All routes protected with `isAuthenticated` middleware
- Consistent error handling with 401/403/404/500 status codes
- Global 401 error handling automatically invalidates user session on frontend

**Authentication Flow:**
- Username/password authentication using Passport Local strategy
- Password hashing with bcrypt (10 salt rounds)
- Session storage in PostgreSQL using connect-pg-simple (7-day TTL)
- User data stored in session (id, email, firstName, lastName, isAdmin)
- Registration endpoint creates new users with hashed passwords
- Login endpoint authenticates users and establishes session
- Logout endpoint destroys session
- Frontend uses global 401 error handling for automatic session expiration recovery

**API Endpoints Structure:**
- `/api/register` - Register new user with email and password
- `/api/login` - Login with email and password
- `/api/logout` - Logout and end session
- `/api/auth/user` - Get current user
- `/api/conventions` - CRUD operations for conventions
- `/api/conventions/:id/collaborators` - Team management (owner only: add/view; collaborators: view)
- `/api/collaborators/:id` - Remove collaborator (owner removes any; collaborator removes self only)
- `/api/collaborators/:id/role` - Update collaborator role (owner only)
- `/api/admin/users` - List all users (admin only)
- `/api/admin/conventions` - List all conventions with collaborators (admin only)
- `/api/admin/assign` - Assign user to convention with role (admin only)
- `/api/admin/unassign/:collaboratorId` - Remove user from convention (admin only)
- `/api/conventions/:id/sessions` - Session management
- `/api/conventions/:id/people` - People directory management (moderators and chairs)
- `/api/conventions/:id/rooms` - Room inventory management with type designation
- `/api/conventions/:id/time-blocks` - Time block CRUD operations (GET, POST for manual schedule blocks)
- `/api/time-blocks/:id` - Delete time block (DELETE)
- `/api/conventions/:id/schedule` - Time slot and schedule operations (including room assignment)
- `/api/sessions/:id` - Individual session operations (PATCH for assigning to time blocks)
- `/api/sessions/:id/roles` - Role assignment operations (moderator and chair assignments)
- `/api/sessions/:id/roundtable-presenters` - Roundtable presenter management (GET, POST, reorder)
- `/api/roundtable-presenters/:id` - Individual presenter operations (PATCH, DELETE)
- `/api/papers` - Paper assignment operations

**Collaboration & Access Control:**
- Multi-user collaboration allows convention owners to invite team members
- Each user signs in with their own account (email and password authentication)
- Owner can invite collaborators by email (users must register first)
- All convention-scoped endpoints use `checkUserAccess()` authorization
- Owners: Full access (delete convention, manage collaborators, edit settings)
- Collaborators: Full read/write access to all content (sessions, people, rooms, papers, etc.) except cannot delete convention or manage team
- Collaborators can leave the team at any time (self-removal)

### Data Storage

**Database:**
- PostgreSQL (via Neon serverless)
- Drizzle ORM for type-safe database operations
- WebSocket connection for serverless compatibility

**Schema Design:**

Core entities:
- `users` - User accounts with email, password (bcrypt hashed), firstName, lastName, isAdmin
- `sessions` - Express session storage (PostgreSQL)
- `conventions` - Convention projects with metadata (days, concurrent sessions, room capacity)
- `conventionCollaborators` - Team members with access to conventions (userId, conventionId, role, invitedBy, createdAt)
- `conventionPeople` - People directory for moderators and chairs (fullName, email, affiliation)
- `rooms` - Venue inventory with name, capacity, type (concurrent vs single-event), building, floor
- `timeSlots` - Schedule time slots with variable maxConcurrentSessions per slot (legacy, for backward compatibility)
- `timeBlocks` - Manually defined time blocks with day, label, startTime (HH:mm), endTime (HH:mm), maxConcurrentSessions, order
- `conventionSessions` - Individual sessions with optional day, startTime (HH:mm), endTime (HH:mm), and room assignments
- `sessionRoleAssignments` - Role assignments linking people to sessions (moderator or chair roles)
- `roundtablePresenters` - Presenters for roundtable sessions with organizer designation
- `papers` - Papers assigned to sessions with author/presenter information and optional school affiliations

Relationships:
- One-to-many: Users → Conventions (ownership)
- Many-to-many: Users ↔ Conventions (via conventionCollaborators for team access)
- One-to-many: Conventions → Collaborators (team members)
- One-to-many: Conventions → People
- One-to-many: Conventions → Rooms
- One-to-many: Conventions → Time Slots (legacy)
- One-to-many: Conventions → Time Blocks (manually defined schedule blocks)
- One-to-many: Conventions → Convention Sessions
- Many-to-one: Convention Sessions → Time Slots (optional, allows unscheduled sessions)
- Logical: Convention Sessions → Time Blocks (matched by day + normalized time, not foreign key)
- Many-to-one: Convention Sessions → Rooms (optional, allows room assignment with validation)
- One-to-many: Convention Sessions → Papers
- One-to-many: Convention Sessions → Roundtable Presenters (with unique organizer constraint)
- Many-to-many: Convention Sessions ↔ People (via sessionRoleAssignments with role distinction)

**Data Access Layer:**
- Storage interface pattern (`IStorage`) for abstraction
- Methods for CRUD operations on all entities
- `checkUserAccess()` authorization helper verifies owner or collaborator access
- **Time normalization:** All session times normalized to HH:mm format (strips seconds) on read and write
- Special operations for schedule management (assign/unassign sessions with room validation)
- Room assignment validation (type compatibility, double-booking prevention, slot capacity limits)
- Type-safe queries using Drizzle's query builder

**Known Limitations:**
- Room assignment backend validation uses transaction-based checks without explicit row locking; concurrent updates to the same slot may require retry logic in high-concurrency scenarios
- Capacity planner calculations focus on concurrent rooms; single-event room inventory is displayed but not fully integrated into utilization analytics (can be added as future enhancement)

### External Dependencies

**Third-Party Libraries:**

Frontend:
- `@radix-ui/*` - Accessible UI primitives for building the component library
- `@tanstack/react-query` - Server state management and data fetching
- `react-hook-form` - Form state and validation
- `zod` - Runtime type validation and schema definition
- `date-fns` - Date manipulation utilities
- `wouter` - Lightweight routing
- `lucide-react` - Icon library
- `tailwindcss` - Utility-first CSS framework
- `class-variance-authority` & `clsx` - Dynamic className generation

Backend:
- `drizzle-orm` - Type-safe ORM
- `@neondatabase/serverless` - Neon PostgreSQL serverless driver
- `express` - Web server framework
- `passport` - Authentication middleware (Passport Local strategy)
- `passport-local` - Local username/password authentication strategy
- `bcryptjs` - Password hashing library
- `express-session` - Session middleware
- `connect-pg-simple` - PostgreSQL session store

Development:
- `vite` - Build tool and dev server
- `tsx` - TypeScript execution for development
- `esbuild` - Production bundler for server code
- `@replit/vite-plugin-*` - Replit-specific development plugins

**External Services:**
- Neon PostgreSQL - Serverless database hosting
- Google Fonts - Web font delivery (Inter font family)

**Build & Deployment:**
- Development: `tsx` for running TypeScript server with hot reload
- Production: `esbuild` bundles server, `vite` bundles client to `dist/public`
- Database migrations: Drizzle Kit push command