/**
 * Routes that receive webhook POST calls FROM Apache Fineract.
 *
 * Register the URL in Fineract:
 *   POST /hooks  { payloadUrl: "http://your-host:3100/webhooks/fineract", events: [...] }
 *
 * Fineract sends events like:
 *   { "action": "CREATE", "entity": "CLIENT", "clientId": 42, ... }
 */
const router = require('express').Router();
const verifySecret = require('../middleware/verifySecret');
const { runFullKYC, runAMLCheck } = require('../services/kycOrchestrator');
const logger = require('../utils/logger');

// All Fineract webhook routes are protected by shared secret
router.use(verifySecret);

/**
 * POST /webhooks/fineract
 * Fineract fires this on CLIENT CREATE, ACTIVATE, etc.
 */
router.post('/', async (req, res) => {
  const event = req.body;
  logger.info('Fineract webhook received', { action: event.action, entity: event.entity });

  // Acknowledge immediately — Fineract does not wait for processing
  res.status(200).json({ received: true });

  // Process asynchronously
  setImmediate(async () => {
    try {
      if (event.action === 'CREATE' && event.entity === 'CLIENT') {
        const clientId = event.clientId;
        const externalId = event.externalId;

        if (!externalId) {
          logger.debug('Client has no externalId — skipping KYC trigger', { clientId });
          return;
        }

        // NOTE: You need the KYC payload (PAN, name, dob) from your onboarding service.
        // In a real flow, look up a pending KYC request by externalId from your own store.
        // Here we log a reminder — wire your onboarding data store here.
        logger.info('CLIENT CREATE event — trigger KYC for', { clientId, externalId });
        logger.warn('Wire KYC payload lookup here (pan, name, dob) from your onboarding store');

        // Example call once you have the payload:
        // await runFullKYC({ clientId, externalId, panNumber, fullName, dob });
      }
    } catch (err) {
      logger.error('Error processing Fineract webhook', { error: err.message });
    }
  });
});

module.exports = router;
