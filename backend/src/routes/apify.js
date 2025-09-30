const express = require('express');
const apifyService = require('../services/apifyService');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/apify-scrape
 * Scrape Instagram post using Apify service
 */
router.post('/', asyncHandler(async (req, res) => {
  logger.requestStart(req.requestId, req);

  // Přijímáme kompletní Apify input místo pouze URL
  const apifyInput = req.body;

  // Extrahujeme URL z directUrls nebo použijeme výchozí formát
  const url = apifyInput.directUrls && apifyInput.directUrls.length > 0
    ? apifyInput.directUrls[0]
    : (apifyInput.url || (apifyInput.startUrls && apifyInput.startUrls[0] && apifyInput.startUrls[0].url));

  if (!url) {
    return res.status(400).json({
      success: false,
      error: 'URL is required in directUrls, url, or startUrls field'
    });
  }

  // Preferujeme přihlášeného uživatele z req.user, poté userId z body, jinak fallback
  const userId = (req.user && (req.user.id || req.user.userId)) || apifyInput.userId || 'default';

  logger.debug('Apify scrape request', {
    requestId: req.requestId,
    url: url,
    userId: userId,
    inputFormat: apifyInput.directUrls ? 'directUrls' : 'legacy'
  });

  try {
    // Determine processing mode based on input or use default (process mode)
    const processingMode = apifyInput.processingMode || 'process'; // 'direct', 'base64', 'download', 'process'

    let result;
    switch (processingMode) {
      case 'direct':
        result = await apifyService.scrapeWithDirectUrls(url, req.requestId);
        break;
      case 'base64':
        result = await apifyService.scrapeAndConvertToBase64(url, req.requestId);
        break;
      case 'download':
        result = await apifyService.scrapeAndDownloadImages(url, userId, req.requestId);
        break;
      case 'process':
      default:
        result = await apifyService.scrapeAndProcessImages(url, userId, req.requestId);
        break;
    }

    logger.info('Apify scrape completed successfully', { requestId: req.requestId, mode: processingMode });
    res.json(result);
  } catch (error) {
    logger.error('Apify scrape failed', {
      requestId: req.requestId,
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}));

/**
 * GET /api/apify-scrape/status
 * Get Apify service status
 */
router.get('/status', asyncHandler(async (req, res) => {
  const status = apifyService.getStatus();
  
  res.json({
    success: true,
    status: status
  });
}));

/**
 * GET /api/apify-scrape/active-runs
 * Check if there are any active Apify runs
 */
/* router.get('/active-runs', asyncHandler(async (req, res) => {
  const hasActiveRuns = await apifyService.hasActiveRuns();
  
  // NOTE: Only show when CONSOLE_LOG_LEVEL=debug
  logger.debug('Active runs check requested', { hasActiveRuns });
  
  res.json({
    success: true,
    hasActiveRuns: hasActiveRuns
  });
})); */

/**
 * GET /api/apify-scrape/run-status/:runId
 * Get status of specific Apify run
 */
router.get('/run-status/:runId', asyncHandler(async (req, res) => {
  const { runId } = req.params;
  
  if (!runId) {
    return res.status(400).json({
      success: false,
      error: 'Run ID is required'
    });
  }
  
  try {
    const status = await apifyService.getRunStatus(runId);
    
    res.json({
      success: true,
      status: status,
      runId: runId
    });
  } catch (error) {
    logger.error('Failed to get run status', {
      runId: runId,
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get run status'
    });
  }
}));



/**
 * POST /api/apify-scrape/reinitialize
 * Reinitialize Apify service (useful for token updates)
 */
router.post('/reinitialize', asyncHandler(async (req, res) => {
  const status = apifyService.reinitialize();

  logger.info('Apify service reinitialized', {
    requestId: req.requestId,
    status: status
  });

  res.json({
    success: true,
    message: 'Apify service reinitialized',
    status: status,
    timestamp: new Date().toISOString()
  });
}));

module.exports = router;
