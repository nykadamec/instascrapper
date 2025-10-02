// Session Manager Module
// ============================================
// Handles session management, user accounts, and session persistence

class SessionManager {
  constructor() {
    this.sessionId = null;
    this.currentSession = null;
    this.apiEndpoint = '/api/session';
    this.suppressReload = false;
    this._autosaveInterval = null;
    
    // Session name mapping for friendly names
    this.sessionNameMap = new Map();
    this.loadSessionNameMap();
  }

  // ============================================
  // Session Lifecycle
  // ============================================
  
  async init() {
    ConsoleManager.log('SessionManager initializing...');
    
    try {
      // Check for session ID in URL parameters first
      const urlParams = new URLSearchParams(window.location.search);
      const urlSessionId = urlParams.get('session');
      
      if (urlSessionId) {
        ConsoleManager.log(`Found session ID in URL: ${urlSessionId}`);
        await this.loadSession(urlSessionId);
        return;
      }
      
      // Check localStorage for existing session
      const storedSessionId = localStorage.getItem('currentSessionId');
      if (storedSessionId) {
        ConsoleManager.log(`Found stored session ID: ${storedSessionId}`);
        await this.loadSession(storedSessionId);
        return;
      }
      
      // Try to restore from snapshot
      const snapshot = this.loadSnapshot();
      if (snapshot && snapshot.sessionId) {
        ConsoleManager.log(`Found session in snapshot: ${snapshot.sessionId}`);
        await this.loadSession(snapshot.sessionId);
        return;
      }
      
      ConsoleManager.log('No existing session found');
    } catch (error) {
      ConsoleManager.error(`SessionManager init failed: ${error.message}`);
    }
  }

  async createSession() {
    try {
      // Get userId for session creation
      const userId = this.getUserId();
      
      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: userId,
          timestamp: new Date().toISOString()
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to create session: ${response.status}`);
      }

      const session = await response.json();
      this.sessionId = session.id;
      this.currentSession = session;
      
      // Store in localStorage
      localStorage.setItem('currentSessionId', session.id);
      
      ConsoleManager.log(`Session created: ${session.id}`);
      return session;
    } catch (error) {
      ConsoleManager.error(`Failed to create session: ${error.message}`);
      throw error;
    }
  }

  async createNamedSession(name) {
    try {
      const session = await this.createSession();
      if (session && session.id) {
        this.setSessionName(name, session.id);
        ConsoleManager.log(`Named session created: ${name} -> ${session.id}`);
      }
      return session;
    } catch (error) {
      ConsoleManager.error(`Failed to create named session: ${error.message}`);
      throw error;
    }
  }

  async loadSession(sessionId) {
    if (this.suppressReload) {
      ConsoleManager.log('Session reload suppressed');
      return null;
    }

    try {
      const response = await fetch(`${this.apiEndpoint}/${sessionId}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          ConsoleManager.warn(`Session ${sessionId} not found or expired`);
          this.clearSession();
          return null;
        }
        throw new Error(`Failed to load session: ${response.status}`);
      }

      const session = await response.json();
      this.sessionId = session.id;
      this.currentSession = session;
      
      // Store in localStorage
      localStorage.setItem('currentSessionId', session.id);
      
      ConsoleManager.log(`Session loaded: ${session.id}`);
      return session;
    } catch (error) {
      ConsoleManager.error(`Failed to load session: ${error.message}`);
      this.clearSession();
      return null;
    }
  }

  async updateSessionData(data) {
    if (!this.sessionId) {
      throw new Error('No active session to update');
    }

    try {
      const response = await fetch(`${this.apiEndpoint}/${this.sessionId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        throw new Error(`Failed to update session: ${response.status}`);
      }

      const updatedSession = await response.json();
      this.currentSession = updatedSession;
      
      ConsoleManager.log(`Session updated: ${this.sessionId}`);
      return updatedSession;
    } catch (error) {
      ConsoleManager.error(`Failed to update session: ${error.message}`);
      throw error;
    }
  }

  async closeSession() {
    if (!this.sessionId) {
      ConsoleManager.log('No active session to close');
      return;
    }

    try {
      const response = await fetch(`${this.apiEndpoint}/${this.sessionId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (response.ok) {
        ConsoleManager.log('Session closed successfully');
      } else {
        ConsoleManager.warn('Session may have already expired');
      }
    } catch (error) {
      ConsoleManager.error(`Failed to close session: ${error.message}`);
    } finally {
      this.clearSession();
    }
  }

  clearSession() {
    this.sessionId = null;
    this.currentSession = null;
    localStorage.removeItem('currentSessionId');
    this.clearSnapshot();
    
    // Clear URL parameters
    const url = new URL(window.location);
    url.searchParams.delete('session');
    window.history.replaceState({}, '', url);
    
    ConsoleManager.log('Session cleared');
  }

  // ============================================
  // Session Names Management
  // ============================================
  
  setSessionName(name, sessionId) {
    this.sessionNameMap.set(name, sessionId);
    this.saveSessionNameMap();
    ConsoleManager.log(`Session name set: ${name} -> ${sessionId}`);
  }

  getSessionNameById(sessionId) {
    for (const [name, id] of this.sessionNameMap.entries()) {
      if (id === sessionId) {
        return name;
      }
    }
    return null;
  }

  getSessionIdByName(name) {
    return this.sessionNameMap.get(name);
  }

  removeSessionName(name) {
    this.sessionNameMap.delete(name);
    this.saveSessionNameMap();
  }

  saveSessionNameMap() {
    try {
      const mapObject = Object.fromEntries(this.sessionNameMap);
      localStorage.setItem('sessionNameMap', JSON.stringify(mapObject));
    } catch (error) {
      ConsoleManager.error(`Failed to save session name map: ${error.message}`);
    }
  }

  loadSessionNameMap() {
    try {
      const stored = localStorage.getItem('sessionNameMap');
      if (stored) {
        const mapObject = JSON.parse(stored);
        this.sessionNameMap = new Map(Object.entries(mapObject));
        ConsoleManager.log(`Loaded ${this.sessionNameMap.size} session names`);
      }
    } catch (error) {
      ConsoleManager.error(`Failed to load session name map: ${error.message}`);
      this.sessionNameMap = new Map();
    }
  }

  // ============================================
  // Snapshot Management (Local Persistence)
  // ============================================
  
  saveSnapshot(snapshot) {
    try {
      const snapshotData = {
        sessionId: this.sessionId,
        timestamp: new Date().toISOString(),
        ...snapshot
      };
      
      localStorage.setItem('sessionSnapshot', JSON.stringify(snapshotData));
      ConsoleManager.log('Session snapshot saved');
    } catch (error) {
      ConsoleManager.error(`Failed to save snapshot: ${error.message}`);
    }
  }

  loadSnapshot() {
    try {
      const stored = localStorage.getItem('sessionSnapshot');
      if (stored) {
        const snapshot = JSON.parse(stored);
        ConsoleManager.log('Session snapshot loaded');
        return snapshot;
      }
    } catch (error) {
      ConsoleManager.error(`Failed to load snapshot: ${error.message}`);
    }
    return null;
  }

  clearSnapshot() {
    localStorage.removeItem('sessionSnapshot');
    ConsoleManager.log('Session snapshot cleared');
  }

  // ============================================
  // Autosave Management
  // ============================================
  
  startAutosave(dataCallback, interval = 30000) {
    if (this._autosaveInterval) return;
    
    ConsoleManager.log('Starting session autosave');
    this._autosaveInterval = setInterval(() => {
      try {
        if (this.sessionId && dataCallback) {
          const data = dataCallback();
          this.saveSnapshot({ data });
        }
      } catch (err) {
        ConsoleManager.error(`Autosave failed: ${err.message}`);
      }
    }, interval);
  }

  stopAutosave() {
    if (this._autosaveInterval) {
      clearInterval(this._autosaveInterval);
      this._autosaveInterval = null;
      ConsoleManager.log('Stopped session autosave');
    }
  }

  // ============================================
  // Utility Methods
  // ============================================
  
  isSessionActive() {
    return !!this.sessionId;
  }

  getSessionInfo() {
    return {
      id: this.sessionId,
      session: this.currentSession,
      name: this.getSessionNameById(this.sessionId)
    };
  }

  generateSessionUrl(sessionId = null) {
    const id = sessionId || this.sessionId;
    if (!id) return null;
    
    const url = new URL(window.location.origin);
    url.searchParams.set('session', id);
    return url.toString();
  }

  /**
   * Get current user ID from session or generate default
   * @returns {string} User ID
   */
  getUserId() {
    // Try to get from current session
    if (this.currentSession && this.currentSession.userId) {
      return this.currentSession.userId;
    }
    
    // Try to get from authManager if user is logged in
    if (window.authManager && window.authManager.getCurrentUser()) {
      const user = window.authManager.getCurrentUser();
      if (user && user.id) {
        return user.id.toString();
      }
    }
    
    // Try to get from localStorage
    let userId = localStorage.getItem('userId');
    if (!userId) {
      // Generate a default userId (UUID format)
      userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8'; // Use existing folder for now
      localStorage.setItem('userId', userId);
    }
    
    return userId;
  }

  // ============================================
  // Event Handlers for Page Lifecycle
  // ============================================
  
  registerBeforeUnload(dataCallback) {
    window.addEventListener('beforeunload', (e) => {
      try {
        if (this.sessionId && dataCallback) {
          const data = dataCallback();
          this.saveSnapshot({ data });
        }
      } catch (err) {
        // Swallow errors in unload
      }
    });
  }
}

// Export for use in other modules
window.SessionManager = SessionManager;