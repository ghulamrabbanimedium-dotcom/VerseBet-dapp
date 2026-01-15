# VerseBet - Personal Portfolio with Guestbook

## Overview

This is a full-stack web application built as a personal portfolio site with a digital guestbook feature. The project uses a modern React frontend with a Node.js/Express backend, connected to a PostgreSQL database. The application allows visitors to view a minimalist portfolio landing page and leave messages in a guestbook.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight alternative to React Router)
- **State Management**: TanStack React Query for server state
- **Styling**: Tailwind CSS with shadcn/ui component library
- **Animations**: Framer Motion for smooth entry animations
- **Icons**: Lucide React
- **Fonts**: Inter (body text) and Space Grotesk (headings) via Google Fonts
- **Build Tool**: Vite with hot module replacement

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript (compiled with tsx for development, esbuild for production)
- **API Pattern**: RESTful endpoints defined in `shared/routes.ts` with Zod validation
- **Database ORM**: Drizzle ORM with PostgreSQL dialect

### Project Structure
```
├── client/          # React frontend application
│   └── src/
│       ├── components/  # UI components (shadcn/ui + custom)
│       ├── hooks/       # Custom React hooks
│       ├── lib/         # Utilities and query client
│       └── pages/       # Page components
├── server/          # Express backend
│   ├── db.ts        # Database connection
│   ├── routes.ts    # API route handlers
│   ├── storage.ts   # Data access layer
│   └── index.ts     # Server entry point
├── shared/          # Shared code between client/server
│   ├── schema.ts    # Drizzle database schema
│   └── routes.ts    # API route definitions with Zod schemas
└── migrations/      # Drizzle database migrations
```

### Data Flow
1. Frontend components use custom hooks (`use-greetings.ts`) that wrap React Query
2. API requests are validated against Zod schemas defined in `shared/routes.ts`
3. Backend routes parse requests and delegate to the storage layer
4. Storage layer uses Drizzle ORM to interact with PostgreSQL
5. Responses are validated and returned to the client

### Database Schema
Single table design with a `greetings` table:
- `id`: Serial primary key
- `name`: Text (required)
- `message`: Text (required)

### Key Design Decisions
- **Shared Types**: TypeScript types and Zod schemas are shared between frontend and backend via the `shared/` directory, ensuring type safety across the stack
- **Component Library**: Uses shadcn/ui (new-york style) for consistent, accessible UI components
- **Path Aliases**: Configured `@/` for client imports and `@shared/` for shared code
- **Build Optimization**: Production build bundles common dependencies to reduce cold start times

## External Dependencies

### Database
- **PostgreSQL**: Primary database, connection via `DATABASE_URL` environment variable
- **Drizzle ORM**: Type-safe database queries with automatic schema inference
- **connect-pg-simple**: PostgreSQL session store (available but not currently used)

### Frontend Libraries
- **@tanstack/react-query**: Server state management and caching
- **@radix-ui/***: Accessible UI primitives (used by shadcn/ui)
- **react-hook-form**: Form handling with Zod resolver
- **framer-motion**: Animation library
- **wouter**: Client-side routing

### Development Tools
- **Vite**: Development server with HMR
- **drizzle-kit**: Database migration and schema management
- **esbuild**: Production bundling for server code

### Replit-Specific
- **@replit/vite-plugin-runtime-error-modal**: Error overlay for development
- **@replit/vite-plugin-cartographer**: Development tooling
- **@replit/vite-plugin-dev-banner**: Development environment indicator