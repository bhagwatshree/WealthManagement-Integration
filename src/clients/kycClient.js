/**
 * KYC Provider Client — pluggable by KYC_PROVIDER env var
 *
 * Supported:
 *   idfy   — IDfy (India: Aadhaar, PAN, driving licence, GST)
 *   onfido — Onfido (Global: passport, driving licence, facial similarity)
 *   mock   — Local mock for development (no real API calls)
 */
const axios = require('axios');
const config = require('../config');
const logger = require('../utils/logger');

const provider = config.kyc.provider;

// ─────────────────────────────────────────────
// IDfy Client (India)
// ─────────────────────────────────────────────
const idfyHttp = axios.create({
  baseURL: config.kyc.idfy.baseUrl,
  headers: {
    'api-key': config.kyc.idfy.apiKey,
    'account-id': config.kyc.idfy.accountId,
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

const idfy = {
  /**
   * Verify PAN card
   * @param {string} panNumber  e.g. ABCDE1234F
   * @param {string} name       client full name for name match
   * @param {string} dob        DD-MM-YYYY
   */
  verifyPAN: (panNumber, name, dob) =>
    idfyHttp
      .post('/tasks/sync/verify_with_source/ind_pan', {
        task_id: `pan-${Date.now()}`,
        group_id: `grp-${Date.now()}`,
        data: { id_number: panNumber, name, dob },
      })
      .then((r) => r.data),

  /**
   * Verify Aadhaar via OTP (step 1 — generate OTP)
   */
  initAadhaarOTP: (aadhaarNumber) =>
    idfyHttp
      .post('/tasks/sync/generate_otp/ind_aadhaar', {
        task_id: `aadh-${Date.now()}`,
        group_id: `grp-${Date.now()}`,
        data: { id_number: aadhaarNumber },
      })
      .then((r) => r.data),

  /**
   * Verify Aadhaar OTP (step 2)
   */
  verifyAadhaarOTP: (requestId, otp) =>
    idfyHttp
      .post('/tasks/sync/verify_otp/ind_aadhaar', {
        task_id: `aadh-otp-${Date.now()}`,
        group_id: `grp-${Date.now()}`,
        data: { request_id: requestId, otp },
      })
      .then((r) => r.data),

  /**
   * Face match — compare selfie to ID document photo
   */
  faceMatch: (selfieBase64, idPhotoBase64) =>
    idfyHttp
      .post('/tasks/sync/face_match/face', {
        task_id: `face-${Date.now()}`,
        group_id: `grp-${Date.now()}`,
        data: {
          selfie: { source: { base_64: selfieBase64 } },
          document_front: { source: { base_64: idPhotoBase64 } },
        },
      })
      .then((r) => r.data),
};

// ─────────────────────────────────────────────
// Onfido Client (Global)
// ─────────────────────────────────────────────
const onfidoHttp = axios.create({
  baseURL: config.kyc.onfido.baseUrl,
  headers: {
    Authorization: `Token token=${config.kyc.onfido.apiToken}`,
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

const onfido = {
  createApplicant: (firstName, lastName, dob, email) =>
    onfidoHttp
      .post('/applicants', { first_name: firstName, last_name: lastName, dob, email })
      .then((r) => r.data),

  createCheck: (applicantId, reportNames = ['document', 'facial_similarity_photo']) =>
    onfidoHttp
      .post('/checks', { applicant_id: applicantId, report_names: reportNames })
      .then((r) => r.data),

  getCheck: (checkId) => onfidoHttp.get(`/checks/${checkId}`).then((r) => r.data),
};

// ─────────────────────────────────────────────
// Mock Client (development / testing)
// ─────────────────────────────────────────────
const mock = {
  verifyPAN: async (panNumber) => {
    logger.info('[MOCK KYC] PAN verification', { panNumber });
    await new Promise((r) => setTimeout(r, 500));
    return {
      status: 'completed',
      result: 'clear',
      reference: `MOCK-PAN-${Date.now()}`,
      pan_number: panNumber,
      name_match: true,
    };
  },

  verifyAadhaar: async (aadhaarNumber) => {
    logger.info('[MOCK KYC] Aadhaar verification', { aadhaarNumber });
    await new Promise((r) => setTimeout(r, 500));
    return {
      status: 'completed',
      result: 'clear',
      reference: `MOCK-AADH-${Date.now()}`,
    };
  },

  faceMatch: async () => {
    logger.info('[MOCK KYC] Face match');
    await new Promise((r) => setTimeout(r, 300));
    return { status: 'completed', result: 'clear', confidence: 98.5 };
  },

  createCheck: async (applicantId) => {
    logger.info('[MOCK KYC] Full check', { applicantId });
    await new Promise((r) => setTimeout(r, 1000));
    return {
      status: 'completed',
      result: 'clear',
      reference: `MOCK-CHECK-${Date.now()}`,
      applicant_id: applicantId,
    };
  },
};

// ─────────────────────────────────────────────
// Export active provider
// ─────────────────────────────────────────────
const clients = { idfy, onfido, mock };

const activeClient = clients[provider];
if (!activeClient) {
  throw new Error(`Unknown KYC provider: "${provider}". Set KYC_PROVIDER to idfy, onfido, or mock.`);
}

logger.info(`KYC provider active: ${provider}`);

module.exports = activeClient;
