const logger = require('../utils/logger');

/**
 * Custom error classes
 */
class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, field = null) {
    super(message, 400, 'VALIDATION_ERROR');
    this.field = field;
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

class ConfigurationError extends AppError {
  constructor(message, envVar = null) {
    super(message, 500, 'CONFIG_ERROR');
    this.envVar = envVar;
  }
}

class ExternalServiceError extends AppError {
  constructor(message, service = null) {
    super(message, 502, 'EXTERNAL_SERVICE_ERROR');
    this.service = service;
  }
}

/**
 * Error handling middleware
 */
const errorHandler = (err, req, res, next) => {
  // Get request ID if available
  const requestId = req.requestId || 'unknown';

  // Default error response
  let error = {
    success: false,
    error: 'Internal server error',
    logId: requestId
  };

  let statusCode = 500;

  if (err.isOperational) {
    // Operational errors - safe to send to client
    statusCode = err.statusCode || 500;
    error.error = err.message;
    if (err.code) {
      error.code = err.code;
    }

    // Add specific error details
    if (err instanceof ValidationError && err.field) {
      error.field = err.field;
    }

    if (err instanceof ConfigurationError && err.envVar) {
      error.envVar = err.envVar;
    }

    if (err instanceof ExternalServiceError && err.service) {
      error.service = err.service;
    }

    // Log operational errors
    logger.requestError(requestId, err, {
      statusCode: statusCode,
      url: req.url,
      method: req.method,
      userAgent: req.headers['user-agent']
    });
  } else {
    // Programming errors - don't leak details
    statusCode = 500;

    // Log full error details for debugging
    logger.requestError(requestId, err, {
      statusCode: statusCode,
      url: req.url,
      method: req.method,
      userAgent: req.headers['user-agent'],
      body: req.body,
      query: req.query,
      params: req.params
    });
  }

  // Handle specific error types
  if (err.name === 'ValidationError') {
    statusCode = 400;
    error.error = 'Validation failed';
    error.details = err.message;
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    error.error = 'Invalid JSON';
  } else if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
    statusCode = 502;
    error.error = 'Failed to connect to external service';
  } else if (err.code === 'ETIMEDOUT') {
    statusCode = 504;
    error.error = 'Request timeout';
  }

  // Send error response
  res.status(statusCode).json(error);
};

/**
 * 404 handler middleware
 */
const notFoundHandler = (req, res) => {
  const requestId = req.requestId || logger.generateRequestId();

  // Skip logging for well-known URIs (Chrome devtools, Apple, etc.)
  if (!req.url.startsWith('/.well-known/')) {
    logger.requestError(requestId, new NotFoundError(), {
      url: req.url,
      method: req.method,
      statusCode: 404,
      userAgent: req.get('User-Agent'),
      referer: req.get('Referer')
    });
  }

  res.status(404).json({
    success: false,
    error: 'Not found',
    logId: requestId
  });
};

/**
 * Async error wrapper
 * Catches async errors and passes them to error handler
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Request ID middleware
 * Adds a unique request ID to each request
 */
const requestIdMiddleware = (req, res, next) => {
  req.requestId = logger.generateRequestId();
  res.set('X-Request-ID', req.requestId);
  next();
};

module.exports = {
  // Error classes
  AppError,
  ValidationError,
  NotFoundError,
  ConfigurationError,
  ExternalServiceError,

  // Middleware
  errorHandler,
  notFoundHandler,
  asyncHandler,
  requestIdMiddleware
};
