# Design Spec: WhatsApp Bot Gateway & Gemini AI Integration (Phase 4)

## 1. Goal
Implement a WhatsApp Bot gateway using `@whiskeysockets/baileys` that processes personal finance commands, parses image receipts using Google Gemini AI, and manages multiple users by matching their registered phone numbers.

## 2. Architecture & Data Flow

Admin A logs in once via QR Code printed in the server CLI. The WhatsApp session is saved in `./wa-session/` for automatic resumption after server restarts.

```
+------------+               +-------------------+               +---------------+
|   User B   | -- Chat WA -> |  Admin A WA Bot   | -- Webhook -> | Hono.js Server|
| (whatsapp) | <--- Reply -- | (Baileys Session) |               |  (apps/server)|
+------------+               +-------------------+               +---------------+
                                                                         |
                                                                   Match user.phone
                                                                         |
                                                                         v
                                                                 Update user DB/Pockets
```

### 2.1 Multi-User Routing
1. The server receives an incoming WhatsApp message from a JID like `628123456789@s.whatsapp.net`.
2. The phone number is extracted and normalized to `628123456789`.
3. The system checks if a user exists in MongoDB with `phone: "628123456789"` and `waVerified: true`.
   - If not found or not verified: The bot replies with a registration prompt containing instructions to register on the web app.
   - If found: The message is routed to the command processor for that specific user.

### 2.2 Phone Number Normalization
All inputs on the web app or WhatsApp messages are normalized:
- Remove leading `+`, space, and dash characters.
- Convert `08...` prefix to `628...`.
- Final format: Clean digits starting with `62`.

---

## 3. Detailed Components & Integrations

### 3.1 WhatsApp Webhook & Command Parser
A command service `apps/server/src/services/whatsapp.service.js` will initialize the Baileys client, print the QR code using `qrcode-terminal`, listen to messages, and save authentication state in `apps/server/wa-session/`.

#### Commands Supported:
- `catat <amount> <note>`: Record an expense transaction.
- `masuk <amount> <note>`: Record an income transaction.
- `tabung <amount> [#pocket-name|note]`: Top up a pocket.
  - If no pocket name is provided (e.g. `tabung 500000`), the bot fetches the user's active pockets and presents a numbered list. It updates the state to `pending_pocket_select` in `wa_sessions` collection.
- `.saldo`: Respond with the user's total net balance.
- `.pocket`: Respond with a list of all pockets and their balances.
- `.bulan`: Respond with a summary of income, expense, saving, and net balance for the current month.
- `.minggu`: Respond with a summary of transactions for the past 7 days.
- `.help`: Respond with the list of available commands.

### 3.2 Confirmation State Machine (`wa_sessions`)
- **Receipt confirmation**: When a photo is sent, it is processed via Gemini. The parsed transaction object is saved in the `wa_sessions` collection with `state: 'pending_confirm'` and a 10-minute TTL. The user is prompted to reply "SIMPAN" or "BATAL".
- **Pocket selection**: When `tabung` has multiple target choices, the amount is saved with `state: 'pending_pocket_select'`. The user replies with a number to complete the transaction.

### 3.3 Gemini AI Image Parser (`services/gemini.service.js`)
Use `@google/generative-ai` to parse receipt photos:
- Extract `merchant`, `amount`, `date`, `category`, and `items` in JSON.
- If confidence is `< 0.7`, set `needsReview: true`.

### 3.4 Image Processing (`services/image.service.js`)
When an image is received from WhatsApp:
- Download the media buffer from WhatsApp.
- Use `sharp` to convert the image to **WebP** format and optimize quality (reduce file size).
- Save to `apps/server/public/uploads/<filename>.webp` and return the static URL.

### 3.5 Frontend: `/settings` SvelteKit View
A SvelteKit settings page is created to allow users to link and verify their WhatsApp numbers:
- **Link**: User inputs phone number -> Hono backend generates a random 6-digit OTP, saves it temporarily, and sends it to the user's WhatsApp number using the active Baileys bot connection.
- **Verify**: User enters the 6-digit OTP -> frontend posts to `/api/auth/verify-whatsapp` -> updates the user's profile to verified.

---

## 4. Proposed File Changes

### Backend (`apps/server`)
- `package.json`: Add `@whiskeysockets/baileys`, `qrcode-terminal`, `sharp`, `@google/generative-ai`, `pino` (dependency of Baileys).
- `src/index.js`: Bootstrap `whatsapp.service.js` on startup (if not in test mode).
- `src/routes/auth.js`: Add `POST /link-whatsapp` and `POST /verify-whatsapp`.
- `src/services/whatsapp.service.js`: Baileys connection listener, event handler, and auto-resume session controller.
- `src/services/gemini.service.js`: Gemini AI integration.
- `src/services/image.service.js`: Sharp image conversion to WebP and storage manager.
- `src/lib/phone.js`: Phone normalization helper.

### Frontend (`apps/web`)
- `src/routes/settings/+page.svelte` & `+page.server.js`: Settings page with OTP verification inputs.
- `src/routes/settings/+page.js`: Load profile and WhatsApp verification state.
- `src/routes/+layout.svelte`: Add a navigation link to settings page in the sidebar.

---

## 5. Verification Plan
- Unit test coverage for:
  - Phone normalization.
  - Image WebP optimization (verifying image converts to webp format).
  - WhatsApp command parsing logic (mocking messages).
  - Gemini parser output mapping (mocking Gemini API response).
- Manual verification of OTP flow, QR code terminal output, and offline database isolation.
