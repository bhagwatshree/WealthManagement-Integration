/**
 * Routes that receive webhook POST calls FROM the KYC provider.
 *
 * IDfy  → POST /webhooks/kyc/idfy
 * Onfido → POST /webhooks/kyc/onfido
 *
 * The KYC provider calls these when an async check completes.
 */
const router = require('express').Router();
const { runAMLCheck, runFullKYC } = require('../services/kycOrchestrator');
const fineractService = require('../services/fineractService');
const logger = require('../utils/logger');

/**
 * POST /webhooks/kyc/onfido
 * Onfido sends a check result when async verification completes.
 *
 * Payload: { payload: { resource_type: "check", action: "check.completed", object: { id, href, status, result } } }
 */
router.post('/onfido', async (req, res) => {
  res.status(200).json({ received: true });

  setImmediate(async () => {
    try {
      const { payload } = req.body;
      if (payload?.resource_type !== 'check') return;

      const check = payload.object;
      logger.info('Onfido webhook received', { checkId: check.id, result: check.result });

      // The applicant_id in Onfido maps to the Fineract client externalId
      // You need a mapping store: onfido_applicant_id → fineract_client_id
      // Wire your mapping store here:
      // const clientId = await yourStore.getClientIdByApplicantId(check.applicant_id);

      const passed = check.status === 'complete' && check.result === 'clear';
      logger.info('Onfido KYC result', { passed, checkId: check.id });

      // Example — once you have clientId:
      // await fineractService.storeKycResult(clientId, { provider: 'Onfido', reference: check.id, status: passed ? 'VERIFIED' : 'FAILED' });
      // if (passed) await fineractService.activateClientAfterKYC(clientId);
      // else await fineractService.rejectClientAfterKYC(clientId);

      logger.warn('Wire applicant_id → clientId mapping to complete Onfido webhook handling');
    } catch (err) {
      logger.error('Onfido webhook processing error', { error: err.message });
    }
  });
});

/**
 * POST /webhooks/kyc/idfy
 * IDfy sends task results.
 */
router.post('/idfy', async (req, res) => {
  res.status(200).json({ received: true });

  setImmediate(async () => {
    try {
      const result = req.body;
      logger.info('IDfy webhook received', { taskId: result.task_id, status: result.status });

      const passed = result.status === 'completed' && result.result === 'clear';

      // Wire group_id → fineract_client_id mapping here
      logger.warn('Wire IDfy group_id → fineract clientId mapping to complete handler');

      // Example:
      // const clientId = await yourStore.getClientIdByGroupId(result.group_id);
      // await fineractService.storeKycResult(clientId, { provider: 'IDfy', reference: result.task_id, status: passed ? 'VERIFIED' : 'FAILED' });
      // if (passed) await fineractService.activateClientAfterKYC(clientId);
    } catch (err) {
      logger.error('IDfy webhook processing error', { error: err.message });
    }
  });
});

module.exports = router;
