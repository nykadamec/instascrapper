# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Package Management
- Always use `pnpm` as the package manager (not npm)
- Install dependencies: `pnpm install`

### Running the Application
- `pnpm run dev` - Development server with auto-reload (recommended)
- `pnpm run dev:http` - HTTP-only development (no SSL)
- `pnpm start` - Production server
- `cd frontend && pnpm run dev` - Frontend server (port 3001)

### Testing
- `pnpm run test:new` - Run single test: `tests/test-apify-new.js`
- `pnpm run test:apify` - Apify service tests
- `pnpm run test:full` - Full pipeline tests
- `pnpm run test:debug` - Debug tests
- `pnpm run test:all` - Run all backend tests

### Other Useful Commands
- `pnpm run serve` - Serve frontend static files
- `pnpm run kill` - Kill Node.js processes (Windows)

## Language Requirements
- Always respond to users in Czech language
- No emojis in code or responses
- Use clear, descriptive error messages in Czech when appropriate

## Architecture Overview

### Backend Structure (`/backend/src/`)
- **Express.js server** with modular architecture
- **Services Layer** (`services/`): Business logic including ApifyService, AuthService, SessionManager
- **Routes** (`routes/`): REST API endpoints with authentication middleware
- **Middleware** (`middleware/`): Auth, CORS, error handling, metrics
- **Utils** (`utils/`): Database operations (D1/SQLite), logging, image processing
- **Configuration**: Environment variables in `.env.local`, server config in `/config`

### Frontend Structure (`/frontend/src/modules/`)
- **Vanilla JavaScript** with modular ES6 imports
- **Core modules** (`core/`): App.js, Auth.js - main application logic
- **Services** (`services/`): HistoryManager, UserSettingsManager - data management
- **UI modules** (`ui/`): TabManager, ModalManager - interface components
- **Templates**: HTML templates for dynamic content
- **No build process** - uses TailwindCSS via CDN

### Key Architectural Patterns
- **History Management**: Smart caching with user activity detection, session storage for instant loading, background refresh without blocking UI
- **Authentication**: JWT-based with session management and user settings
- **Image Processing**: Server-side download and R2 storage, client-side lazy loading
- **Mobile-First**: Responsive design with device detection and mobile-only mode

## Code Style Guidelines
- **Imports**: CommonJS `require()` for backend, ES6 `import/export` for frontend
- **Naming**: PascalCase (classes), camelCase (functions/variables), UPPER_SNAKE_CASE (constants)
- **Error Handling**: Custom error classes, clear error messages, never mask with default data
- **Security**: No hardcoded secrets, input validation, parameterized queries
- **Testing**: Use existing test patterns, delete test code after validation

## Important Development Notes
- Application is mobile-first with optional desktop mode
- Instagram scraping via Apify service with proxy support
- History uses smart caching: 30min base + extensions based on user activity (max 2 hours)
- Background refresh runs every 5 minutes when user is active
- Session storage provides instant loading on page refresh
- All image processing happens server-side with R2 storage
- Authentication required for most operations 
