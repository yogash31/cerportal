# Student Certificate Verification System

## 1. Firebase
1. Create a project, enable Firestore (production mode).
2. Enable Storage (needs the Blaze plan; set a budget alert).
3. Project settings > Service accounts > Generate new private key.
4. Keep Firestore and Storage rules denying all client access. Only the backend reads and writes.

## 2. backend/.env
    PORT=5000
    FIREBASE_PROJECT_ID=
    FIREBASE_CLIENT_EMAIL=
    FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
    FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_USER=
    SMTP_PASSWORD=
    SMTP_FROM_EMAIL=
    PUBLIC_APP_URL=http://localhost:5173
    ADMIN_EMAIL=
    ADMIN_PASSWORD=
    JWT_SECRET=a-long-random-string
    COMPANY_NAME=Your Company
    COMPANY_LOGO_TEXT=YC
    SIGNATORY_NAME=Authorised Signatory

For Gmail, SMTP_PASSWORD is an App Password.

## 3. frontend/.env
    VITE_API_URL=http://localhost:5000

## 4. Run (Node 24), in two terminals
    cd backend && npm install && npm run dev
    cd frontend && npm install && npm run dev
Open http://localhost:5173

## 5. Test
Add a student, check the PDF, send the email, open the verify link, revoke, check again.
To scan from a phone, deploy first (the camera needs HTTPS and localhost links only work on your computer).

## 6. Deploy to Vercel
1. Push to GitHub.
2. Import the repo twice: root directory `backend`, then root directory `frontend`.
3. Add the backend variables to the backend project (not PORT).
4. Set VITE_API_URL on the frontend to the backend URL, and PUBLIC_APP_URL on the backend to the frontend URL. Redeploy both.
Set PUBLIC_APP_URL correctly before issuing real certificates: it is printed into the QR code.

## Notes
- Brand text for the website is in `BRAND` at the top of App.jsx.
- Logo, signature and seal are text/shape placeholders.
- PDF fonts support Latin characters only.
- Delete hides a student and revokes their certificates; data stays in Firestore.
- An extra `counters` collection holds the running ID number.
- No forgot-password or login rate limiting: use a long admin password.
