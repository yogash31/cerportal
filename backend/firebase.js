import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createClient } from "@supabase/supabase-js";

const serviceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
};

if (
  !serviceAccount.projectId ||
  !serviceAccount.clientEmail ||
  !serviceAccount.privateKey
) {
  throw new Error("Firebase Admin environment variables are missing");
}

const app = initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore(app);

const supabaseUrl = process.env.SUPABASE_URL;

const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY;

const bucket = process.env.SUPABASE_BUCKET || "certportal-files";

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Supabase environment variables are missing");
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

function cleanStoragePath(filePath) {
  const normalized = String(filePath)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");

  if (
    !normalized ||
    normalized.split("/").some(
      (part) => !part || part === "." || part === ".."
    )
  ) {
    throw new Error("Invalid storage path");
  }

  return normalized;
}

async function upload(filePath, buffer, contentType) {
  const storagePath = cleanStoragePath(filePath);

  const body = Buffer.isBuffer(buffer)
    ? buffer
    : Buffer.from(buffer);

  const { error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, body, {
      contentType: contentType || "application/octet-stream",
      upsert: true,
    });

  if (error) {
    throw new Error(`Supabase upload failed: ${error.message}`);
  }

  return storagePath;
}

async function download(filePath) {
  const storagePath = cleanStoragePath(filePath);

  const { data, error } = await supabase.storage
    .from(bucket)
    .download(storagePath);

  if (error) {
    throw new Error(
      `Supabase download failed for ${storagePath}: ${error.message}`
    );
  }

  return Buffer.from(await data.arrayBuffer());
}

async function signedUrl(filePath, expiresIn = 3600) {
  const storagePath = cleanStoragePath(filePath);

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresIn);

  if (error) {
    throw new Error(`Supabase signed URL failed: ${error.message}`);
  }

  return data.signedUrl;
}

export { db, upload, download, signedUrl };