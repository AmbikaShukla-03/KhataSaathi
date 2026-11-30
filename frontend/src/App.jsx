
import { useEffect, useRef, useState } from "react";
import {
  Store, Mic, ArrowRight, ShieldCheck, Wallet, Users,
  Sparkles, UserPlus, RefreshCw, IndianRupee, History,
  X, BookOpen, PlusCircle, Search, VolumeX,
  CheckCircle2, MessageCircle, Settings
} from "lucide-react";

import { parseVoiceCommand as parseVoiceInput,
  extractVoiceAmount } from "./services/voiceParser";

import {
  getCustomers,
  addCustomer,
  getCustomerTransactions,
  addTransaction,
  getDashboardSummary,
  syncPendingTransactions
} from "./services/api";

import { getPendingTransactionCount } from "./services/offlineQueue";

import "./App.css";

function App() {
  const [savedProfile] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("khatasaathi_profile") || "null");
    } catch {
      localStorage.removeItem("khatasaathi_profile");
      return null;
    }
  });

  const [language, setLanguage] = useState(() => savedProfile?.language || "English");
  const [shopName, setShopName] = useState(() => savedProfile?.shopName || "");
  const [ownerName, setOwnerName] = useState(() => savedProfile?.ownerName || "");
  const [assistantName, setAssistantName] = useState(() => savedProfile?.assistantName || "");
  const [screen, setScreen] = useState(() => savedProfile ? "dashboard" : "setup");
  const [customerSearch, setCustomerSearch] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [voiceMessage, setVoiceMessage] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [pendingVoiceAction, setPendingVoiceAction] = useState(null);
  const recognitionRef = useRef(null);
  const listeningRef = useRef(false);
  const wakeArmedRef = useRef(false);
  const latestVoiceHandlerRef = useRef(null);
  const [customers, setCustomers] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [summaryPeriod, setSummaryPeriod] = useState("today");
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [ledgerData, setLedgerData] = useState(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const [transactionMode, setTransactionMode] = useState("");
  const [transactionAmount, setTransactionAmount] = useState("");
  const [transactionNote, setTransactionNote] = useState("");
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [transactionError, setTransactionError] = useState("");
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  async function refreshPendingSyncCount() {
  try {
    const count = await getPendingTransactionCount();
    setPendingSyncCount(count);
    return count;
  } catch (error) {
    console.error("Could not read offline queue:", error);
    return 0;
  }
}

async function syncOfflineTransactions() {
  if (!navigator.onLine) return;

  setIsSyncing(true);

  try {
    const syncedCount = await syncPendingTransactions();
    await refreshPendingSyncCount();

    if (syncedCount > 0) {
      await Promise.all([
        loadCustomers(),
        loadDashboardSummary()
      ]);
    }
  } catch (error) {
    console.error("Offline sync failed:", error);
  } finally {
    setIsSyncing(false);
  }
}

useEffect(() => {
  refreshPendingSyncCount();

  const handleOnline = () => syncOfflineTransactions();
  const handleOffline = () => refreshPendingSyncCount();

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);

  const interval = window.setInterval(() => {
    if (navigator.onLine) syncOfflineTransactions();
  }, 15000);

  return () => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
    window.clearInterval(interval);
  };
}, []);


  useEffect(() => {
    listeningRef.current = listening;
  }, [listening]);

  useEffect(() => () => {
    listeningRef.current = false;
    if (recognitionRef.current) recognitionRef.current.abort();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "हिन्दी" ? "hi-IN"
      : language === "मराठी" ? "mr-IN" : "en-IN";
    window.speechSynthesis.speak(utterance);
  }

  async function parseVoiceCommand(rawText) {
    const result = parseVoiceInput(rawText, customers);
    if (result.error) {
      setVoiceError(result.message);
      speak(result.message);
      return;
    }


    if (result.intent === "balance") {
      try {
        const data = await openCustomerKhata(result.customer);

        if (!data) {
          setVoiceError("Could not load this customer's khata.");
          return;
        }

        const message = language === "हिन्दी"
          ? `${result.customer.name} का बाकी बैलेंस ${formatMoney(data.balance)} है।`
          : language === "मराठी"
            ? `${result.customer.name} यांची बाकी रक्कम ${formatMoney(data.balance)} आहे.`
            : `${result.customer.name}'s outstanding balance is ${formatMoney(data.balance)}.`;

        setPendingVoiceAction(null);
        setVoiceError("");
        setVoiceMessage(message);
        speak(message);
      } catch (error) {
        setVoiceError(error.message || "Could not retrieve this customer's balance.");
      }
      return;
    }

    setPendingVoiceAction(result.action);
    setVoiceError("");
    const { customer, amount, type } = result.action;
    const confirmation = language === "हिन्दी"
      ? `${customer.name}, ${amount} रुपये ${type === "credit" ? "का उधार जोड़ना" : "का भुगतान दर्ज करना"} है। क्या मैं सेव करूँ?`
      : language === "मराठी"
        ? `${customer.name}, ${amount} रुपये ${type === "credit" ? "उधार जोडायचे" : "जमा नोंदवायची"} आहेत. सेव करू का?`
        : `${customer.name}, ${amount} rupees, ${type === "credit" ? "udhaar add" : "payment record"}. Should I save this?`;
    setVoiceMessage(confirmation);
    speak(confirmation);
  }

  function handleVoiceResult(rawText) {
    setVoiceText(rawText);
    const wakeName = assistantName.trim().toLocaleLowerCase("en-IN");
    const normalized = rawText.toLocaleLowerCase("en-IN");
    const wakeIndex = wakeName ? normalized.indexOf(wakeName) : -1;

    if (!wakeArmedRef.current && wakeIndex === -1) {
      setVoiceMessage(`Listening for “${assistantName}”. Say your assistant's name first.`);
      return;
    }
    let command = rawText;
    if (wakeIndex !== -1) {
      command = rawText.slice(wakeIndex + wakeName.length).trim();
      wakeArmedRef.current = true;
    } else if (wakeArmedRef.current) {
      command = rawText;
    }

    if (!command) {
      setVoiceMessage("I'm listening. Tell me the customer, amount and action.");
      speak("Ji, tell me the customer, amount and action.");
      return;
    }

        if (pendingVoiceAction) {
      const reply = command.toLocaleLowerCase("hi-IN")
        .replace(/[.,!?।]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      const isCancel = /\b(no|nope|cancel|stop|nahi|nahin|नहीं|नही|नको|रद्द)\b/iu.test(reply);
      const isCorrection = /(change|correct|update|make it|set amount|amount|badlo|बदलो|बदल|रक्कम|रकम|कर दो|कर दो|करें|कर देना|बना दो|करून दे)/iu.test(reply);
      const isConfirm = /\b(yes|yeah|yep|haan|han|ha|ji|okay|ok|confirm|save|हाँ|हां|जी|हो|बरं|ठीक)\b/iu.test(reply);

      if (isCancel) {
        setPendingVoiceAction(null);
        setVoiceMessage("Okay, cancelled. Nothing was saved.");
        speak("Okay, cancelled. Nothing was saved.");
        return;
      }

      if (isCorrection) {
        const correctedAmount = extractVoiceAmount(reply);

        if (!Number.isFinite(correctedAmount) || correctedAmount <= 0) {
          setVoiceMessage("Please repeat the new amount, for example, change amount to 300.");
          speak("Please tell me the new amount.");
          return;
        }

        setPendingVoiceAction(current =>
          current ? { ...current, amount: correctedAmount } : current
        );

        const message = `The new amount is ${formatMoney(correctedAmount)} for ${pendingVoiceAction.customer.name}. Should I save it?`;
        setVoiceMessage(message);
        speak(message);
        return;
      }

      if (isConfirm) {
        confirmVoiceAction();
        return;
      }

      setVoiceMessage("Please say yes to save, no to cancel, or change amount followed by the new amount.");
      speak("Please say yes to save, or no to cancel.");
      return;
    }

    parseVoiceCommand(command);
  }

  useEffect(() => {
    latestVoiceHandlerRef.current = handleVoiceResult;
  });

  function startVoiceAssistant() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError("Voice recognition isn't available in this browser. Try Chrome on Android or use the manual khata forms.");
      return;
    }
    if (!assistantName.trim()) {
      setVoiceError("Set your assistant's name in shop setup first.");
      return;
    }

    try {
      if (recognitionRef.current) recognitionRef.current.abort();
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = language === "हिन्दी" ? "hi-IN"
        : language === "मराठी" ? "mr-IN" : "en-IN";
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      recognition.onresult = (event) => {
        const latest = event.results[event.results.length - 1];
        if (latest && latest.isFinal){ latestVoiceHandlerRef.current?.(latest[0].transcript)};
      };

            recognition.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceError("Microphone permission denied. Allow microphone access in Chrome.");
          listeningRef.current = false;
          setListening(false);
          return;
        }

        if (event.error === "network") {
          setVoiceError("");
          setVoiceMessage(`${assistantName}'s connection was interrupted. Reconnecting...`);
          return;
        }

        if (event.error !== "no-speech" && event.error !== "aborted") {
          setVoiceError(`Voice recognition error: ${event.error}. Manual entry is still available.`);
        }
      };

      recognition.onend = () => {
        if (listeningRef.current) {
          setTimeout(() => {
            if (!listeningRef.current) return;

            try {
              recognition.start();
            } catch {
              setVoiceMessage(`${assistantName} is reconnecting. Please wait a moment.`);
            }
          }, 1500);
        }
      };

      wakeArmedRef.current = false;
      setVoiceError("");
      setVoiceMessage(`Say “${assistantName}” to wake your assistant.`);
      setListening(true);
      listeningRef.current = true;
      recognition.start();
    } catch {
      setVoiceError("Could not start the microphone. Check browser permissions and try again.");
      setListening(false);
      listeningRef.current = false;
    }
  }

  function stopVoiceAssistant() {
    listeningRef.current = false;
    setListening(false);
    wakeArmedRef.current = false;
    if (recognitionRef.current) recognitionRef.current.stop();
    setVoiceMessage("Voice assistant stopped.");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }



async function confirmVoiceAction() {
  if (!pendingVoiceAction) return;

  const { customer, amount, type, note } = pendingVoiceAction;

  try {
    setSavingTransaction(true);
    setVoiceError("");

    const result = await addTransaction({
      customerId: customer._id,
      type,
      amount,
      note
    });

    if (result.queued) {
      await refreshPendingSyncCount();
      setPendingVoiceAction(null);

      const message = language === "हिन्दी"
        ? "लेनदेन इस डिवाइस पर सेव हो गया है। इंटरनेट आने पर सिंक होगा।"
        : language === "मराठी"
          ? "व्यवहार या डिव्हाइसवर सेव्ह झाला आहे. इंटरनेट आल्यावर सिंक होईल."
          : "Transaction saved on this device. It will sync when internet returns.";

      setVoiceMessage(message);
      speak(message);
      return;
    }

    const updatedLedger = await getCustomerTransactions(customer._id);
    setSelectedCustomer(updatedLedger.customer);
    setLedgerData(updatedLedger);

    await Promise.all([
      loadCustomers(),
      loadDashboardSummary()
    ]);

    setPendingVoiceAction(null);

    const successMessage = language === "हिन्दी"
      ? "ठीक है। आपका खाता अपडेट हो गया है।"
      : language === "मराठी"
        ? "झाले. तुमचे खाते अपडेट झाले आहे."
        : "Done. Your khata has been updated.";

    setVoiceMessage(successMessage);
    speak(successMessage);

  } catch (error) {
    setVoiceError(error.message || "Could not save the voice transaction.");
  } finally {
    setSavingTransaction(false);
  }
}

  function shareKhataOnWhatsApp(customer, balance) {
    const phone = (customer.phone || "").replace(/\D/g, "");
    const message = `Namaste ${customer.name}, your current khata balance at ${shopName} is ${formatMoney(balance)}. Please contact the shop if you have any questions.`;
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function handleSetup(e) {
    e.preventDefault();

    if (!shopName.trim() || !ownerName.trim() || !assistantName.trim()) {
      alert("Please fill in all three required fields.");
      return;
    }

    localStorage.setItem("khatasaathi_profile", JSON.stringify({
      shopName: shopName.trim(),
      ownerName: ownerName.trim(),
      assistantName: assistantName.trim(),
      language
    }));
    setScreen("dashboard");
  }

  async function loadCustomers() {
    setLoadingCustomers(true);
    setCustomerError("");

    try {
      const data = await getCustomers();
      setCustomers(data.customers || []);
    } catch (error) {
      setCustomerError(error.message || "Could not load customers.");
    } finally {
      setLoadingCustomers(false);
    }
  }

  async function loadDashboardSummary(period = summaryPeriod) {
    setLoadingSummary(true);
    setSummaryError("");

    try {
      const data = await getDashboardSummary(period);
      setDashboardSummary(data);
    } catch (error) {
      setSummaryError(error.message || "Could not load dashboard summary.");
    } finally {
      setLoadingSummary(false);
    }
  }

  useEffect(() => {
    if (screen === "dashboard") {
      loadCustomers();
      loadDashboardSummary();
    }
  }, [screen, summaryPeriod]);


  async function handleAddCustomer(e) {
    e.preventDefault();

    if (!customerName.trim()) {
      alert("Please enter the customer's name.");
      return;
    }

    setSavingCustomer(true);
    setCustomerError("");

    try {
      await addCustomer({
        name: customerName.trim(),
        phone: customerPhone.trim()
      });

      setCustomerName("");
      setCustomerPhone("");
      setShowCustomerForm(false);

      await loadCustomers();
      alert("Customer added successfully!");
    } catch (error) {
      setCustomerError(error.message || "Could not add customer.");
    } finally {
      setSavingCustomer(false);
    }
  }


async function openCustomerKhata(customer) {
  setSelectedCustomer(customer);
  setLedgerData(null);
  setTransactionMode("");
  setTransactionError("");
  setLoadingLedger(true);

  try {
    const data = await getCustomerTransactions(customer._id);
    setLedgerData(data);
    return data;
  } catch (error) {
    setTransactionError(error.message || "Could not load customer khata.");
    return null;
  } finally {
    setLoadingLedger(false);
  }
}


function openTransactionForm(type) {
  if (!selectedCustomer) {
    if (customers.length === 0) {
      alert("Please add a customer first.");
      return;
    }

    openCustomerKhata(customers[0]);
  }

  setTransactionMode(type);
  setTransactionAmount("");
  setTransactionNote("");
  setTransactionError("");
}

async function handleAddTransaction(e) {
  e.preventDefault();

  if (!selectedCustomer) {
    setTransactionError("Please select a customer first.");
    return;
  }

  const amount = Number(transactionAmount);

  if (!Number.isFinite(amount) || amount <= 0) {
    setTransactionError("Please enter a valid amount greater than zero.");
    return;
  }

  if (!Number.isSafeInteger(amount * 100)) {
    setTransactionError("Please enter an amount with up to two decimal places.");
    return;
  }

  const actionName = transactionMode === "credit"
    ? "add udhaar"
    : "record a payment";

  const confirmed = window.confirm(
    `Confirm ${actionName} of ₹${amount.toFixed(2)} for ${selectedCustomer.name}?`
  );

  if (!confirmed) return;

  setSavingTransaction(true);
  setTransactionError("");

  try {
    const result = await addTransaction({
      customerId: selectedCustomer._id,
      type: transactionMode,
      amount,
      note: transactionNote.trim()
    });

    setTransactionMode("");
    setTransactionAmount("");
    setTransactionNote("");

    if (result.queued) {
      await refreshPendingSyncCount();

      alert(
        "Transaction saved on this device. It will sync automatically when internet returns."
      );
      return;
    }

    const updatedLedger = await getCustomerTransactions(
      selectedCustomer._id
    );

    setLedgerData(updatedLedger);
    setSelectedCustomer(updatedLedger.customer);

    await loadCustomers();
    await loadDashboardSummary();

    alert(
      transactionMode === "credit"
        ? "Udhaar recorded successfully!"
        : "Payment recorded successfully!"
    );

  } catch (error) {
    setTransactionError(error.message || "Could not save transaction.");
  } finally {
    setSavingTransaction(false);
  }
}

  function formatMoney(amount) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2
    }).format(amount || 0);
  }

  function closeKhata() {
    setSelectedCustomer(null);
    setLedgerData(null);
    setTransactionMode("");
    setTransactionError("");
  }

  if (screen === "dashboard") {
    return (
      <main className="dashboard">
        <header className="dash-header">
          <div className="brand">
            <div className="brand-icon"><Store size={23} /></div>
            <div>
              <h2>KhataSaathi</h2>
              <span>{shopName}</span>
            </div>
          </div>

          <div className="profile">
            <span>Welcome, {ownerName}</span>
            <div className="avatar">
              {ownerName.charAt(0).toUpperCase()}
            </div>
            <button
              className="profile-reset"
              title="Edit shop setup"
              onClick={() => {
                stopVoiceAssistant();
                setScreen("setup");
              }}
            ><Settings size={17} /></button>
          </div>
        </header>

        <section className="dash-welcome">
          <div>
            <span className="eyebrow">YOUR BUSINESS OVERVIEW</span>
            <h1>Namaste, {ownerName}! 👋</h1>
            <p>Your digital khata is ready to get started.</p>
          </div>
          <div className="date-label">KhataSaathi Dashboard</div>
        </section>

        <div className="summary-period-control" style={{ marginBottom: "14px" }}>
          <label htmlFor="summary-period">View report: </label>
          <select
            id="summary-period"
            value={summaryPeriod}
            onChange={(e) => setSummaryPeriod(e.target.value)}
          >
            <option value="today">Today</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
          </select>
        </div>

        <section className="stats-grid">
          <div className="stat-card">
            <span>Total outstanding</span>
            <h2>{loadingSummary
                  ? "Loading..."
                  : formatMoney(dashboardSummary?.outstanding)}
            </h2>
            <small>Total pending from all customers</small>
          </div>

          <div className="stat-card">
            <span>{summaryPeriod === "today" ? "Today's collection" : summaryPeriod === "month" ? "This month's collection" : "This year's collection"}</span>
            <h2>{loadingSummary
                  ? "Loading..."
                  : formatMoney(dashboardSummary?.periodCollection)}
            </h2>
            <small>Payments received during this period</small>
          </div>

          <div className="stat-card">
            <span>{summaryPeriod === "today" ? "Today's udhaar" : summaryPeriod === "month" ? "This month's udhaar" : "This year's udhaar"}</span>
            <h2>{loadingSummary
                  ? "Loading..."
                  : formatMoney(dashboardSummary?.periodUdhaar)}
            </h2>
            <small>New credit recorded during this period</small>
          </div>

          <div className="stat-card">
            <span>Total customers</span>
            <h2>{loadingSummary ? "Loading..." : dashboardSummary?.customerCount ?? customers.length}
            </h2>
            <small>Your saved customer list</small>
          </div>
        </section>
        <p className="period-transaction-count">
          {loadingSummary ? "Loading transaction count..." : `${dashboardSummary?.periodTransactions ?? 0} transactions in this period`}
        </p>
        {summaryError && (
          <p style={errorStyle}>{summaryError}</p>
        )}
         {pendingSyncCount > 0 && (
           <p
             role="status"
             style={{
               background: "#fff7ed",
               color: "#9a3412",
               padding: "10px 14px",
               borderRadius: "8px",
               marginBottom: "12px"
             }}
           >
             {isSyncing
               ? "Syncing offline transactions..."
               : `${pendingSyncCount} transaction(s) waiting to sync`}
           </p>
         )}
        <section className="assistant-card">
          <div className="assistant-symbol"><Mic size={30} /></div>
          <div className="assistant-copy">
            <span className="eyebrow">YOUR PERSONAL ASSISTANT</span>
            <h2>Meet {assistantName}</h2>
            <p>
              Your voice assistant will help you manage udhaar,
              payments and customer balances.
            </p>
          </div>
          <button
            className="mic-button"
            onClick={listening ? stopVoiceAssistant : startVoiceAssistant}
          >
            {listening ? <VolumeX size={20} /> : <Mic size={20} />}
            {listening ? "Stop listening" : `Talk to ${assistantName}`}
          </button>
        </section>

        <section className="voice-panel">
          <div className="voice-panel-heading">
            <div>
              <span className="eyebrow">VOICE-POWERED KHATA</span>
              <h2>{listening ? "I'm listening" : `${assistantName} is ready`}</h2>
              <p>While this page is open, say “{assistantName}” followed by a customer, amount and “udhaar” or “payment”.</p>
            </div>
            <div className={listening ? "listening-indicator active" : "listening-indicator"}>
              <span /> {listening ? "Microphone on" : "Microphone off"}
            </div>
          </div>
          {voiceMessage && <p className="voice-message">{voiceMessage}</p>}
          {voiceText && <p className="voice-transcript"><strong>Heard:</strong> {voiceText}</p>}
          {voiceError && <p className="voice-error">{voiceError}</p>}
          {pendingVoiceAction && (
            <div className="voice-confirm">
              <div>
                <strong>Review before saving</strong>
                <p>{pendingVoiceAction.customer.name} · {pendingVoiceAction.type === "credit" ? "Udhaar" : "Payment"} · {formatMoney(pendingVoiceAction.amount)}</p>
              </div>
              <div className="voice-confirm-actions">
                <button disabled={savingTransaction} onClick={confirmVoiceAction}><CheckCircle2 size={17}/> {savingTransaction ? "Saving..." : "Confirm & save"}</button>
                <button className="cancel-voice" onClick={() => setPendingVoiceAction(null)}>Cancel</button>
              </div>
            </div>
          )}
          <small className="voice-disclaimer">Voice recognition depends on browser, language and internet support. It only listens while you start it here; it does not listen in the background or when the app is closed. Review every transaction before saving.</small>
        </section>

        <section className="quick-section">
          <h2>Quick actions</h2>
          <div className="quick-grid">
            <button onClick={() => setShowCustomerForm(!showCustomerForm)}>
              <Users size={22} /> Add customer
            </button>

            <button onClick={() => openTransactionForm("credit")}>
              <Wallet size={22} /> Add udhaar
            </button>

            <button onClick={() => openTransactionForm("payment")}>
              <ArrowRight size={22} /> Record payment
            </button>
          </div>
        </section>

        {showCustomerForm && (
          <section style={panelStyle}>
            <h2 style={headingStyle}>
              <UserPlus size={21} /> Add a new customer
            </h2>

            <form onSubmit={handleAddCustomer} style={formStyle}>
              <label style={labelStyle}>Customer name *</label>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter customer name"
                required
                maxLength={100}
                style={inputStyle}
              />

              <label style={labelStyle}>Phone number</label>
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Enter phone number (optional)"
                maxLength={15}
                style={inputStyle}
              />

              <div style={buttonRowStyle}>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  style={primaryButtonStyle}
                >
                  {savingCustomer ? "Saving..." : "Save customer"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomerForm(false)}
                  style={secondaryButtonStyle}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {selectedCustomer && (
          <section style={panelStyle}>
            <div style={listHeaderStyle}>
              <h2 style={headingStyle}>
                <BookOpen size={21} /> Customer khata
              </h2>

              <button onClick={closeKhata} style={secondaryButtonStyle}>
                <X size={16} /> Close
              </button>
            </div>

            <div style={customerProfileStyle}>
              <div style={customerAvatarStyle}>
                {selectedCustomer.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h3 style={{ margin: 0 }}>{selectedCustomer.name}</h3>
                <p style={{ margin: "5px 0", color: "#64748b" }}>
                  {selectedCustomer.phone || "No phone number added"}
                </p>
              </div>
            </div>

            {loadingLedger ? (
              <p>Loading customer khata...</p>
            ) : ledgerData ? (
              <>
                <div style={balanceCardStyle}>
                  <span>Current outstanding balance</span>
                  <h2>{formatMoney(ledgerData.balance)}</h2>
                  <small>Udhaar minus payments</small>
                </div>

                <div style={buttonRowStyle}>
                  <button
                    onClick={() => {
                      setTransactionMode("credit");
                      setTransactionAmount("");
                      setTransactionNote("");
                      setTransactionError("");
                    }}
                    style={primaryButtonStyle}
                  >
                    <PlusCircle size={18} /> Add Udhaar
                  </button>

                  <button
                    onClick={() => {
                      setTransactionMode("payment");
                      setTransactionAmount("");
                      setTransactionNote("");
                      setTransactionError("");
                    }}
                    style={paymentButtonStyle}
                  >
                    <IndianRupee size={18} /> Record Payment
                  </button>
                  <button
                    onClick={() => shareKhataOnWhatsApp(selectedCustomer, ledgerData.balance)}
                    style={secondaryButtonStyle}
                  >
                    <MessageCircle size={18} /> Share on WhatsApp
                  </button>
                </div>

                {transactionMode && (
                  <form
                    onSubmit={handleAddTransaction}
                    style={transactionFormStyle}
                  >
                    <h3>
                      {transactionMode === "credit"
                        ? "Add new udhaar"
                        : "Record customer payment"}
                    </h3>

                    <label style={labelStyle}>Amount (₹) *</label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={transactionAmount}
                      onChange={(e) => setTransactionAmount(e.target.value)}
                      placeholder="Enter amount"
                      required
                      style={inputStyle}
                    />

                    <label style={labelStyle}>Note (optional)</label>
                    <input
                      type="text"
                      maxLength={300}
                      value={transactionNote}
                      onChange={(e) => setTransactionNote(e.target.value)}
                      placeholder="e.g. Grocery items"
                      style={inputStyle}
                    />

                    {transactionError && (
                      <p style={errorStyle}>{transactionError}</p>
                    )}

                    <div style={buttonRowStyle}>
                      <button
                        type="submit"
                        disabled={savingTransaction}
                        style={primaryButtonStyle}
                      >
                        {savingTransaction
                          ? "Saving..."
                          : "Review and confirm"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setTransactionMode("")}
                        style={secondaryButtonStyle}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div style={{ marginTop: "28px" }}>
                  <h3 style={headingStyle}>
                    <History size={20} /> Transaction history
                  </h3>

                  {ledgerData.transactions.length === 0 ? (
                    <p style={{ color: "#64748b" }}>
                      No transactions recorded yet.
                    </p>
                  ) : (
                    ledgerData.transactions.map((item) => (
                      <div key={item._id} style={transactionRowStyle}>
                        <div>
                          <strong>
                            {item.type === "credit" ? "Udhaar added" : "Payment received"}
                          </strong>
                          <p style={{ margin: "5px 0", color: "#64748b" }}>
                            {item.note || "No note"}
                          </p>
                          <small style={{ color: "#94a3b8" }}>
                            {new Date(item.createdAt).toLocaleString("en-IN")}
                          </small>
                        </div>

                        <strong
                          style={{
                            color: item.type === "credit" ? "#dc2626" : "#16a34a",
                            whiteSpace: "nowrap"
                          }}
                        >
                          {item.type === "credit" ? "+" : "−"}
                          {formatMoney(item.amountPaise / 100)}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <p style={errorStyle}>
                {transactionError || "Could not load this customer's khata."}
              </p>
            )}
          </section>
        )}

        <section style={panelStyle}>
          <div style={listHeaderStyle}>
            <h2 style={headingStyle}>
              <Users size={21} /> Your customers
            </h2>

            <button
              type="button"
              onClick={loadCustomers}
              disabled={loadingCustomers}
              style={secondaryButtonStyle}
            >
              <RefreshCw size={16} />
              {loadingCustomers ? "Loading..." : "Refresh"}
            </button>
          </div>

          {customerError && (
            <p style={errorStyle}>{customerError}</p>
          )}

          <div className="customer-search">
            <Search size={18} />
            <input
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customers by name or phone"
              aria-label="Search customers"
            />
          </div>

          {loadingCustomers ? (
            <p>Loading your customers...</p>
          ) : customers.filter((customer) =>
            `${customer.name} ${customer.phone || ""}`.toLowerCase().includes(customerSearch.toLowerCase())
          ).length === 0 ? (
            <p style={{ color: "#64748b" }}>
              {customers.length === 0
                ? "No customers added yet. Select Add customer to create your first customer."
                : "No customers match your search."}
            </p>
          ) : (
            customers.filter((customer) =>
              `${customer.name} ${customer.phone || ""}`.toLowerCase().includes(customerSearch.toLowerCase())
            ).map((customer) => (
              <div key={customer._id} style={customerRowStyle}>
                <div style={customerAvatarStyle}>
                  {customer.name.charAt(0).toUpperCase()}
                </div>

                <div style={{ flex: 1 }}>
                  <strong>{customer.name}</strong>
                  <p style={{ margin: "4px 0 0", color: "#64748b" }}>
                    {customer.phone || "No phone number added"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openCustomerKhata(customer)}
                  style={secondaryButtonStyle}
                >
                  Open Khata <ArrowRight size={15} />
                </button>
              </div>
            ))
          )}
        </section>

        <p className="demo-note">
          <ShieldCheck size={16} />
          Customer and transaction records are connected to your database.
        </p>
      </main>
    );
  }

  return (
    <main className="setup-page">
      <section className="setup-left">
        <div className="brand">
          <div className="brand-icon"><Store size={25} /></div>
          <div>
            <h2>KhataSaathi</h2>
            <span>Your business, your voice</span>
          </div>
        </div>

        <div className="hero-content">
          <span className="hero-tag">
            <Sparkles size={15} /> SMART DIGITAL KHATA
          </span>

          <h1>Your shop's<br />new best <span>Saathi.</span></h1>

          <p>
            Manage udhaar, track payments and talk to your personal
            voice assistant. Simple, smart and made for Indian shopkeepers.
          </p>

          <div className="hero-features">
            <div><Mic size={19} /><span>Voice-first assistance</span></div>
            <div><Wallet size={19} /><span>Easy digital khata</span></div>
            <div><ShieldCheck size={19} /><span>Your records, organized</span></div>
          </div>
        </div>

        <div className="left-footer">
          Made for India's small businesses 🇮🇳
        </div>
      </section>

      <section className="setup-right">
        <div className="setup-form-wrap">
          <div className="mobile-brand">
            <div className="brand-icon"><Store size={23} /></div>
            <strong>KhataSaathi</strong>
          </div>

          <div className="form-heading">
            <span className="step-label">LET'S GET STARTED</span>
            <h2>Set up your shop</h2>
            <p>Just a few details to make KhataSaathi yours.</p>
          </div>

          <form onSubmit={handleSetup}>
            <label>Preferred language</label>

            <div className="language-options">
              {["English", "हिन्दी", "मराठी", "Hinglish"].map((item) => (
                <button
                  type="button"
                  key={item}
                  className={
                    language === item
                      ? "language-option selected"
                      : "language-option"
                  }
                  onClick={() => setLanguage(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="field">
              <label htmlFor="shopName">Shop name</label>
              <div className="input-wrap">
                <Store size={18} />
                <input
                  id="shopName"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Shree General Store"
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="ownerName">Your name</label>
              <input
                id="ownerName"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Enter shopkeeper's name"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="assistantName">
                Choose your assistant's name
              </label>

              <div className="input-wrap">
                <Mic size={18} />
                <input
                  id="assistantName"
                  value={assistantName}
                  onChange={(e) => setAssistantName(e.target.value)}
                  placeholder="e.g. Mitra, Tara, or your own choice"
                  required
                />
              </div>

              <small>
                You'll call this name to activate your assistant while the app is active.
              </small>
            </div>

            <button className="continue-button" type="submit">
              Create my shop <ArrowRight size={19} />
            </button>
          </form>

          <div className="privacy-note">
            <ShieldCheck size={17} />
            <span>
              Shop profile is saved on this device. Transaction data is stored in your connected database.
            </span>
          </div>

          <p className="form-footer">
            KhataSaathi · Simple accounts, smarter business.
          </p>
        </div>
      </section>
    </main>
  );
}

const panelStyle = {
  background: "#ffffff",
  padding: "24px",
  borderRadius: "16px",
  marginTop: "24px",
  boxShadow: "0 4px 18px rgba(15, 23, 42, 0.06)"
};

const headingStyle = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  margin: "0 0 18px",
  fontSize: "20px",
  color: "#172554"
};

const formStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  maxWidth: "440px"
};

const labelStyle = {
  fontWeight: "600",
  color: "#334155",
  marginTop: "8px"
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  border: "1px solid #cbd5e1",
  borderRadius: "9px",
  fontSize: "15px"
};

const primaryButtonStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  background: "#2563eb",
  color: "#ffffff",
  border: "none",
  borderRadius: "9px",
  padding: "12px 18px",
  fontWeight: "600",
  cursor: "pointer",
  marginTop: "12px"
};

const paymentButtonStyle = {
  ...primaryButtonStyle,
  background: "#15803d"
};

const secondaryButtonStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  background: "#eff6ff",
  color: "#1d4ed8",
  border: "1px solid #bfdbfe",
  borderRadius: "9px",
  padding: "10px 14px",
  cursor: "pointer"
};

const buttonRowStyle = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  flexWrap: "wrap"
};

const listHeaderStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "12px",
  flexWrap: "wrap"
};

const customerRowStyle = {
  display: "flex",
  alignItems: "center",
  gap: "14px",
  padding: "14px 0",
  borderTop: "1px solid #e2e8f0",
  flexWrap: "wrap"
};

const customerAvatarStyle = {
  width: "42px",
  height: "42px",
  flexShrink: 0,
  borderRadius: "50%",
  background: "#dbeafe",
  color: "#1d4ed8",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontWeight: "700",
  fontSize: "18px"
};

const customerProfileStyle = {
  display: "flex",
  alignItems: "center",
  gap: "14px",
  padding: "12px 0 20px"
};

const balanceCardStyle = {
  background: "#eff6ff",
  border: "1px solid #bfdbfe",
  borderRadius: "14px",
  padding: "20px",
  marginBottom: "20px"
};

const transactionFormStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  background: "#f8fafc",
  padding: "18px",
  borderRadius: "12px",
  marginTop: "20px"
};

const transactionRowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "15px",
  padding: "15px 0",
  borderTop: "1px solid #e2e8f0"
};

const errorStyle = {
  color: "#dc2626",
  background: "#fef2f2",
  padding: "10px",
  borderRadius: "8px"
};

export default App;
