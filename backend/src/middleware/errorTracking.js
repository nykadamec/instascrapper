// Error tracking middleware for centralized error handling and reporting

const logger = require('../utils/logger');

class ErrorTracker {
  constructor() {
    this.errors = [];
    this.maxErrors = 1000; // Keep last 1000 errors
  }

  trackError(error, context = {}) {
    const errorEntry = {
      timestamp: new Date().toISOString(),
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code,
      context: context
    };

    // Add to errors array
    this.errors.unshift(errorEntry);

    // Keep only last N errors
    if (this.errors.length > this.maxErrors) {
      this.errors = this.errors.slice(0, this.maxErrors);
    }

    // Log the error
    logger.error('Error tracked', errorEntry);

    return errorEntry;
  }

  getRecentErrors(limit = 50) {
    return this.errors.slice(0, limit);
  }

  getErrorStats() {
    const stats = {
      total: this.errors.length,
      byType: {},
      byCode: {},
      recent: this.getRecentErrors(10)
    };

    this.errors.forEach(error => {
      // Count by error name/type
      stats.byType[error.name] = (stats.byType[error.name] || 0) + 1;

      // Count by error code
      if (error.code) {
        stats.byCode[error.code] = (stats.byCode[error.code] || 0) + 1;
      }
    });

    return stats;
  }

  clearErrors() {
    this.errors = [];
    logger.info('Error tracking cleared');
  }
}

// Create singleton instance
const errorTracker = new ErrorTracker();

// Middleware for tracking async errors
const asyncErrorHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch((error) => {
    errorTracker.trackError(error, {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId
    });

    next(error);
  });
};

// Middleware for tracking 4xx/5xx responses as errors
const responseErrorTracker = (req, res, next) => {
  const originalSend = res.send;
  const originalJson = res.json;

  // Override send method
  res.send = function(data) {
    if (res.statusCode >= 500) { // Only track 5xx errors, skip 4xx like 404
      errorTracker.trackError(new Error(`HTTP ${res.statusCode} response`), {
        url: req.url,
        method: req.method,
        statusCode: res.statusCode,
        responseData: typeof data === 'string' ? data.substring(0, 500) : JSON.stringify(data).substring(0, 500)
      });
    }
    return originalSend.call(this, data);
  };

  // Override json method
  res.json = function(data) {
    if (res.statusCode >= 500) { // Only track 5xx errors, skip 4xx like 404
      errorTracker.trackError(new Error(`HTTP ${res.statusCode} response`), {
        url: req.url,
        method: req.method,
        statusCode: res.statusCode,
        responseData: JSON.stringify(data).substring(0, 500)
      });
    }
    return originalJson.call(this, data);
  };

  next();
};

// Global error handlers for uncaught exceptions and unhandled rejections
const setupGlobalErrorHandlers = () => {
  process.on('uncaughtException', (error) => {
    errorTracker.trackError(error, { type: 'uncaughtException' });
    // Don't exit process in production, just log
    if (process.env.NODE_ENV === 'production') {
      logger.error('Uncaught exception in production - continuing...');
    } else {
      process.exit(1);
    }
  });

  process.on('unhandledRejection', (reason, promise) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    errorTracker.trackError(error, {
      type: 'unhandledRejection',
      promise: promise.toString()
    });
  });

  logger.info('Global error handlers set up');
};

module.exports = {
  errorTracker,
  asyncErrorHandler,
  responseErrorTracker,
  setupGlobalErrorHandlers,
  getErrorStats: () => errorTracker.getErrorStats(),
  getRecentErrors: (limit) => errorTracker.getRecentErrors(limit),
  clearErrors: () => errorTracker.clearErrors()
};