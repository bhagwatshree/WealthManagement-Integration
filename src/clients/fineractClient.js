/**
 * Fineract API Client
 * Wraps all Fineract REST calls. Self-signed cert is accepted (rejectUnauthorized: false)
 * because local dev uses the bundled keystore.
 */
const axios = require('axios');
const https = require('https');
const FormData = require('form-data');
const config = require('../config');
const logger = require('../utils/logger');

const { baseUrl, username, password, tenantId } = config.fineract;
const basicAuth = Buffer.from(`${username}:${password}`).toString('base64');

const http = axios.create({
  baseURL: baseUrl,
  headers: {
    Authorization: `Basic ${basicAuth}`,
    'Fineract-Platform-TenantId': tenantId,
    'Content-Type': 'application/json',
  },
  // Accept self-signed cert on local dev
  httpsAgent: new https.Agent({ rejectUnauthorized: false }),
  timeout: 30000,
});

// Log every request/response for traceability
http.interceptors.request.use((req) => {
  logger.debug(`Fineract → ${req.method.toUpperCase()} ${req.url}`);
  return req;
});
http.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const data = err.response?.data;
    logger.error('Fineract API error', { status, data, url: err.config?.url });
    return Promise.reject(err);
  }
);

// ─────────────────────────────────────────────
// CLIENT
// ─────────────────────────────────────────────
const createClient = (payload) => http.post('/clients', payload).then((r) => r.data);

const activateClient = (clientId, activationDate) =>
  http
    .post(`/clients/${clientId}?command=activate`, {
      activationDate,
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
    .then((r) => r.data);

const closeClient = (clientId, closureDate, closureReasonId) =>
  http
    .post(`/clients/${clientId}?command=close`, {
      closureDate,
      closureReasonId,
      dateFormat: 'dd MMMM yyyy',
      locale: 'en',
    })
    .then((r) => r.data);

const getClient = (clientId) => http.get(`/clients/${clientId}`).then((r) => r.data);

// ─────────────────────────────────────────────
// DATATABLES
// ─────────────────────────────────────────────
const createDatatableEntry = (datatableName, clientId, payload) =>
  http.post(`/datatables/${datatableName}/${clientId}`, payload).then((r) => r.data);

const updateDatatableEntry = (datatableName, clientId, payload) =>
  http.put(`/datatables/${datatableName}/${clientId}`, payload).then((r) => r.data);

const getDatatableEntry = (datatableName, clientId) =>
  http.get(`/datatables/${datatableName}/${clientId}`).then((r) => r.data);

// Upsert helper — tries PUT first, falls back to POST
const upsertDatatableEntry = async (datatableName, clientId, payload) => {
  try {
    return await updateDatatableEntry(datatableName, clientId, payload);
  } catch (err) {
    if (err.response?.status === 404) {
      return createDatatableEntry(datatableName, clientId, payload);
    }
    throw err;
  }
};

// ─────────────────────────────────────────────
// DOCUMENTS
// ─────────────────────────────────────────────
/**
 * Upload a document buffer to a client record.
 * @param {number} clientId
 * @param {Buffer} fileBuffer
 * @param {string} fileName
 * @param {string} name        short label, e.g. "PAN_Card"
 * @param {string} description long description
 */
const uploadClientDocument = async (clientId, fileBuffer, fileName, name, description) => {
  const form = new FormData();
  form.append('name', name);
  form.append('description', description);
  form.append('file', fileBuffer, { filename: fileName });

  const res = await http.post(`/clients/${clientId}/documents`, form, {
    headers: form.getHeaders(),
  });
  return res.data;
};

const listClientDocuments = (clientId) =>
  http.get(`/clients/${clientId}/documents`).then((r) => r.data);

// ─────────────────────────────────────────────
// FINERACT HOOKS (register webhook URL in Fineract)
// ─────────────────────────────────────────────
const registerHook = (payloadUrl) =>
  http
    .post('/hooks', {
      name: 'KYC Integration Hook',
      isActive: true,
      events: [
        { actionName: 'CREATE', entityName: 'CLIENT' },
        { actionName: 'ACTIVATE', entityName: 'CLIENT' },
      ],
      config: [
        { fieldName: 'Payload URL', fieldValue: payloadUrl },
        { fieldName: 'Content Type', fieldValue: 'json' },
      ],
    })
    .then((r) => r.data);

const listHooks = () => http.get('/hooks').then((r) => r.data);

module.exports = {
  createClient,
  activateClient,
  closeClient,
  getClient,
  createDatatableEntry,
  updateDatatableEntry,
  getDatatableEntry,
  upsertDatatableEntry,
  uploadClientDocument,
  listClientDocuments,
  registerHook,
  listHooks,
};
