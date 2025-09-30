// Metrics middleware for monitoring API usage, response times, and error rates

const logger = require('../utils/logger');

class MetricsCollector {
  constructor() {
    this.metrics = {
      requests: {
        total: 0,
        byMethod: {},
        byEndpoint: {},
        byStatus: {}
      },
      responseTimes: {
        total: 0,
        count: 0,
        average: 0,
        byEndpoint: {}
      },
      errors: {
        total: 0,
        byEndpoint: {},
        byStatus: {}
      },
      apifyUsage: {
        requests: 0,
        successful: 0,
        failed: 0
      }
    };

    // Reset metrics every hour
    setInterval(() => {
      this.resetMetrics();
    }, 60 * 60 * 1000);
  }

  resetMetrics() {
    logger.info('Resetting metrics', this.getSummary());
    this.metrics = {
      requests: {
        total: 0,
        byMethod: {},
        byEndpoint: {},
        byStatus: {}
      },
      responseTimes: {
        total: 0,
        count: 0,
        average: 0,
        byEndpoint: {}
      },
      errors: {
        total: 0,
        byEndpoint: {},
        byStatus: {}
      },
      apifyUsage: {
        requests: 0,
        successful: 0,
        failed: 0
      }
    };
  }

  recordRequest(req) {
    this.metrics.requests.total++;
    this.metrics.requests.byMethod[req.method] = (this.metrics.requests.byMethod[req.method] || 0) + 1;
  }

  recordResponse(req, res, responseTime) {
    const endpoint = this.getEndpoint(req);
    const status = res.statusCode;

    // Record by endpoint
    this.metrics.requests.byEndpoint[endpoint] = (this.metrics.requests.byEndpoint[endpoint] || 0) + 1;

    // Record by status
    this.metrics.requests.byStatus[status] = (this.metrics.requests.byStatus[status] || 0) + 1;

    // Record response time
    this.metrics.responseTimes.total += responseTime;
    this.metrics.responseTimes.count++;
    this.metrics.responseTimes.average = this.metrics.responseTimes.total / this.metrics.responseTimes.count;

    // Record by endpoint
    if (!this.metrics.responseTimes.byEndpoint[endpoint]) {
      this.metrics.responseTimes.byEndpoint[endpoint] = { total: 0, count: 0, average: 0 };
    }
    this.metrics.responseTimes.byEndpoint[endpoint].total += responseTime;
    this.metrics.responseTimes.byEndpoint[endpoint].count++;
    this.metrics.responseTimes.byEndpoint[endpoint].average =
      this.metrics.responseTimes.byEndpoint[endpoint].total / this.metrics.responseTimes.byEndpoint[endpoint].count;

    // Record errors
    if (status >= 400) {
      this.metrics.errors.total++;
      this.metrics.errors.byEndpoint[endpoint] = (this.metrics.errors.byEndpoint[endpoint] || 0) + 1;
      this.metrics.errors.byStatus[status] = (this.metrics.errors.byStatus[status] || 0) + 1;
    }

    // Log slow requests
    if (responseTime > 5000) {
      logger.warn('Slow request detected', {
        endpoint,
        method: req.method,
        responseTime,
        status
      });
    }
  }

  recordApifyUsage(success = true) {
    this.metrics.apifyUsage.requests++;
    if (success) {
      this.metrics.apifyUsage.successful++;
    } else {
      this.metrics.apifyUsage.failed++;
    }
  }

  getEndpoint(req) {
    return req.route ? req.route.path : req.path || req.url;
  }

  getSummary() {
    return {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      requests: {
        total: this.metrics.requests.total,
        averageResponseTime: Math.round(this.metrics.responseTimes.average),
        errorRate: this.metrics.requests.total > 0 ?
          Math.round((this.metrics.errors.total / this.metrics.requests.total) * 100) : 0
      },
      apifyUsage: this.metrics.apifyUsage
    };
  }

  getDetailedMetrics() {
    return {
      ...this.getSummary(),
      requests: this.metrics.requests,
      responseTimes: this.metrics.responseTimes,
      errors: this.metrics.errors
    };
  }
}

// Create singleton instance
const metricsCollector = new MetricsCollector();

// Middleware function
const metricsMiddleware = (req, res, next) => {
  const startTime = Date.now();

  // Record request
  metricsCollector.recordRequest(req);

  // Override res.end to capture response time
  const originalEnd = res.end;
  res.end = function(...args) {
    const responseTime = Date.now() - startTime;
    metricsCollector.recordResponse(req, res, responseTime);
    originalEnd.apply(this, args);
  };

  next();
};

module.exports = {
  metricsMiddleware,
  metricsCollector,
  getMetricsSummary: () => metricsCollector.getSummary(),
  getDetailedMetrics: () => metricsCollector.getDetailedMetrics(),
  recordApifyUsage: (success) => metricsCollector.recordApifyUsage(success)
};