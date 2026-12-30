import api from './axios';

const pricesUrl = '/tailor-staff/default-prices';
export const getDefaultPrices = () => api.get(pricesUrl);
export const saveDefaultPrice = ({ id, name, price }) => id
  ? api.put(`${pricesUrl}/${id}`, { name, price })
  : api.post(pricesUrl, { name, price });
export const deleteDefaultPrice = id => api.delete(`${pricesUrl}/${id}`);

export const getTailorStaff        = (params) => api.get('/tailor-staff', { params });
export const getTailorStaffMember  = (id)     => api.get(`/tailor-staff/${id}`);
export const createTailorStaff     = (data)   => api.post('/tailor-staff', data);
export const updateTailorStaff     = (id, data) => api.put(`/tailor-staff/${id}`, data);
export const deleteTailorStaff     = (id)     => api.delete(`/tailor-staff/${id}`);

// Work entries
export const getWorkEntries = (staffId, params) => api.get(`/tailor-staff/${staffId}/entries`, { params });

export const createWorkEntry = (staffId, data) => {
  const isFormData = data instanceof FormData;
  return api.post(`/tailor-staff/${staffId}/entries`, data, isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
};

export const updateWorkEntry = (staffId, entryId, data) => {
  const isFormData = data instanceof FormData;
  return api.put(`/tailor-staff/${staffId}/entries/${entryId}`, data, isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined);
};

export const deleteWorkEntry = (staffId, entryId) => api.delete(`/tailor-staff/${staffId}/entries/${entryId}`);

// Advance payments
export const getAdvancePayments   = (staffId, params) => api.get(`/tailor-staff/${staffId}/advances`, { params });
export const createAdvancePayment = (staffId, data)   => api.post(`/tailor-staff/${staffId}/advances`, data);
export const deleteAdvancePayment = (staffId, advanceId) => api.delete(`/tailor-staff/${staffId}/advances/${advanceId}`);

// Payment history
export const getPaymentHistory  = (staffId) => api.get(`/tailor-staff/${staffId}/payment-history`);
export const savePaymentHistory = (staffId, data) => api.post(`/tailor-staff/${staffId}/payment-history`, data);
