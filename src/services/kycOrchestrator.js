/**
 * KYC Orchestrator
 *
 * Core business logic — coordinates KYC provider calls
 * and Fineract state transitions.
 *
 * Flow:
 *   1. Client created in Fineract (PENDING)
 *   2. runFullKYC() called
 *   3. Calls KYC provider
 *   4. On PASS → activate client, store result, upload docs
 *   5. On FAIL → reject client, store result
 */
const kyc = require('../clients/kycClient');
const fineractService = require('./fineractService');
const logger = require('../utils/logger');
const config = require('../config');

/**
 * Run a full KYC check for a client.
 *
 * @param {object} params
 * @param {number} params.clientId        Fineract client ID
 * @param {string} params.externalId      KYC provider applicant reference
 * @param {string} params.panNumber       PAN card number (for IDfy)
 * @param {string} params.fullName        Client full name
 * @param {string} params.dob             Date of birth DD-MM-YYYY
 * @param {Buffer} [params.idDocBuffer]   ID document image buffer (optional upload)
 * @param {string} [params.idDocName]     File name e.g. pan_scan.pdf
 */
const runFullKYC = async ({
  clientId,
  externalId,
  panNumber,
  fullName,
  dob,
  idDocBuffer,
  idDocName,
}) => {
  logger.info('KYC started', { clientId, externalId });

  let kycResult;
  let passed = false;

  try {
    if (config.kyc.provider === 'idfy') {
      // IDfy: verify PAN + name match
      const panResult = await kyc.verifyPAN(panNumber, fullName, dob);
      passed = panResult.status === 'completed' && panResult.result === 'clear';
      kycResult = {
        provider: 'IDfy',
        reference: panResult.reference || externalId,
        status: passed ? 'VERIFIED' : 'FAILED',
        idTypeVerified: 'PAN',
        riskFlag: passed ? 'LOW' : 'HIGH',
      };
    } else if (config.kyc.provider === 'onfido') {
      // Onfido: run full document + face check
      const check = await kyc.createCheck(externalId);
      passed = check.status === 'completed' && check.result === 'clear';
      kycResult = {
        provider: 'Onfido',
        reference: check.id || externalId,
        status: passed ? 'VERIFIED' : 'FAILED',
        idTypeVerified: 'Document + Face',
        riskFlag: passed ? 'LOW' : 'HIGH',
      };
    } else {
      // Mock — always passes in dev
      const mockResult = await kyc.createCheck(externalId);
      passed = mockResult.result === 'clear';
      kycResult = {
        provider: 'Mock',
        reference: mockResult.reference,
        status: passed ? 'VERIFIED' : 'FAILED',
        idTypeVerified: 'MOCK_ID',
        riskFlag: 'LOW',
      };
    }

    logger.info('KYC result received', { clientId, status: kycResult.status });

    // Store result in Fineract datatable regardless of outcome
    await fineractService.storeKycResult(clientId, kycResult);

    if (passed) {
      // Activate client
      await fineractService.activateClientAfterKYC(clientId);

      // Upload the ID document if provided
      if (idDocBuffer && idDocName) {
        await fineractService.uploadDocument(
          clientId,
          idDocBuffer,
          idDocName,
          'KYC_ID_Proof',
          `KYC ID document — ${kycResult.idTypeVerified} — ref: ${kycResult.reference}`
        );
      }

      logger.info('KYC complete — client ACTIVATED', { clientId });
    } else {
      await fineractService.rejectClientAfterKYC(clientId);
      logger.warn('KYC failed — client REJECTED', { clientId });
    }

    return { success: passed, kycResult };
  } catch (err) {
    logger.error('KYC orchestration error', { clientId, error: err.message });
    throw err;
  }
};

/**
 * Run AML/sanctions screening (optional, after KYC).
 * Currently a placeholder — wire to ComplyAdvantage or similar.
 */
const runAMLCheck = async ({ clientId, fullName, dob, nationality }) => {
  if (!config.aml.enabled) {
    logger.debug('AML check skipped (AML_ENABLED=false)', { clientId });
    return { skipped: true };
  }

  logger.info('AML check started', { clientId, fullName });
  // TODO: integrate ComplyAdvantage or similar
  // const result = await complyAdvantage.search({ name: fullName, dob, nationality });
  // Store result in datatable or flag client
  logger.warn('AML integration not yet wired — set up your provider in kycOrchestrator.js');
  return { skipped: false, status: 'NOT_IMPLEMENTED' };
};

module.exports = { runFullKYC, runAMLCheck };
