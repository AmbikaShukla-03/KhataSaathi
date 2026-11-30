# KhataSaathi – Voice-First Digital Udhaar Assistant

KhataSaathi is a hackathon prototype designed to simplify credit record-keeping for Indian kirana shopkeepers.

## Verified Features
- React and Vite frontend.
- Node.js and Express backend.
- MongoDB Atlas connection.
- Customer and khata interface.
- Manual udhaar transaction entry.
- Review and confirmation before saving.
- Manual transaction successfully saved.
- Voice command parser for numeric Hinglish, Hindi and Marathi number words.
- Six automated voice parser tests passing.

## Under Development / Not Fully Verified
- Live microphone-based voice transactions.
- Voice-based balance enquiries.
- Payment recording.
- Dashboard reports.
- Recognition across different accents and noisy environments.

## Technology
- React, JavaScript, Vite
- Node.js and Express
- MongoDB Atlas
- Browser Web Speech API
- Docker Compose

## Run Locally

Backend:
1. Open the backend directory.
2. Copy .env.example to .env.
3. Add your private MongoDB Atlas URI to backend/.env.
4. Run npm install and npm run dev.

Frontend:
1. Open another terminal.
2. Go to frontend.
3. Run npm install and npm run dev.

## Voice Parser Tests

From frontend, run npm run test:voice.

## Docker

Configure the root .env using .env.example, then run docker compose up --build.

## Security and Limitations
- Never commit .env files or database passwords.
- Use synthetic data for demonstrations.
- This is a prototype, not a production financial ledger.
- Authentication and reliable offline synchronization need further development.

## Future Scope
- Improved multilingual voice recognition.
- Voice-based payment and balance enquiries.
- Better reports and transaction history.
- Offline synchronization.
- Shopkeeper authentication.
- WhatsApp reminders and payment integrations.

Developed for the Scaler × Wispr Flow hackathon.
