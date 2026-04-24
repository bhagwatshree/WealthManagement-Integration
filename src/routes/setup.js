/**
 * One-time setup routes — run once to create Fineract datatables and hook.
 *
 * POST /setup/datatables    create all required datatables in Fineract
 * POST /setup/hook          register the Fineract webhook back to this server
 */
const router = require('express').Router();
const fineract = require('../clients/fineractClient');
const logger = require('../utils/logger');

const DATATABLES = [
  {
    datatableName: 'client_kyc_profile',
    apptableName: 'm_client',
    multiRow: false,
    columns: [
      { name: 'kyc_provider',       type: 'String',  length: 50  },
      { name: 'kyc_reference',      type: 'String',  length: 100 },
      { name: 'kyc_status',         type: 'String',  length: 20  },
      { name: 'kyc_level',          type: 'String',  length: 50  },
      { name: 'verified_date',      type: 'Date'                  },
      { name: 'id_type_verified',   type: 'String',  length: 100 },
      { name: 'face_match_score',   type: 'String',  length: 10  },
      { name: 'risk_flag',          type: 'String',  length: 20  },
      { name: 'next_review_date',   type: 'Date'                  },
    ],
  },
  {
    datatableName: 'client_tax_profile',
    apptableName: 'm_client',
    multiRow: false,
    columns: [
      { name: 'pan_number',          type: 'String',  length: 20  },
      { name: 'tax_residency',       type: 'String',  length: 50  },
      { name: 'tax_status',          type: 'String',  length: 50  },
      { name: 'tds_exemption',       type: 'Boolean'              },
      { name: 'exemption_form_type', type: 'String',  length: 20  },
      { name: 'exemption_valid_till',type: 'Date'                  },
      { name: 'tin_number',          type: 'String',  length: 50  },
      { name: 'fatca_status',        type: 'String',  length: 50  },
      { name: 'crs_status',          type: 'String',  length: 50  },
      { name: 'tax_bracket',         type: 'String',  length: 20  },
    ],
  },
  {
    datatableName: 'discretionary_profile',
    apptableName: 'm_client',
    multiRow: false,
    columns: [
      { name: 'investment_mandate',   type: 'String', length: 255 },
      { name: 'risk_tolerance',       type: 'String', length: 50  },
      { name: 'investment_horizon',   type: 'String', length: 50  },
      { name: 'aum_band',             type: 'String', length: 50  },
      { name: 'relationship_manager', type: 'String', length: 100 },
      { name: 'onboarded_date',       type: 'Date'                 },
      { name: 'review_frequency',     type: 'String', length: 50  },
    ],
  },
];

/**
 * POST /setup/datatables
 * Creates all required datatables in Fineract.
 * Safe to call multiple times — Fineract will error if already exists (logged, not thrown).
 */
router.post('/datatables', async (req, res) => {
  const results = [];
  for (const dt of DATATABLES) {
    try {
      const result = await fineract.http?.post?.('/datatables', dt).then((r) => r.data)
        ?? await require('axios').post(
          `${require('../config').fineract.baseUrl}/datatables`,
          dt,
          {
            headers: {
              Authorization: `Basic ${Buffer.from(`${require('../config').fineract.username}:${require('../config').fineract.password}`).toString('base64')}`,
              'Fineract-Platform-TenantId': require('../config').fineract.tenantId,
              'Content-Type': 'application/json',
            },
            httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false }),
          }
        ).then((r) => r.data);

      results.push({ name: dt.datatableName, status: 'created', result });
      logger.info('Datatable created', { name: dt.datatableName });
    } catch (err) {
      const msg = err.response?.data?.errors?.[0]?.defaultUserMessage || err.message;
      results.push({ name: dt.datatableName, status: 'skipped', reason: msg });
      logger.warn('Datatable skipped (may already exist)', { name: dt.datatableName, reason: msg });
    }
  }
  return res.status(200).json({ results });
});

/**
 * POST /setup/hook
 * Body: { "payloadUrl": "http://your-public-host:3100/webhooks/fineract" }
 * Registers a Fineract hook that notifies this server on client events.
 */
router.post('/hook', async (req, res) => {
  try {
    const { payloadUrl } = req.body;
    if (!payloadUrl) {
      return res.status(400).json({ error: 'payloadUrl is required' });
    }
    const result = await fineract.registerHook(payloadUrl);
    logger.info('Fineract hook registered', { payloadUrl });
    return res.status(200).json({ message: 'Hook registered', result });
  } catch (err) {
    logger.error('Hook registration error', { error: err.message });
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
