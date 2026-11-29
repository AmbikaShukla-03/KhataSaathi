import {
  savePendingTransaction,
  getPendingTransactions,
  removePendingTransaction
} from "./offlineQueue";
const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
const CUSTOMER_CACHE_KEY = "khatasaathi_cached_customers";
const SUMMARY_CACHE_KEY = "khatasaathi_cached_summary";

function readCache(key) {
  try {
    const cached = localStorage.getItem(key);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}
// Get all customers
export async function getCustomers() {
  try {
    const response = await fetch(`${API_URL}/customers`);

    if (!response.ok) {
      throw new Error("Could not load customers");
    }

    const data = await response.json();

    localStorage.setItem(CUSTOMER_CACHE_KEY, JSON.stringify(data));

    return data;
  } catch (error) {
    const cached = readCache(CUSTOMER_CACHE_KEY);

    if (cached) {
      return cached;
    }

    throw error;
  }
}
// Add a customer
export async function addCustomer(customerData) {
  const response = await fetch(`${API_URL}/customers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(customerData)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Could not add customer");
  }

  return data;
}

// Get one customer's transaction history and balance
export async function getCustomerTransactions(customerId) {
  const response = await fetch(
    `${API_URL}/transactions/customer/${customerId}`
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Could not load transactions");
  }

  return data;
}

// Add udhaar or record a payment
// Generate the ID once so retries use the same ID.
export async function addTransaction(transactionData) {
  const payload = {
    ...transactionData,
    clientId: transactionData.clientId || crypto.randomUUID()
  };

  // Always save locally first.
  await savePendingTransaction(payload);

  // If already offline, don't wait for a network request.
  if (!navigator.onLine) {
    return {
      message: "Transaction saved on this device. Waiting to sync.",
      clientId: payload.clientId,
      queued: true
    };
  }

  try {
    const response = await fetch(`${API_URL}/transactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not save transaction");
    }

    await removePendingTransaction(payload.clientId);

    return {
      ...data,
      clientId: payload.clientId,
      queued: false
    };

  } catch (error) {
    if (error instanceof TypeError || !navigator.onLine) {
      return {
        message: "Transaction saved on this device. Waiting to sync.",
        clientId: payload.clientId,
        queued: true
      };
    }

    throw error;
  }
}

// Sync pending transactions when internet is available.
export async function syncPendingTransactions() {
  if (!navigator.onLine) return 0;

  const pending = await getPendingTransactions();
  let synced = 0;

  for (const transaction of pending) {
    try {
      const response = await fetch(`${API_URL}/transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(transaction)
      });

      if (!response.ok) continue;

      await removePendingTransaction(transaction.clientId);
      synced += 1;
    } catch {
      break;
    }
  }

  return synced;
}

// Get dashboard summary
export async function getDashboardSummary(period = "today") {
  try {
    const response = await fetch(`${API_URL}/transactions/summary?period=${period}`);

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not load dashboard summary");
    }

    localStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(data));

    return data;
  } catch (error) {
    const cached = readCache(SUMMARY_CACHE_KEY);

    if (cached) {
      return cached;
    }

    throw error;
  }
}
