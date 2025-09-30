const express = require('express');
const instagramProxy = require('../services/instagramProxy');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * GET /api/proxy-instagram
 * Proxy Instagram content with streaming
 */
router.get('/', asyncHandler(async (req, res) => {
  const { url } = req.query;
  await instagramProxy.proxyContent(url, res);
}));

module.exports = router;
