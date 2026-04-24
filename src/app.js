/**
 * Fineract Integration Layer — Express App
 *
 * Endpoints:
 *   POST /onboarding/client              create client + trigger KYC
 *   POST /onboarding/client/:id/tax      store tax profile
 *   POST /onboarding/client/:id/document upload a document
 *   GET  /onboarding/client/:id/status   KYC status
 *
 *   POST /webhooks/fineract              receive Fineract hook events
 *   POST /webhooks/kyc/onfido            receive Onfido async results
 *   POST /webhooks/kyc/idfy              receive IDfy async results
 *
 *   POST /setup/datatables               one-time: create Fineract datatables
 *   POST /setup/hook                     one-time: register Fineract webhook
 *
 *   GET  /health                         liveness check
 */
require('dotenv').config();
const express = require('express');
const logger = require('./utils/logger');

const onboardingRoutes    = require('./routes/onboarding');
const fineractWebhooks    = require('./routes/fineractWebhooks');
const kycWebhooks         = require('./routes/kycWebhooks');
const setupRoutes         = require('./routes/setup');
const config              = require('./config');

const app = express();

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────
app.use('/onboarding',       onboardingRoutes);
app.use('/webhooks/fineract', fineractWebhooks);
app.use('/webhooks/kyc',     kycWebhooks);
app.use('/setup',            setupRoutes);

app.get('/health', (_, res) => res.json({
  status: 'ok',
  fineract: config.fineract.baseUrl,
  kycProvider: config.kyc.provider,
  ts: new Date().toISOString(),
}));

// ── Global error handler ──────────────────────
app.use((err, req, res, _next) => {
  logger.error('Unhandled error', { message: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ─────────────────────────────────────
const port = config.port;
app.listen(port, () => {
  logger.info(`Integration Layer running on http://localhost:${port}`);
  logger.info(`Fineract target: ${config.fineract.baseUrl}`);
  logger.info(`KYC provider:   ${config.kyc.provider}`);
});

module.exports = app;
