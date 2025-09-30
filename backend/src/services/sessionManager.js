const crypto = require('crypto');
const logger = require('../utils/logger');

/**
 * Session Manager
 * Spravuje unikátní sessions s časovými limity a izolovanými stavy
 */
class SessionManager {
  constructor() {
    const fs = require('fs');
    const path = require('path');

    this.sessions = new Map();
    // Map friendly names to session IDs for cross-device resolution
    this.nameMap = new Map();
    // Persistence file for nameMap
    this._dataDir = path.resolve(__dirname, '..', 'data');
    this._nameMapFile = path.join(this._dataDir, 'session-name-map.json');

    // Ensure data dir exists
    try {
      if (!fs.existsSync(this._dataDir)) fs.mkdirSync(this._dataDir, { recursive: true });
    } catch (err) {
      logger.warn('Failed to ensure data directory for session manager', { error: err.message });
    }

    // Try to load persisted nameMap
    try {
      if (fs.existsSync(this._nameMapFile)) {
        const raw = fs.readFileSync(this._nameMapFile, 'utf8');
        const obj = JSON.parse(raw || '{}');
        for (const [name, id] of Object.entries(obj)) {
          this.nameMap.set(name, id);
        }
        logger.info('Loaded persisted session name map', { entries: this.nameMap.size });
      }
    } catch (err) {
      logger.warn('Failed to load persisted name map', { error: err.message });
    }
    this.sessionTimeout = 5 * 60 * 1000; // 5 minut v milisekundách
    this.cleanupInterval = 60 * 1000; // Cleanup každou minutu
    
    // Spustit pravidelné čištění expired sessions
    this.startCleanupTimer();
    
    logger.info('SessionManager initialized', {
      sessionTimeout: this.sessionTimeout,
      cleanupInterval: this.cleanupInterval
    });
  }

  // ============================================
  // Named session mapping (server-side)
  // ============================================
  setSessionName(name, sessionId) {
    if (!name || !sessionId) return false;
    this.nameMap.set(name, sessionId);
    // Persist to disk
    try {
      const fs = require('fs');
      const obj = Object.fromEntries(this.nameMap.entries());
      fs.writeFileSync(this._nameMapFile, JSON.stringify(obj, null, 2), 'utf8');
    } catch (err) {
      logger.warn('Failed to persist nameMap to disk', { error: err.message });
    }
    logger.info('Mapped session name to id', { name, sessionId });
    return true;
  }

  getSessionIdByName(name) {
    if (!name) return null;
    return this.nameMap.get(name) || null;
  }

  clearSessionName(name) {
    if (!name) return false;
    const existed = this.nameMap.has(name);
    if (existed) this.nameMap.delete(name);
    // Persist changes
    try {
      const fs = require('fs');
      const obj = Object.fromEntries(this.nameMap.entries());
      fs.writeFileSync(this._nameMapFile, JSON.stringify(obj, null, 2), 'utf8');
    } catch (err) {
      logger.warn('Failed to persist nameMap to disk after clearing', { error: err.message });
    }
    logger.info('Cleared session name mapping', { name });
    return existed;
  }

  // Reverse lookup: find name by sessionId (returns first matching name)
  getSessionNameById(sessionId) {
    if (!sessionId) return null;
    for (const [name, id] of this.nameMap.entries()) {
      if (id === sessionId) return name;
    }
    return null;
  }

  /**
   * Vytvoří novou session s unikátním ID
   * @param {string} userId - ID uživatele (volitelné)
   * @returns {Object} Session objekt s ID a expiration časem
   */
  createSession(userId = null) {
    const sessionId = this.generateSessionId();
    const expiresAt = Date.now() + this.sessionTimeout;
    
    const session = {
      id: sessionId,
      userId: userId, // Přidání userId do session
      createdAt: Date.now(),
      expiresAt: expiresAt,
      lastAccessed: Date.now(),
      data: {
        results: null,
        status: 'idle',
        error: null,
        progress: 0
      }
    };
    
    this.sessions.set(sessionId, session);
    
    logger.info('New session created', {
      sessionId: sessionId,
      userId: userId,
      expiresAt: new Date(expiresAt).toISOString(),
      totalSessions: this.sessions.size
    });
    
    return {
      sessionId: sessionId,
      userId: userId,
      expiresAt: expiresAt,
      url: `/session/${sessionId}`
    };
  }

  /**
   * Získá session podle ID
   * @param {string} sessionId - ID session
   * @returns {Object|null} Session objekt nebo null pokud neexistuje/expired
   */
  getSession(sessionId) {
    if (!sessionId || typeof sessionId !== 'string') {
      return null;
    }

    const session = this.sessions.get(sessionId);
    
    if (!session) {
      logger.debug('Session not found', { sessionId });
      return null;
    }

    // Kontrola expiration
    if (Date.now() > session.expiresAt) {
      logger.info('Session expired', {
        sessionId: sessionId,
        expiredAt: new Date(session.expiresAt).toISOString()
      });
      this.deleteSession(sessionId);
      return null;
    }

    // Aktualizace last accessed
    session.lastAccessed = Date.now();
    
    return session;
  }

  /**
   * Aktualizuje data v session
   * @param {string} sessionId - ID session
   * @param {Object} data - Nová data pro session
   * @returns {boolean} True pokud byla session aktualizována
   */
  updateSession(sessionId, data) {
    const session = this.getSession(sessionId);
    
    if (!session) {
      return false;
    }

    // Merge nových dat s existujícími
    session.data = { ...session.data, ...data };
    session.lastAccessed = Date.now();
    
    logger.debug('Session updated', {
      sessionId: sessionId,
      dataKeys: Object.keys(data)
    });
    
    return true;
  }

  /**
   * Smaže session
   * @param {string} sessionId - ID session
   * @returns {boolean} True pokud byla session smazána
   */
  deleteSession(sessionId) {
    const existed = this.sessions.has(sessionId);
    
    if (existed) {
      this.sessions.delete(sessionId);
      logger.info('Session deleted', {
        sessionId: sessionId,
        totalSessions: this.sessions.size
      });
    }
    
    return existed;
  }

  /**
   * Získá všechny sessions pro daného uživatele
   * @param {string} userId - ID uživatele
   * @returns {Array} Seznam sessions uživatele
   */
  getUserSessions(userId) {
    if (!userId) return [];
    
    const now = Date.now();
    const userSessions = [];
    
    for (const [sessionId, session] of this.sessions) {
      if (session.userId === userId && now <= session.expiresAt) {
        userSessions.push({
          sessionId: sessionId,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt,
          lastAccessed: session.lastAccessed,
          status: session.data.status,
          data: session.data
        });
      }
    }
    
    return userSessions;
  }

  /**
   * Získá vlastníka session (userId)
   * @param {string} sessionId - ID session
   * @returns {string|null} ID uživatele nebo null
   */
  getSessionOwner(sessionId) {
    const session = this.getSession(sessionId);
    return session ? session.userId : null;
  }

  /**
   * Ověří, zda uživatel vlastní session
   * @param {string} sessionId - ID session
   * @param {string} userId - ID uživatele
   * @returns {boolean} True pokud uživatel vlastní session
   */
  isSessionOwner(sessionId, userId) {
    const sessionOwner = this.getSessionOwner(sessionId);
    return sessionOwner === userId;
  }

  /**
   * Smaže všechny sessions uživatele
   * @param {string} userId - ID uživatele
   * @returns {number} Počet smazaných sessions
   */
  deleteUserSessions(userId) {
    if (!userId) return 0;
    
    let deletedCount = 0;
    
    for (const [sessionId, session] of this.sessions) {
      if (session.userId === userId) {
        this.sessions.delete(sessionId);
        deletedCount++;
      }
    }
    
    if (deletedCount > 0) {
      logger.info('Deleted user sessions', {
        userId: userId,
        deletedCount: deletedCount,
        totalSessions: this.sessions.size
      });
    }
    
    return deletedCount;
  }

  /**
   * Získá všechny aktivní sessions (pro debugging)
   * @returns {Array} Seznam aktivních sessions
   */
  getActiveSessions() {
    const now = Date.now();
    const activeSessions = [];
    
    for (const [sessionId, session] of this.sessions) {
      if (now <= session.expiresAt) {
        activeSessions.push({
          sessionId: sessionId,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt,
          lastAccessed: session.lastAccessed,
          status: session.data.status
        });
      }
    }
    
    return activeSessions;
  }

  /**
   * Generuje unikátní session ID
   * @returns {string} Unikátní session ID
   */
  generateSessionId() {
    // Kombinace timestamp a random bytes pro zajištění unikátnosti
    const timestamp = Date.now().toString(36);
    const randomBytes = crypto.randomBytes(16).toString('hex');
    return `${timestamp}-${randomBytes}`;
  }

  /**
   * Spustí timer pro pravidelné čištění expired sessions
   */
  startCleanupTimer() {
    setInterval(() => {
      this.cleanupExpiredSessions();
    }, this.cleanupInterval);
  }

  /**
   * Vyčistí všechny expired sessions
   */
  cleanupExpiredSessions() {
    const now = Date.now();
    let cleanedCount = 0;
    
    for (const [sessionId, session] of this.sessions) {
      if (now > session.expiresAt) {
        this.sessions.delete(sessionId);
        cleanedCount++;
      }
    }
    
    if (cleanedCount > 0) {
      logger.info('Cleaned up expired sessions', {
        cleanedCount: cleanedCount,
        remainingSessions: this.sessions.size
      });
    }
  }

  /**
   * Získá statistiky session manageru
   * @returns {Object} Statistiky
   */
  getStats() {
    const now = Date.now();
    let activeCount = 0;
    let expiredCount = 0;
    
    for (const session of this.sessions.values()) {
      if (now <= session.expiresAt) {
        activeCount++;
      } else {
        expiredCount++;
      }
    }
    
    return {
      totalSessions: this.sessions.size,
      activeSessions: activeCount,
      expiredSessions: expiredCount,
      sessionTimeout: this.sessionTimeout,
      cleanupInterval: this.cleanupInterval
    };
  }
}

// Singleton instance
const sessionManager = new SessionManager();

module.exports = sessionManager;