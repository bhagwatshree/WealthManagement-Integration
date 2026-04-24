/**
 * Higher-level Fineract operations — combines multiple API calls
 * into meaningful business actions.
 */
const fineract = require('../clients/fineractClient');
const config = require('../config');
const logger = require('../utils/logger');

const { datatables } = config;

/**
 * Format a JS Date to Fineract date string: "dd MMMM yyyy"
 */
const toFineractDate = (date = new Date()) => {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

/**
 * Create a new client in PENDING state.
 * Client is not activated until KYC passes.
 */
const createPendingClient = async ({
  officeId = 1,
  firstname,
  lastname,
  mobileNo,
  dateOfBirth,
  emailAddress,
  externalId,
  clientClassificationId,
}) => {
  const today = toFineractDate();
  const payload = {
    officeId,
    legalFormId: 1,
    firstname,
    lastname,
    mobileNo,
    active: false,
    submittedOnDate: today,
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
    externalId,
    ...(dateOfBirth && { dateOfBirth, dateFormat: 'dd MMMM yyyy' }),
    ...(emailAddress && { emailAddress }),
    ...(clientClassificationId && { clientClassificationId }),
  };

  const result = await fineract.createClient(payload);
  logger.info('Client created (pending)', { clientId: result.clientId, externalId });
  return result;
};

/**
 * Activate a client after successful KYC verification.
 */
const activateClientAfterKYC = async (clientId) => {
  const result = await fineract.activateClient(clientId, toFineractDate());
  logger.info('Client activated', { clientId });
  return result;
};

/**
 * Reject a client (close) after failed KYC.
 * closureReasonId must be a valid code value in Fineract (code: ClientClosureReason).
 */
const rejectClientAfterKYC = async (clientId, closureReasonId = 200) => {
  const result = await fineract.closeClient(clientId, toFineractDate(), closureReasonId);
  logger.warn('Client rejected (KYC failed)', { clientId });
  return result;
};

/**
 * Store KYC verification result in the client_kyc_profile datatable.
 */
const storeKycResult = async (clientId, kycData) => {
  const payload = {
    kyc_provider: kycData.provider,
    kyc_reference: kycData.reference,
    kyc_status: kycData.status,        // VERIFIED | FAILED | PENDING
    kyc_level: kycData.level || 'FULL_KYC',
    verified_date: toFineractDate(),
    id_type_verified: kycData.idTypeVerified || '',
    face_match_score: kycData.faceMatchScore ? String(kycData.faceMatchScore) : '',
    risk_flag: kycData.riskFlag || 'LOW',
    next_review_date: toFineractDate(
      new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) // 1 year from now
    ),
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  };

  const result = await fineract.upsertDatatableEntry(datatables.kyc, clientId, payload);
  logger.info('KYC result stored in datatable', { clientId, status: kycData.status });
  return result;
};

/**
 * Store client tax profile in the client_tax_profile datatable.
 */
const storeTaxProfile = async (clientId, taxData) => {
  const payload = {
    pan_number: taxData.panNumber || '',
    tax_residency: taxData.taxResidency || 'India',
    tax_status: taxData.taxStatus || 'Resident Individual',
    tds_exemption: taxData.tdsExemption || false,
    exemption_form_type: taxData.exemptionFormType || '',
    exemption_valid_till: taxData.exemptionValidTill
      ? toFineractDate(new Date(taxData.exemptionValidTill))
      : toFineractDate(),
    tin_number: taxData.tinNumber || '',
    fatca_status: taxData.fatcaStatus || 'US Person - No',
    crs_status: taxData.crsStatus || 'Non-Reportable',
    tax_bracket: taxData.taxBracket || '',
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  };

  const result = await fineract.upsertDatatableEntry(datatables.tax, clientId, payload);
  logger.info('Tax profile stored', { clientId });
  return result;
};

const storeDiscretionaryProfile = async (clientId, discretionaryData) => {
  const payload = {
    investment_mandate: discretionaryData.investmentMandate || '',
    risk_tolerance: discretionaryData.riskTolerance || '',
    investment_horizon: discretionaryData.investmentHorizon || '',
    aum_band: discretionaryData.aumBand || '',
    relationship_manager: discretionaryData.relationshipManager || '',
    onboarded_date: discretionaryData.onboardedDate
      ? toFineractDate(new Date(discretionaryData.onboardedDate))
      : toFineractDate(),
    review_frequency: discretionaryData.reviewFrequency || '',
    dateFormat: 'dd MMMM yyyy',
    locale: 'en',
  };

  const result = await fineract.upsertDatatableEntry(datatables.discretionary, clientId, payload);
  logger.info('Discretionary profile stored', { clientId });
  return result;
};

/**
 * Upload a KYC/tax document buffer to Fineract client documents.
 */
const uploadDocument = async (clientId, fileBuffer, fileName, docType, description) => {
  const result = await fineract.uploadClientDocument(
    clientId,
    fileBuffer,
    fileName,
    docType,
    description
  );
  logger.info('Document uploaded', { clientId, docType, fileName });
  return result;
};

module.exports = {
  toFineractDate,
  createPendingClient,
  activateClientAfterKYC,
  rejectClientAfterKYC,
  storeKycResult,
  storeTaxProfile,
  storeDiscretionaryProfile,
  uploadDocument,
};
