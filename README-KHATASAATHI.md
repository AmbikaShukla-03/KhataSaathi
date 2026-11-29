# KhataSaathi — hackathon MVP

KhataSaathi is a voice-assisted digital khata prototype for a single-shop demo. It uses a React/Vite frontend, an Express API and MongoDB.

## Included in this MVP

- Shop setup with shopkeeper name, shop name, preferred language and a custom assistant name.
- Customer creation, search and individual khata pages.
- Udhaar and payment entry with a review/confirmation step before saving.
- MongoDB-backed customer records, transaction history and balances.
- Dashboard showing outstanding amount, today's collection, today's udhaar and customer count.
- Voice assistant activated by the microphone button; while the app is open and listening, it responds to the configured assistant name.
- Voice transaction parsing for numeric amounts and a starter set of Hindi/Marathi/Hinglish number words.
- Voice questions for a customer's outstanding balance.
- Spoken transaction confirmation in English, Hindi or Marathi, followed by a separate Confirm & Save action.
- Manual-entry fallback if browser voice recognition is unavailable.
- WhatsApp share link for a customer's balance (shopkeeper reviews and sends the message).
- PWA manifest and app-shell service worker.
- Configurable frontend API URL.
- Automated unit tests for the voice command parser.

## Important limitations

- **No authentication or shop-level authorization is implemented.** Do not deploy this backend with real customer financial data on a public URL until authentication and authorization are added. For the hackathon demo, use synthetic customer data.
- The shop profile is stored in browser localStorage, not in MongoDB, and is local to that browser/device.
- The service worker caches the app shell only. Customer data and transaction writes require an internet connection. Offline transaction queueing and multi-device sync are not implemented.
- The wake phrase is not an always-on background wake word. The shopkeeper must press the microphone button; listening is limited to the active page/browser session. Browser permissions and speech-recognition support vary.
- Speech recognition language availability and accuracy depend on the browser/device. The parser supports common sample phrases, not every dialect or number construction. Always review customer, amount and transaction type before saving.
- WhatsApp sharing opens a prefilled message; the shopkeeper must review and send it.
- Customer login, automatic UPI verification, QR payment flow, scheduled reminders, transaction reversal/audit workflow and advanced reports are not included in this MVP.

## Local setup

### Backend

1. Open `backend`.
2. Copy `.env.example` to `.env` and fill in your MongoDB Atlas URI privately. Never upload or commit `.env`.
3. Ensure the current network IP is allowed in MongoDB Atlas Network Access.
4. Run:

```bash
npm install
npm run dev
```

Backend: `http://localhost:5000`

### Frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:5173`

The frontend defaults to `http://localhost:5000/api`. For a hosted backend, set `VITE_API_URL` to the hosted backend URL ending in `/api` before building.

### Voice parser tests

From the `frontend` folder:

```bash
npm run test:voice
```

## Suggested demo

1. Set the language, shop name, shopkeeper name and assistant name (for example, Mitra).
2. Add a demo customer named Ramesh.
3. Press **Talk to Mitra** and allow microphone access.
4. Say: `Mitra, Ramesh ke khate mein 250 rupaye udhaar likho`.
5. Review the detected customer, amount and action; press **Confirm & Save** only if correct.
6. Ask: `Mitra, Ramesh ka balance kitna hai?`.
7. Record a payment and show the updated balance/history.
8. Open the WhatsApp share action to demonstrate the prefilled balance message.

Use synthetic/demo customer data for the hackathon presentation.
