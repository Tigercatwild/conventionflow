# Convention Planning Platform - Design Guidelines

## Design Approach
**System-Based with Productivity Focus**: Drawing inspiration from modern SaaS platforms like Linear, Notion, and Asana. The design prioritizes clarity, efficiency, and data density while maintaining visual appeal for the marketing landing page.

## Core Design Elements

### Typography
- **Primary Font**: Inter (Google Fonts)
- **Hierarchy**:
  - Hero Headlines: 4xl-5xl, font-weight-700
  - Section Headers: 2xl-3xl, font-weight-600
  - Dashboard Headers: xl-2xl, font-weight-600
  - Body Text: base, font-weight-400
  - Labels/Meta: sm, font-weight-500
  - Captions: xs, font-weight-400

### Layout System
**Tailwind Spacing Primitives**: Use units of 2, 4, 8, 12, 16, 20, 24 for consistent rhythm
- Component padding: p-4, p-6, p-8
- Section spacing: py-12, py-16, py-20 (mobile to desktop)
- Gaps: gap-4, gap-6, gap-8
- Container max-widths: max-w-7xl for full sections, max-w-4xl for content

### Component Library

**Landing Page Components**:
- **Hero Section** (80vh): Clean headline + subheadline, dual CTA buttons (primary + secondary), trust indicator strip below ("Trusted by 500+ academic conferences")
- **Features Grid**: 3-column grid (lg:grid-cols-3) with icon + title + description cards, subtle hover lift effect
- **Visual Demo Section**: Large screenshot/mockup of the schedule builder interface with callout annotations
- **Benefits Section**: 2-column alternating layout (image/screenshot + text) highlighting key workflows
- **Testimonials**: 3-column cards with user photo, quote, name/institution
- **Pricing/CTA Section**: Centered with strong headline, button, and supporting text
- **Footer**: 4-column layout (Product, Resources, Company, Contact) with newsletter signup

**Dashboard Components**:
- **Top Navigation**: Logo left, project switcher center, user menu right (h-16)
- **Project Card**: Rounded cards in grid showing convention name, dates, session count, last modified
- **Session Builder**: Time-slot grid with sticky headers, drag-drop zones, session cards with gradients
- **Sidebar Panels**: 320px width for session lists, filters, paper assignments
- **Calculation Cards**: Stats display with large numbers, labels, optional charts
- **Modals**: Centered overlays with backdrop blur, max-w-2xl to max-w-4xl depending on content

### Visual Elements

**Session Type Color System** (maintain from original):
- Paper Sessions: Purple gradient (from-purple-600 to-purple-800)
- Posters: Pink gradient (from-pink-500 to-rose-600)
- Workshops: Orange gradient (from-orange-500 to-yellow-500)
- Keynotes: Red gradient (from-red-600 to-red-700)
- Ceremonies: Teal gradient (from-teal-600 to-blue-900)
- Plenary: Soft gradient (from-teal-400 to-pink-300)

**Interactive States**:
- Drag-drop zones: Dashed borders (border-dashed), hover state with subtle fill
- Session cards: Shadow on hover (hover:shadow-lg), slight lift (hover:-translate-y-1)
- Buttons: Transform on hover (hover:scale-105), active state (active:scale-95)

### Icons
**Heroicons** (via CDN) for all UI elements:
- Navigation: calendar, chart-bar, cog, user-circle
- Actions: plus, trash, edit, download, upload
- Status: check-circle, exclamation, information-circle

### Animations
**Minimal and purposeful only**:
- Page transitions: Simple fade-in (0.3s)
- Drag-and-drop: Smooth transform on grab/release
- Modal overlays: Backdrop fade + content scale-up
- NO scroll-triggered animations, parallax, or decorative motion

### Images

**Landing Page**:
1. **Hero Section**: Full-width background image showing a professional conference hall or convention center (subtle overlay to ensure text readability)
2. **Visual Demo**: Screenshot of the actual schedule builder interface with sessions placed in time slots
3. **Benefits Section**: Alternating authentic photos - conference organizers at work, event schedules on tablets, happy attendees
4. **Testimonials**: Headshots of conference organizers/academic professionals

**Dashboard**: No decorative images - focus on functional UI and data visualization

### Dashboard-Specific Patterns

**Empty States**: Centered illustrations with helpful text and primary action button
**Data Tables**: Striped rows (odd:bg-gray-50), hover highlights, sortable headers
**Schedule Grid**: Sticky time headers (position-sticky left-0), color-coded sessions, concurrent slot containers
**Charts**: Use Chart.js for bar charts (session distribution) and pie charts (room utilization)

### Responsive Strategy
- **Landing**: Mobile-first, stack columns on small screens, hero remains impactful at 60vh mobile
- **Dashboard**: Optimized for desktop (min-width 1024px recommended), tablet support with collapsible sidebars
- **Schedule Grid**: Horizontal scroll on smaller viewports with sticky time column

### Key Differentiators
- **Professional credibility**: Clean, modern aesthetic that academic institutions trust
- **Data-dense efficiency**: Maximize information display without overwhelming
- **Intuitive interactions**: Drag-drop feels natural, modals are contextual, feedback is immediate
- **Export-ready**: PDF generation maintains visual hierarchy and branding