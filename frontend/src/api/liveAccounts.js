import { apiRequest, buildQueryString } from './client.js';

export const liveAccountsApi = {
  getCommandCenter: (params = {}) =>
    apiRequest(`/api/live-accounts/command-center${buildQueryString(params)}`),

  getCockpit: (accountId) =>
    apiRequest(`/api/live-accounts/${accountId}/cockpit`),

  createCashflow: (accountId, body) =>
    apiRequest(`/api/live-accounts/${accountId}/cashflows`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteCashflow: (cashflowId) =>
    apiRequest(`/api/live-accounts/cashflows/${cashflowId}`, {
      method: 'DELETE',
    }),

  updateGoal: (accountId, targetBalance) =>
    apiRequest(`/api/live-accounts/${accountId}/goal`, {
      method: 'PATCH',
      body: JSON.stringify({ targetBalance }),
    }),
};
