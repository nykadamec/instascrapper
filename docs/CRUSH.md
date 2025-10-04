# Instagram Scraper - Development Guide

## Build/Test Commands
- `pnpm run dev` - Development server with auto-reload
- `pnpm run dev:http` - HTTP-only development (no SSL)
- `pnpm start` - Production server
- `pnpm run test:new` - Run single test: `tests/test-apify-new.js`
- `pnpm run test:apify`, `pnpm run test:full`, `pnpm run test:debug` - Service tests
- `pnpm run test:all` - Run all backend tests
- `cd frontend && pnpm run dev` - Frontend server (port 3001)
- `cd backend && pnpm run dev` - Backend development server
- Use `pnpm` as package manager

## Code Style Guidelines
**Imports:** CommonJS `require()` for backend, ES6 `import/export` for frontend
**Naming:** PascalCase (classes), camelCase (functions/variables), UPPER_SNAKE_CASE (constants)
**Files:** kebab-case (utilities), PascalCase (classes), clear descriptive names
**Error Handling:** Custom errors (`ValidationError`, `ConfigurationError`, `ExternalServiceError`)
**Error Format:** `"Error: [clear problem description]"` - never mask with default data
**Comments:** English only, explain "why" not "what", concise, useful, no emojis
**Architecture:** Backend (services→routes→utils→middleware→models), Frontend (modules→templates→utils→locales)

## Mandatory Rules (Pre-Commit)
- Always respond to users in Czech language
- Code tested and functional, no emojis, errors corrected
- Style consistent with existing codebase, no unauthorized dependencies
- Direct editing of existing files only (NEVER create new files without authorization)
- Security verified, performance acceptable, meaningful tests added
- Use existing APIs/libraries only, verify method existence before use
- No hardcoded secrets, validate/sanitize inputs, parameterized queries
- Delete test code after validation, use fixed test data
- Analyze entire codebase before modifications, respect patterns/conventions
- For fallbacks: ONLY clear error message, no complex recovery logic</content>
<parameter name="file_path">CRUSH.md