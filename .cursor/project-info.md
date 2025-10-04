# Project Info

## 📌 Overview
Moderní webová aplikace pro extrakci a stahování médií z Instagram příspěvků pomocí Apify. Aplikace nabízí čisté, responzivní UI s glassmorphism efekty a integrovanou konzolí pro debugging.

- Název projektu: instagram-scraper
- Datum inicializace: 2025-10-03 15:30:00
- Autor: nykadamec

---

## ⚙️ Tech Stack
- Frontend: HTML5, TailwindCSS 4 (CDN), Vanilla JavaScript
- Backend: Node.js, Express.js
- Databáze: SQLite3
- AI/ML: Nezjistěno
- Další knihovny: axios, bcryptjs, cors, dotenv, express, jsonwebtoken, winston, concurrently, http-server, nodemon, shadcn

---

## 🚀 Funkce a schopnosti
- Modern UI s glassmorphism efekty a responzivním designem
- Extrakce fotek a videí z Instagram příspěvků pomocí Apify
- Integrovaná konzole pro debugging a monitoring
- Plná přístupnost s ARIA podporou a klávesovou navigací
- Mobilní responzivita pro všechna zařízení
- REST API s Express.js
- Middleware pro autentizaci, CORS a error handling
- Session management
- Historie stahování
- Uživatelské nastavení
- SSL podpora

---

## 📂 Struktura projektu
- backend/
- data/
- docs/
- frontend/
- logs/
- node_modules/
- ssl/
- tests/
- AGENTS.md
- CLOUDFLARE_SETUP.md
- CRUSH.md
- PLAN.md
- README.md
- app.js
- package.json
- pnpm-lock.yaml
- pnpm-workspace.yaml
- run-batches.sh
- wrangler.toml

---

## 📝 TODO / Roadmap
- Dokončit refaktorování architektury podle PLAN.md
- Implementovat feature-based strukturu pro frontend moduly
- Přesunout templates do UI komponent
- Aktualizovat .gitignore pro bezpečnost
- Vytvořit config/ složku pro konfigurační soubory
- Přidat komplexnější testy
- Napsat detailní API dokumentaci
- Optimalizovat výkon a velikost bundle
