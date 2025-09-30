const express = require('express');
const path = require('path');
const sessionManager = require('../services/sessionManager');
const logger = require('../utils/logger');
const { optionalAuth, requireAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/session/create
 * Vytvoří novou session a vrátí unikátní URL
 */
router.post('/create', optionalAuth(), (req, res) => {
  try {
    // Použije userId pokud je uživatel přihlášen, jinak z request body
    const userId = req.user ? req.user.id : (req.body.userId || null);
    const session = sessionManager.createSession(userId);
    
    logger.info('Session creation requested', {
      sessionId: session.sessionId,
      userId: userId,
      requestId: req.requestId,
      ip: req.ip
    });
    
    res.json({
      success: true,
      session: {
        id: session.sessionId,
        userId: session.userId,
        url: session.url,
        expiresAt: session.expiresAt,
        expiresIn: 5 * 60 // 5 minut v sekundách
      }
    });
    
  } catch (error) {
    logger.error('Failed to create session', {
      error: error.message,
      stack: error.stack,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to create session'
    });
  }
});

/**
 * GET /api/session/:sessionId
 * Získá data session
 */
router.get('/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = sessionManager.getSession(sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found or expired'
      });
    }
    
    logger.debug('Session data requested', {
      sessionId: sessionId,
      requestId: req.requestId
    });
    
    res.json({
      success: true,
      session: {
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        lastAccessed: session.lastAccessed,
        data: session.data
      }
    });
    
  } catch (error) {
    logger.error('Failed to get session', {
      error: error.message,
      sessionId: req.params.sessionId,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get session data'
    });
  }
});

/**
 * PUT /api/session/:sessionId
 * Aktualizuje data session
 */
router.put('/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const updateData = req.body;
    
    const success = sessionManager.updateSession(sessionId, updateData);
    
    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Session not found or expired'
      });
    }
    
    logger.debug('Session updated', {
      sessionId: sessionId,
      updateKeys: Object.keys(updateData),
      requestId: req.requestId
    });
    
    res.json({
      success: true,
      message: 'Session updated successfully'
    });
    
  } catch (error) {
    logger.error('Failed to update session', {
      error: error.message,
      sessionId: req.params.sessionId,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to update session'
    });
  }
});

/**
 * DELETE /api/session/:sessionId
 * Smaže session (Close tlačítko)
 */
router.delete('/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params;
    const success = sessionManager.deleteSession(sessionId);
    
    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Session not found'
      });
    }
    
    logger.info('Session closed by user', {
      sessionId: sessionId,
      requestId: req.requestId,
      ip: req.ip
    });
    
    res.json({
      success: true,
      message: 'Session closed successfully'
    });
    
  } catch (error) {
    logger.error('Failed to close session', {
      error: error.message,
      sessionId: req.params.sessionId,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to close session'
    });
  }
});

/**
 * POST /api/session/:sessionId/name
 * Map a friendly name to a sessionId (for cross-device resolution)
 */
router.post('/:sessionId/name', (req, res) => {
  try {
    const { sessionId } = req.params;
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, error: 'Missing name in body' });
    }

    const ok = sessionManager.setSessionName(name, sessionId);
    if (!ok) {
      return res.status(500).json({ success: false, error: 'Failed to set session name' });
    }

    res.json({ success: true, message: `Name '${name}' mapped to session ${sessionId}` });
  } catch (error) {
    logger.error('Failed to set session name', { error: error.message, requestId: req.requestId });
    res.status(500).json({ success: false, error: 'Failed to set session name' });
  }
});

/**
 * GET /api/session/resolve/:name
 * Resolve a friendly name to sessionId
 */
router.get('/resolve/:name', (req, res) => {
  try {
    const { name } = req.params;
    const sessionId = sessionManager.getSessionIdByName(name);
    if (!sessionId) {
      return res.status(404).json({ success: false, error: 'Name not found' });
    }
    res.json({ success: true, sessionId });
  } catch (error) {
    logger.error('Failed to resolve session name', { error: error.message, requestId: req.requestId });
    res.status(500).json({ success: false, error: 'Failed to resolve name' });
  }
});

/**
 * DELETE /api/session/name/:name
 * Clear a name->session mapping
 */
router.delete('/name/:name', (req, res) => {
  try {
    const { name } = req.params;
    const ok = sessionManager.clearSessionName(name);
    if (!ok) {
      return res.status(404).json({ success: false, error: 'Name not found' });
    }
    res.json({ success: true, message: `Cleared mapping for '${name}'` });
  } catch (error) {
    logger.error('Failed to clear session name', { error: error.message, requestId: req.requestId });
    res.status(500).json({ success: false, error: 'Failed to clear name' });
  }
});

/**
 * GET /api/session/:sessionId/stats
 * Získá statistiky session
 */
router.get('/:sessionId/stats', (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = sessionManager.getSession(sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'Session not found or expired'
      });
    }
    
    const stats = sessionManager.getStats();
    
    res.json({
      success: true,
      stats: stats,
      session: {
        id: session.id,
        timeRemaining: Math.max(0, session.expiresAt - Date.now()),
        status: session.data.status
      }
    });
    
  } catch (error) {
    logger.error('Failed to get session stats', {
      error: error.message,
      sessionId: req.params.sessionId,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get session stats'
    });
  }
});

/**
 * GET /api/session/user/sessions
 * Získá všechny sessions přihlášeného uživatele
 */
router.get('/user/sessions', requireAuth(), (req, res) => {
  try {
    const userSessions = sessionManager.getUserSessions(req.user.id);
    
    logger.debug('User sessions requested', {
      userId: req.user.id,
      sessionCount: userSessions.length,
      requestId: req.requestId
    });
    
    res.json({
      success: true,
      sessions: userSessions
    });
    
  } catch (error) {
    logger.error('Failed to get user sessions', {
      error: error.message,
      userId: req.user.id,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get user sessions'
    });
  }
});

/**
 * DELETE /api/session/user/sessions
 * Smaže všechny sessions přihlášeného uživatele
 */
router.delete('/user/sessions', requireAuth(), (req, res) => {
  try {
    const deletedCount = sessionManager.deleteUserSessions(req.user.id);
    
    logger.info('User sessions deleted', {
      userId: req.user.id,
      deletedCount: deletedCount,
      requestId: req.requestId
    });
    
    res.json({
      success: true,
      message: `Smazáno ${deletedCount} sessions`,
      deletedCount: deletedCount
    });
    
  } catch (error) {
    logger.error('Failed to delete user sessions', {
      error: error.message,
      userId: req.user.id,
      requestId: req.requestId
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to delete user sessions'
    });
  }
});

module.exports = router;