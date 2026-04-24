/**
 * Onboarding API
 *
 * Your frontend calls these endpoints to onboard a new client.
 * This layer handles:
 *   - Creating client in Fineract (PENDING)
 *   - Storing tax profile
 *   - Storing discretionary profile
 *   - Uploading documents
 *
 * POST /onboarding/client              create customer and store optional profiles
 * POST /onboarding/client/:id/profile  store/update tax + discretionary profiles
 * POST /onboarding/client/:id/tax      store tax profile
 * POST /onboarding/client/:id/discretionary store discretionary profile
 * POST /onboarding/client/:id/document upload a document
 * POST /onboarding/client/:id/tax/document store a tax document
 * GET  /onboarding/client/:id/status   check KYC status
 */
const router = require('express').Router();
const multer = require('multer');
const fineractService = require('../services/fineractService');
const { runFullKYC } = require('../services/kycOrchestrator');
const fineract = require('../clients/fineractClient');
const logger = require('../utils/logger');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

/**
 * POST /onboarding/client
 *
 * Body:
 * {
 *   "officeId": 1,
 *   "firstname": "Arjun",
 *   "lastname": "Mehta",
 *   "mobileNo": "+919876543210",
 *   "dateOfBirth": "15-03-1980",
 *   "emailAddress": "arjun@example.com",
 *   "clientClassificationId": 5,
 *   "panNumber": "ABCDE1234F",
 *   "runKyc": true
 * }
 */
router.post('/client', async (req, res) => {
  try {
    const {
      officeId, firstname, lastname, mobileNo,
      dateOfBirth, emailAddress, clientClassificationId,
      panNumber, runKyc = false,
      taxProfile, discretionaryProfile,
    } = req.body;

    if (!firstname || !lastname) {
      return res.status(400).json({ error: 'firstname and lastname are required' });
    }

    // 1. Generate a unique external reference
    const externalId = `ONB-${Date.now()}`;

    // 2. Create client in Fineract as PENDING
    const created = await fineractService.createPendingClient({
      officeId,
      firstname,
      lastname,
      mobileNo,
      dateOfBirth,
      emailAddress,
      externalId,
      clientClassificationId,
    });

    const clientId = created.clientId;

    logger.info('Client created — pending onboarding', { clientId, externalId });

    // 3. Store optional profiles immediately
    if (taxProfile) {
      await fineractService.storeTaxProfile(clientId, taxProfile);
    }

    if (discretionaryProfile) {
      await fineractService.storeDiscretionaryProfile(clientId, discretionaryProfile);
    }

    // 4. Optionally trigger synchronous KYC (for mock/dev)
    if (runKyc && panNumber) {
      setImmediate(async () => {
        try {
          await runFullKYC({
            clientId,
            externalId,
            panNumber,
            fullName: `${firstname} ${lastname}`,
            dob: dateOfBirth,
          });
        } catch (err) {
          logger.error('Background KYC error', { clientId, error: err.message });
        }
      });
    }

    return res.status(201).json({
      message: 'Client created. Onboarding profile stored.',
      clientId,
      externalId,
      status: 'PENDING',
    });
  } catch (err) {
    logger.error('Onboarding error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /onboarding/client/:id/profile
 * Store or update both discretionary and tax profiles for a client.
 */
router.post('/client/:id/profile', async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const { taxProfile, discretionaryProfile } = req.body;

    if (!taxProfile && !discretionaryProfile) {
      return res.status(400).json({ error: 'taxProfile or discretionaryProfile is required' });
    }

    const results = {};

    if (taxProfile) {
      results.tax = await fineractService.storeTaxProfile(clientId, taxProfile);
    }

    if (discretionaryProfile) {
      results.discretionary = await fineractService.storeDiscretionaryProfile(clientId, discretionaryProfile);
    }

    return res.status(200).json({ message: 'Client profile stored', results });
  } catch (err) {
    logger.error('Client profile error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /onboarding/client/:id/tax
 * Store or update the client's tax profile.
 */
router.post('/client/:id/tax', async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const result = await fineractService.storeTaxProfile(clientId, req.body);
    return res.status(200).json({ message: 'Tax profile stored', result });
  } catch (err) {
    logger.error('Tax profile error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /onboarding/client/:id/discretionary
 * Store or update the discretionary profile for a client.
 */
router.post('/client/:id/discretionary', async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const result = await fineractService.storeDiscretionaryProfile(clientId, req.body);
    return res.status(200).json({ message: 'Discretionary profile stored', result });
  } catch (err) {
    logger.error('Discretionary profile error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /onboarding/client/:id/document
 * Upload a document (PAN copy, Aadhaar, Form 15G, etc.)
 *
 * Form fields:
 *   docType     — e.g. PAN_Card, Aadhaar, Form_15G
 *   description — human-readable description
 *   file        — the binary file
 */
router.post('/client/:id/document', upload.single('file'), async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const { docType = 'Document', description = '' } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'file is required' });
    }

    const result = await fineractService.uploadDocument(
      clientId,
      req.file.buffer,
      req.file.originalname,
      docType,
      description
    );
    return res.status(200).json({ message: 'Document uploaded', result });
  } catch (err) {
    logger.error('Document upload error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /onboarding/client/:id/tax/document
 * Upload a tax-related document for the client.
 */
router.post('/client/:id/tax/document', upload.single('file'), async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const { description = '' } = req.body;

    if (!req.file) {
      return res.status(400).json({ error: 'file is required' });
    }

    const result = await fineractService.uploadDocument(
      clientId,
      req.file.buffer,
      req.file.originalname,
      'Tax_Document',
      description || 'Tax document upload'
    );
    return res.status(200).json({ message: 'Tax document uploaded', result });
  } catch (err) {
    logger.error('Tax document upload error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /onboarding/client/:id/status
 * Returns the current KYC status from the datatable.
 */
router.get('/client/:id/status', async (req, res) => {
  try {
    const clientId = parseInt(req.params.id, 10);
    const [client, kycProfile] = await Promise.allSettled([
      fineract.getClient(clientId),
      fineract.getDatatableEntry('client_kyc_profile', clientId),
    ]);

    return res.status(200).json({
      clientId,
      clientStatus: client.status === 'fulfilled' ? client.value.status : null,
      kyc: kycProfile.status === 'fulfilled' ? kycProfile.value : null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
