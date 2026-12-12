import api from './axios';

export const getBillingRecords = (params, signal) =>
  api.get('/billing-records', { params, signal });

export const getBillingRecordById = (id) =>
  api.get(`/billing-records/${id}`);

export const getBillingRecordByBillNo = (billNo) =>
  api.get(`/billing-records/by-no/${encodeURIComponent(billNo)}`);

export const saveBillingRecord = (data) =>
  api.post('/billing-records', data);

export const updateBillingRecord = (id, data) =>
  api.put(`/billing-records/${id}`, data);

export const updateBillingRecordPayment = (id, paymentMode) =>
  api.patch(`/billing-records/${id}`, { paymentMode });

export const uploadBillingRecordPhoto = (id, file) => {
  const fd = new FormData();
  fd.append('photo', file);
  return api.patch(`/billing-records/${id}/photo`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const deleteBillingRecord = (id, deletedBy) =>
  api.delete(`/billing-records/${id}`, {
    data: { deletedBy },
    params: { deletedBy },
  });

export const getBillHistory = (params, signal) =>
  api.get('/billing-records/history', { params, signal, timeout: 15000 });

export const getBillHistoryEntry = (id) =>
  api.get(`/billing-records/history/${encodeURIComponent(id)}`, { timeout: 30000 });
