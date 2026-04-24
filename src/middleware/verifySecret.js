/**
 * Simple shared-secret middleware for webhook endpoints.
 * Callers must send:   X-Webhook-Secret: <value of WEBHOOK_SECRET>
 */
const config = require('../config');
const logger = require('../utils/logger');

module.exports = (req, res, next) => {
  const incoming = req.headers['x-webhook-secret'];
  if (!incoming || incoming !== config.webhook.secret) {
    logger.warn('Webhook secret mismatch', { ip: req.ip, path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};
