# FormFlash — 1-Click Google Form Auto-Filler

**Live Web App & Mobile PWA:** https://gform-autofiller.vercel.app

Store your job-application details once and fill Google Forms in one click across **PC** and **Mobile**:

1. **Web App & Mobile PWA (`/`)** — Profile Vault, Multi-Resume & Cover Letter PDF Vault (IndexedDB), Quick-Copy Mode, Server-Side Pre-Fill Generator (`/api/prefill`), and Submission Proofs.
2. **Manifest V3 Browser Extension (`/extension`)** — Floating draggable **⚡ Auto-Fill** button + optional **Auto-Fill on Open** toggle directly inside `https://docs.google.com/forms/*` (including login-required forms), plus automatic submission confirmation screenshot capture.

---

## Local Development & Tests

```bash
npm install
npm run dev      # Starts http://localhost:3000 (accessible on LAN too)
npm test         # Runs keyword-matcher, extension parity & prefill parser unit tests
npm run lint     # ESLint checks
npm run build    # Production Next.js build
```

---

## 1. Deploy the Next.js PWA for Free on Vercel

1. Push the `gform-autofiller` folder (or repo) to GitHub/GitLab/Bitbucket — **or** install Vercel CLI (`npm i -g vercel`).
2. Import the project in [Vercel](https://vercel.com/new) (Framework Preset: **Next.js**, Root Directory: `gform-autofiller` if inside a parent repo) and click **Deploy**.
   - Alternatively via CLI inside `gform-autofiller`:
     ```bash
     vercel --prod
     ```
3. *(Optional)* To enable Firebase Firestore cloud sync across devices, add these environment variables in Vercel Project Settings (and locally in `.env.local`):
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`

---

## 2. Install the PWA on a Mobile Home Screen

> Note: Browsers require HTTPS (such as your deployed `*.vercel.app` URL) for Home Screen PWA installation.

- **Android (Chrome / Edge / Brave):**
  1. Open your deployed FormFlash URL in Chrome.
  2. Tap the **⋮** menu → **Add to Home screen** (or **Install app**).
- **iOS (Safari):**
  1. Open your deployed FormFlash URL in Safari.
  2. Tap the **Share** button → **Add to Home Screen** → **Add**.

---

## 3. Load the Unpacked Extension on PC (Chrome / Edge / Brave)

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `gform-autofiller/extension` folder.
4. Pin **FormFlash** to your toolbar, open the popup, and click **Import JSON** to load your exported `formflash-profile.json` from the Web App.

---

## 4. Install on Android Browsers (Firefox for Android / Kiwi Browser)

- **Kiwi Browser (Android):**
  1. Zip the contents of `gform-autofiller/extension/` (so `manifest.json` is at the zip root).
  2. Open `kiwi://extensions`, enable **Developer mode**, tap **+ (from .zip/.crx/.user.js)**, and select the zip file.
- **Firefox for Android:**
  - *Option A (Recommended for personal use — Firefox Nightly / Fennec):*
    1. Package the `extension/` folder as a `.zip` and upload it as an **unlisted (self-distributed)** add-on on [addons.mozilla.org](https://addons.mozilla.org/developers/) to obtain a signed `.xpi` (or add it to a custom AMO Add-on Collection).
    2. In Firefox for Android → **Settings → About Firefox**, tap the Firefox logo 5 times to unlock **Debug menu**, then install via **Custom Add-on collection** (Nightly) or **Install Add-on from file** (Fennec).
  - *Option B (Temporary USB debugging via PC):* Connect phone with ADB debugging enabled and run `web-ext run --target=firefox-android --source-dir=./extension`.

---

## 5. Daily Workflow

### On PC (Browser Extension)
1. Open any job Google Form (`https://docs.google.com/forms/...`).
2. Click the floating **⚡ Auto-Fill** button (or turn on the **Auto** toggle so forms fill automatically on open).
3. If you saved multiple role resumes, pick the resume for that role when prompted.
4. Any unanswered / file-upload questions are highlighted in **amber** (`Fill Yourself` / `Upload Manually`) — attach your Resume PDF if requested and submit.
5. On the confirmation screen (`/formResponse`), FormFlash captures a submission proof PNG to **Proofs** and downloads it to `Downloads/FormFlash-Proofs/`.

### On Mobile
- **Public Google Forms (Fastest on Android):** Open the form in Chrome (or WhatsApp/Gmail) → tap **Share → FormFlash** (or paste the link into the **Pre-Fill** tab). FormFlash scans the form automatically, shows any `"Fill Yourself"` / `"Upload Manually"` fields, and lets you tap **Open Pre-Filled Form**.
- **Login-Restricted Forms:** FormFlash automatically switches to **Quick-Copy Mode** (tap any card to copy, download stored Resume/Cover Letter PDFs) — or open the form directly in **Firefox for Android / Kiwi Browser** with the extension installed.
- **Submission Proofs:** Save phone confirmation screenshots in the **Proofs** tab to keep your application log and images in one place.

---

## License

Licensed under the [MIT License](./LICENSE).
