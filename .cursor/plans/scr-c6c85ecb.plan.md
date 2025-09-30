<!-- c6c85ecb-d6ff-4941-a28f-246c610f3618 04728438-808c-4b94-b9e6-85655285111b -->
# Server-side scraping job + SSE (bez nových souborů)

**Cíl**: Scraping poběží na serveru i při backgroundu mobilního prohlížeče. Frontend pouze založí job a sleduje průběh (SSE/polling). Úpravy provedeme jen v existujících souborech.

### Backend

- Upravit `backend/src/services/apifyService.js`:
  - Přidat in-memory registry jobů (Map podle userId/jobId), EventEmitter na progress.
  - Funkce `startJob(userId, params)` (vrací `jobId`), `getJobStatus(jobId)`, `subscribe(jobId, handler)`, `unsubscribe(jobId, handler)`.
  - Při průběhu volat emitter: `{ progress, total, message }`; při dokončení stav `completed`/`failed`.
- Upravit `backend/src/routes/apify.js`:
  - `POST /api/apify/jobs` — založí job, vrátí `{ jobId }`. Blokuje 2. běh pro stejného uživatele (409).
  - `GET /api/apify/jobs/:jobId/status` — vrátí `{ state, progress, total, error }`.
  - `GET /api/apify/jobs/:jobId/stream` — SSE stream s heartbeatem a progress eventy.
- Případně upravit `backend/src/middleware/cors.js` tak, aby neblokoval `text/event-stream` a povolil `Cache-Control`/`Connection` hlavičky pro SSE.

Krátká ukázka SSE handleru (nový kód):
res.set({
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive',
});
res.flushHeaders && res.flushHeaders();
const heartbeat = setInterval(() => res.write(':keep-alive\n\n'), 25000);
const push = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
subscribe(jobId, push);
req.on('close', () => { clearInterval(heartbeat); unsubscribe(jobId, push); });

### Frontend

- Upravit `frontend/src/modules/ScrapingManager.js`:
  - Při startu scrapingu: `POST /api/apify/jobs`, uložit `jobId` do `localStorage/sessionStorage`.
  - Připojit `EventSource` na `.../jobs/:jobId/stream`; aktualizovat UI přes `UIManager`.
  - Fallback: pokud SSE padne/není podporováno, přejít na polling `.../status`.
  - Při návratu do app zkontrolovat uložený `jobId` a znovu se připojit.
- Lehké napojení do `frontend/src/modules/UIManager.js` (zobrazení průběhu a stavů).

Krátká ukázka klienta (nový kód):
const source = new EventSource(`/api/apify/jobs/${jobId}/stream`, { withCredentials: true });
source.onmessage = (e) => {
  const data = JSON.parse(e.data);
  // UI update
};
source.onerror = () => { source.close(); /* switch to polling */ };

### Testy a ověření

- Aktualizovat existující test `tests/test-apify-status.js` tak, aby volal `POST /jobs` a poté periodicky `GET /jobs/:jobId/status` až do `completed`/`failed`.
- Zkontrolovat `tests/test-app-working.js`/`tests/test-endpoint-debug.js` pro regresi.

### Bezpečnost a limity

- Jeden běžící job na uživatele (409 při pokusu o další).
- JobId vázat na session uživatele (middleware `auth.js`).
- Heartbeat v SSE (25s) kvůli proxy timeoutům.

### To-dos

- [ ] Přidat job registry a progress emitter do apifyService.js
- [ ] Rozšířit apify.js o POST /jobs, GET /jobs/:jobId/status, /stream
- [ ] Upravit cors.js pro text/event-stream a SSE hlavičky
- [ ] Upravit ScrapingManager.js: start job, SSE, fallback polling
- [ ] Napojit UIManager.js na progress/stavy jobu