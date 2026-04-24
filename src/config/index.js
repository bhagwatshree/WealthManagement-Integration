require('dotenv').config();

module.exports = {
  port: process.env.PORT || 3100,
  env: process.env.NODE_ENV || 'development',

  fineract: {
    baseUrl: process.env.FINERACT_BASE_URL || 'https://localhost:8443/fineract-provider/api/v1',
    username: process.env.FINERACT_USERNAME || 'mifos',
    password: process.env.FINERACT_PASSWORD || 'password',
    tenantId: process.env.FINERACT_TENANT_ID || 'default',
  },

  kyc: {
    provider: process.env.KYC_PROVIDER || 'idfy',
    idfy: {
      baseUrl: process.env.KYC_IDFY_BASE_URL,
      apiKey: process.env.KYC_IDFY_API_KEY,
      accountId: process.env.KYC_IDFY_ACCOUNT_ID,
    },
    onfido: {
      baseUrl: process.env.KYC_ONFIDO_BASE_URL,
      apiToken: process.env.KYC_ONFIDO_API_TOKEN,
    },
  },

  aml: {
    enabled: process.env.AML_ENABLED === 'true',
    baseUrl: process.env.AML_BASE_URL,
    apiKey: process.env.AML_API_KEY,
  },

  webhook: {
    secret: process.env.WEBHOOK_SECRET || 'change-me',
  },

  datatables: {
    kyc: process.env.DATATABLE_KYC || 'client_kyc_profile',
    tax: process.env.DATATABLE_TAX || 'client_tax_profile',
    discretionary: process.env.DATATABLE_DISCRETIONARY || 'discretionary_profile',
  },
};
