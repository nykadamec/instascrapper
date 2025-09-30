const express = require('express');
const path = require('path');
const fs = require('fs');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * GET /api/downloads/:userId/:filename
 * Serve downloaded images from user's download folder
 * Filename format: [igpostcode_imageindex].jpg
 */
router.get('/:userId/:filename', asyncHandler(async (req, res) => {
  const { userId, filename } = req.params;
  
  // Validate filename format (security check)
  const filenameRegex = /^[a-zA-Z0-9_-]+_\d+\.(jpg|jpeg|png|gif|webp)$/i;
  if (!filenameRegex.test(filename)) {
    logger.warn('Invalid filename format requested', { userId, filename, ip: req.ip });
    return res.status(400).json({
      success: false,
      error: 'Invalid filename format'
    });
  }
  
  // Extract postCode and imageIndex from filename
  const filenameMatch = filename.match(/^([a-zA-Z0-9_-]+)_(\d+)\.(jpg|jpeg|png|gif|webp)$/i);
  if (!filenameMatch) {
    logger.warn('Could not parse filename', { userId, filename, ip: req.ip });
    return res.status(400).json({
      success: false,
      error: 'Invalid filename format'
    });
  }
  
  const postCode = filenameMatch[1];
  const imageIndex = filenameMatch[2];
  const extension = filenameMatch[3];
  
  // Validate userId format (security check)
  const userIdRegex = /^[a-zA-Z0-9_-]+$/;
  if (!userIdRegex.test(userId)) {
    logger.warn('Invalid userId format requested', { userId, filename, ip: req.ip });
    return res.status(400).json({
      success: false,
      error: 'Invalid userId format'
    });
  }
  
  try {
    // Construct file path with correct structure: src/data/{userId}/download/{postCode}/{imageIndex}.{extension}
    const filePath = path.join(__dirname, '..', 'data', userId, 'download', postCode, `${imageIndex}.${extension}`);
    
    // Security check: ensure the resolved path is within the expected directory
    const expectedDir = path.join(__dirname, '..', 'data', userId, 'download');
    const resolvedPath = path.resolve(filePath);
    const resolvedExpectedDir = path.resolve(expectedDir);
    
    if (!resolvedPath.startsWith(resolvedExpectedDir)) {
      logger.warn('Path traversal attempt detected', { userId, filename, ip: req.ip });
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }
    
    // Check if file exists
    if (!fs.existsSync(filePath)) {
      logger.debug('Requested image file not found', { userId, filename, filePath });
      return res.status(404).json({
        success: false,
        error: 'Image not found'
      });
    }
    
    // Get file stats
    const stats = fs.statSync(filePath);
    
    // Set appropriate headers
    let contentType = 'image/jpeg';
    
    switch (extension.toLowerCase()) {
      case 'png':
        contentType = 'image/png';
        break;
      case 'gif':
        contentType = 'image/gif';
        break;
      case 'webp':
        contentType = 'image/webp';
        break;
      default:
        contentType = 'image/jpeg';
    }
    
    // Set cache headers for better performance
    res.set({
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
      'ETag': `"${stats.mtime.getTime()}-${stats.size}"`,
      'Last-Modified': stats.mtime.toUTCString()
    });
    
    // Check if client has cached version
    const ifNoneMatch = req.headers['if-none-match'];
    const etag = `"${stats.mtime.getTime()}-${stats.size}"`;
    
    if (ifNoneMatch === etag) {
      return res.status(304).end();
    }
    
    // Stream the file
    const stream = fs.createReadStream(filePath);
    
    stream.on('error', (error) => {
      logger.error('Error streaming image file', { 
        userId, 
        filename, 
        error: error.message,
        filePath 
      });
      
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: 'Error serving image'
        });
      }
    });
    
    // Log successful image serve
    logger.debug('Serving downloaded image', { 
      userId, 
      filename, 
      contentType,
      size: stats.size,
      ip: req.ip
    });
    
    stream.pipe(res);
    
  } catch (error) {
    logger.error('Error serving downloaded image', {
      userId,
      filename,
      error: error.message,
      stack: error.stack
    });
    
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}));

/**
 * GET /api/downloads/:userId
 * List available downloaded images for a user
 */
router.get('/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;
  
  // Validate userId format
  const userIdRegex = /^[a-zA-Z0-9_-]+$/;
  if (!userIdRegex.test(userId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid userId format'
    });
  }
  
  try {
    const downloadDir = path.join(__dirname, '..', 'data', userId, 'download');
    
    // Check if directory exists
    if (!fs.existsSync(downloadDir)) {
      return res.json({
        success: true,
        images: [],
        count: 0
      });
    }
    
    // Read directory contents and include subdirectories
    const items = fs.readdirSync(downloadDir);
    const images = [];
    
    // Process each item in the download directory
    for (const item of items) {
      const itemPath = path.join(downloadDir, item);
      const stats = fs.statSync(itemPath);
      
      // If it's a directory (postCode), read its contents
      if (stats.isDirectory()) {
        const postCode = item;
        const postDirFiles = fs.readdirSync(itemPath);
        
        // Process each file in the post directory
        for (const file of postDirFiles) {
          if (/\.(jpg|jpeg|png|gif|webp)$/i.test(file)) {
            const filePath = path.join(itemPath, file);
            const fileStats = fs.statSync(filePath);
            
            // Extract image index from filename
            const match = file.match(/^(\d+)\.(jpg|jpeg|png|gif|webp)$/i);
            const imageIndex = match ? parseInt(match[1]) : null;
            
            images.push({
              filename: `${postCode}_${imageIndex}.${match ? match[2] : 'jpg'}`,
              postCode,
              imageIndex,
              size: fileStats.size,
              createdAt: fileStats.birthtime,
              modifiedAt: fileStats.mtime,
              url: `/api/downloads/${userId}/${postCode}_${imageIndex}.${match ? match[2] : 'jpg'}`
            });
          }
        }
      }
      // If it's a file (legacy format), process it directly
      else if (/\.(jpg|jpeg|png|gif|webp)$/i.test(item)) {
        // Extract post code and image index from filename
        const match = item.match(/^([a-zA-Z0-9_-]+)_(\d+)\.(jpg|jpeg|png|gif|webp)$/i);
        const postCode = match ? match[1] : null;
        const imageIndex = match ? parseInt(match[2]) : null;
        
        images.push({
          filename: item,
          postCode,
          imageIndex,
          size: stats.size,
          createdAt: stats.birthtime,
          modifiedAt: stats.mtime,
          url: `/api/downloads/${userId}/${item}`
        });
      }
    }
    
    // Sort by creation date, newest first
    images.sort((a, b) => b.createdAt - a.createdAt);
    
    res.json({
      success: true,
      images,
      count: images.length
    });
    
  } catch (error) {
    logger.error('Error listing downloaded images', {
      userId,
      error: error.message,
      stack: error.stack
    });
    
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
}));

module.exports = router;