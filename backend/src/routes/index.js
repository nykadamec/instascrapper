const express = require('express');
const path = require('path');
const proxyRoutes = require('./proxy');
const apifyRoutes = require('./apify');
const sessionRoutes = require('./session');
const authRoutes = require('./auth');
const historyRoutes = require('./history');
const savedRoutes = require('./saved');
const userRoutes = require('./user');
const userSettingsRoutes = require('./userSettings');
const downloadsRoutes = require('./downloads');

const router = express.Router();

// Mount API routes
router.use('/proxy-instagram', proxyRoutes);
// Data URL conversion routes (moved from images.js)
const imageProcessingRoutes = require('./imageProcessing');
router.use('/data-url-image', imageProcessingRoutes.single);
router.use('/batch-data-url', imageProcessingRoutes.batch);
router.use('/apify-scrape', apifyRoutes);
router.use('/apify', apifyRoutes); // Přidávám endpoint pro konsolidovanou Apify službu
router.use('/session', sessionRoutes);
router.use('/auth', authRoutes);
router.use('/history', historyRoutes);
router.use('/saved', savedRoutes);
router.use('/user', userRoutes);
router.use('/user-settings', userSettingsRoutes);
router.use('/downloads', downloadsRoutes);

// Health check endpoint
router.get('/health', (req, res) => {
  const { getMetricsSummary } = require('../middleware/metrics');
  const { getErrorStats } = require('../middleware/errorTracking');

  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version,
    metrics: getMetricsSummary(),
    errors: getErrorStats()
  });
});

// Detailed metrics endpoint (for monitoring)
router.get('/metrics', (req, res) => {
  const { getDetailedMetrics } = require('../middleware/metrics');
  const { getErrorStats } = require('../middleware/errorTracking');

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    metrics: getDetailedMetrics(),
    errors: getErrorStats()
  });
});

// Error tracking endpoint
router.get('/errors', (req, res) => {
  const { getRecentErrors, getErrorStats } = require('../middleware/errorTracking');
  const limit = parseInt(req.query.limit) || 50;

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    stats: getErrorStats(),
    recent: getRecentErrors(limit)
  });
});

// Clear errors endpoint (for admin)
router.delete('/errors', (req, res) => {
  const { clearErrors } = require('../middleware/errorTracking');
  clearErrors();

  res.json({
    success: true,
    message: 'Error tracking cleared'
  });
});

// API info endpoint
router.get('/info', (req, res) => {
  res.json({
    success: true,
    name: 'Instagram Downloader API',
    version: '1.0.0',
    endpoints: {
      'GET /api/health': 'Health check with metrics',
      'GET /api/metrics': 'Detailed metrics and monitoring',
      'GET /api/errors': 'Error tracking and statistics',
      'DELETE /api/errors': 'Clear error tracking (admin)',
      'GET /api/info': 'API information',
      'GET /api/proxy-instagram': 'Proxy Instagram content',
      'GET /api/data-url-image': 'Convert single image to data URL',
      'POST /api/batch-data-url': 'Convert multiple images to data URLs',
      'POST /api/apify-scrape': 'Scrape Instagram post with Apify',
      'POST /api/session/create': 'Create new session',
      'GET /api/session/:id': 'Get session data',
      'PUT /api/session/:id': 'Update session data',
      'DELETE /api/session/:id': 'Close session',
      'GET /api/session/:id/stats': 'Get session statistics',
      'GET /api/session/user/sessions': 'Get user sessions',
      'DELETE /api/session/user/sessions': 'Delete user sessions',
      'POST /api/auth/register': 'Register new user',
      'POST /api/auth/login': 'Login user',
      'POST /api/auth/logout': 'Logout user',
      'GET /api/auth/verify': 'Verify JWT token',
      'POST /api/auth/refresh': 'Refresh JWT token',
      'GET /api/auth/profile': 'Get user profile',
      'PUT /api/auth/profile': 'Update user profile',
      'DELETE /api/auth/profile': 'Delete user account',
      'GET /api/history': 'Get user search history',
      'POST /api/history': 'Add item to search history',
      'DELETE /api/history/:id': 'Remove item from search history',
      'DELETE /api/history': 'Clear all search history',
      'GET /api/saved': 'Get user saved posts',
      'POST /api/saved': 'Add post to saved posts',
      'DELETE /api/saved/:id': 'Remove post from saved posts',
      'DELETE /api/saved': 'Clear all saved posts',
      'GET /api/user-settings': 'Get user settings',
      'PUT /api/user-settings': 'Update user settings',
      'DELETE /api/user-settings': 'Reset user settings to default',
      'GET /api/user/preferences': 'Get user preferences',
      'PUT /api/user/preferences': 'Update user preferences',
      'POST /api/user/preferences/reset': 'Reset user preferences to default'
    },
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
