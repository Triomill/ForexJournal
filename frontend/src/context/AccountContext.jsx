import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

export const AGGREGATED_ACCOUNT_MODE = 'AGGREGATED';

const AccountContext = createContext(null);

export function AccountProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState(AGGREGATED_ACCOUNT_MODE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshAccounts = useCallback(async () => {
    if (!isAuthenticated || !user?.id) {
      setAccounts([]);
      setSelectedAccountId(AGGREGATED_ACCOUNT_MODE);
      return [];
    }

    setLoading(true);
    setError(null);
    try {
      const res = await api.accounts.list();
      const list = res.data?.accounts || [];
      setAccounts(list);
      setSelectedAccountId((prev) => {
        if (prev === AGGREGATED_ACCOUNT_MODE) return AGGREGATED_ACCOUNT_MODE;
        return list.some((acc) => acc.id === prev) ? prev : AGGREGATED_ACCOUNT_MODE;
      });
      return list;
    } catch (err) {
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    refreshAccounts();
  }, [refreshAccounts]);

  const createAccount = useCallback(
    async (payload) => {
      const res = await api.accounts.create(payload);
      await refreshAccounts();
      return res.data.account;
    },
    [refreshAccounts]
  );

  const updateAccount = useCallback(
    async (id, payload) => {
      const res = await api.accounts.update(id, payload);
      await refreshAccounts();
      return res.data.account;
    },
    [refreshAccounts]
  );

  const saveRiskSettings = useCallback(
    async (id, payload) => {
      const res = await api.accounts.updateRiskSettings(id, payload);
      await refreshAccounts();
      return res.data.riskSettings;
    },
    [refreshAccounts]
  );

  const savePropFirmRules = useCallback(
    async (id, payload) => {
      const res = await api.accounts.updatePropFirmRules(id, payload);
      await refreshAccounts();
      return res.data.propFirmRules;
    },
    [refreshAccounts]
  );

  const archiveAccount = useCallback(
    async (id) => {
      const res = await api.accounts.archive(id);
      await refreshAccounts();
      return res.data.account;
    },
    [refreshAccounts]
  );

  const resetChallenge = useCallback(
    async (id, body = {}) => {
      const res = await api.accounts.resetChallenge(id, body);
      await refreshAccounts();
      return res.data.account;
    },
    [refreshAccounts]
  );

  const deleteAccount = useCallback(
    async (id, confirmDeleteTrades = false) => {
      const res = await api.accounts.remove(id, confirmDeleteTrades);
      if (selectedAccountId === id) {
        setSelectedAccountId(AGGREGATED_ACCOUNT_MODE);
      }
      await refreshAccounts();
      return res.data;
    },
    [refreshAccounts, selectedAccountId]
  );

  const isAggregated = selectedAccountId === AGGREGATED_ACCOUNT_MODE;
  const selectedAccount = isAggregated
    ? null
    : accounts.find((acc) => acc.id === selectedAccountId) || null;

  const activeCurrency = selectedAccount?.currency || user?.reportingCurrency || 'USD';

  return (
    <AccountContext.Provider
      value={{
        accounts,
        selectedAccountId,
        setSelectedAccountId,
        selectedAccount,
        isAggregated,
        activeCurrency,
        loading,
        error,
        refreshAccounts,
        createAccount,
        updateAccount,
        saveRiskSettings,
        savePropFirmRules,
        resetChallenge,
        archiveAccount,
        deleteAccount,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}

export function useAccounts() {
  const ctx = useContext(AccountContext);
  if (!ctx) {
    throw new Error('useAccounts must be used inside an AccountProvider.');
  }
  return ctx;
}
