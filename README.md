# Instagram Scraper

A modern web application for extracting and downloading media from Instagram posts using Apify.

## Projektová Struktura

```
igdown/
├── backend/              # Backend aplikace
│   ├── src/              # Backend source kód
│   │   ├── config/       # Konfigurace
│   │   ├── middleware/   # Middleware (auth, cors, error handling)
│   │   ├── models/       # Datové modely
│   │   ├── routes/       # API routes
│   │   ├── services/     # Business logic (Apify, session management)
│   │   └── utils/        # Pomocné utility
│   └── package.json      # Backend dependencies
├── frontend/             # Frontend aplikace
│   ├── src/              # Frontend source kód
│   │   └── modules/      # JavaScript moduly
│   ├── public/           # Statické soubory
│   │   ├── index.html    # Hlavní HTML soubor
│   │   ├── css/          # CSS soubory (TailwindCSS)
│   │   └── assets/       # Obrázky, fonty atd.
│   ├── dist/             # Zkompilované soubory (pro budoucí build proces)
│   └── package.json      # Frontend dependencies
├── tests/                # Test soubory
│   ├── test-apify-debug.js
│   ├── test-apify-direct.js
│   ├── test-apify-error.js
│   ├── test-apify-format.js
│   ├── test-apify-image-processing.js
│   ├── test-apify-image-processor.js
│   ├── test-apify-public.js
│   ├── test-apify-simple.js
│   ├── test-apify-status.js
│   ├── test-app-working.js
│   ├── test-base64.js
│   ├── test-direct-base64.js
│   ├── test-direct-instagram-base64.js
│   ├── test-endpoint-debug.js
│   ├── test-full-pipeline.js
│   ├── test-history-images.js
│   ├── test-image-api.js
│   ├── test-ui-verification.js
│   └── test-without-auth.js
├── node_modules/         # npm dependencies
├── package-lock.json     # npm lock file
├── package.json          # Hlavní project dependencies
└── README.md            # Project documentation
```

## Features

- **Modern UI**: Clean, responsive design with glassmorphism effects
- **Instagram Media Scraping**: Extract photos and videos from Instagram posts
- **Console Integration**: Built-in console for debugging and monitoring
- **Accessibility**: Full ARIA support and keyboard navigation
- **Mobile Responsive**: Works seamlessly on all device sizes

## Technologies Used

- **Frontend**: HTML5, TailwindCSS 4 (CDN), Vanilla JavaScript
- **Icons**: Lucide Icons
- **Backend**: Node.js, Express.js
- **Scraping**: Apify
- **Testing**: Custom test scripts

## Vývoj

### Předpoklady
- Node.js 16+
- Modern web browser

### Instalace a spuštění

1. **Nainstalujte závislosti:**
   ```bash
   npm install
   ```

2. **Spuštění backend serveru:**
   ```bash
   npm run dev
   # nebo
   npm start
   ```

3. **Spuštění frontend serveru (v novém terminálu):**
   ```bash
   npm run serve
   # nebo
   cd frontend && npm run dev
   ```

4. **Otevřete aplikaci:**
   - Backend API: http://localhost:3000
   - Frontend UI: http://localhost:3001

### Testování
Spuštění testů:
```bash
# Backend testy
node tests/test-apify-simple.js
node tests/test-full-pipeline.js

# Všechny testy
npm run test:all
```

### Build proces
- **Frontend**: Používá CDN pro TailwindCSS, žádný build proces není potřeba
- **Backend**: Spouští se přímo pomocí Node.js

## Použití

1. Otevřete http://localhost:3001 v prohlížeči
2. Zadejte URL Instagram příspěvku
3. Klikněte na "Start scraping" pro získání médií
4. Zobrazte výsledky v hlavní oblasti
5. Sledujte průběh v konzoli

## Konfigurace

Aplikace může být konfigurována pomocí:
- **Backend**: Environment proměnné (`.env.local`), konfigurace v `backend/src/config/`
- **Frontend**: CSS custom properties v `frontend/public/css/style_tailwind.css`
- **JavaScript constants**: V jednotlivých modulech

### Environment proměnné (backend)
- `PORT` - Port pro backend server (výchozí: 3000)
- `APIFY_TOKEN` - API token pro Apify službu
- `CORS_ORIGIN` - Povolené origins pro CORS

## API Endpoints

- `POST /api/apify-scrape` - Hlavní scraping endpoint
- `POST /api/batch-data-url` - Batch konverze obrázků
- `GET /api/apify-scrape/active-runs` - Získání aktivních spuštění

## Bezpečnost

- Všechny scraping operace probíhají na serverové straně
- Žádné API klíče nebo citlivá data na straně klienta
- Validace a sanitizace vstupů
- CORS ochrana pro API endpointy

## Přispívání

1. Forkněte repository
2. Vytvořte feature branch
3. Implementujte změny
4. Přidejte testy pro novou funkcionalitu
5. Odešlete pull request

## Architektura

### Backend (`/backend`)
- **Express.js server** s REST API
- **Modulární struktura** s oddělenými concerns
- **Middleware** pro autentizaci, CORS, error handling
- **Services** pro business logic (Apify, session management)
- **Utils** pro pomocné funkce

### Frontend (`/frontend`)
- **Vanilla JavaScript** s modulární strukturou
- **TailwindCSS** pro styling přes CDN
- **Modern UI** s glassmorphism efekty
- **Responsive design** pro všechna zařízení

## Licence

Tento projekt je určen pro vzdělávací a výzkumné účely. Při používání tohoto nástroje respektujte Terms of Service Instagramu.