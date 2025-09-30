const express = require('express');
const instagramProxy = require('../services/instagramProxy');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * GET /api/data-url-image
 * Convert single Instagram image to data URL
 */
const singleImageRoute = asyncHandler(async (req, res) => {
  logger.requestStart(req.requestId, req);

  const { url } = req.query;
  const result = await instagramProxy.convertImageToDataUrl(url);

  logger.requestSuccess(req.requestId, {
    dataUrlLength: result.dataUrl ? result.dataUrl.length : 0,
    contentType: result.contentType,
    fallback: result.fallback || false
  });

  res.json(result);
});

/**
 * POST /api/batch-data-url
 * Convert multiple Instagram images to data URLs
 */
const batchImageRoute = asyncHandler(async (req, res) => {
  logger.requestStart(req.requestId, req);

  const { urls } = req.body;
  const result = await instagramProxy.batchConvertImages(urls);

  res.json(result);
});

// Export individual route handlers
module.exports = {
  single: singleImageRoute,
  batch: batchImageRoute,
  router: router
};