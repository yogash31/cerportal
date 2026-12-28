
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "node:fs/promises";
import path from "node:path";

const serviceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
};

const app = initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore(app);

const uploadDir = path.resolve("uploads");

const getFilePath = (filePath) => {
  const fullPath = path.resolve(uploadDir, filePath);

  if (!fullPath.startsWith(uploadDir + path.sep)) {
    throw new Error("Invalid file path");
  }

  return fullPath;
};

const upload = async (filePath, buffer, contentType) => {
  const fullPath = getFilePath(filePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);

  return `${process.env.BACKEND_URL}/files/${filePath}`;
};

const download = async (filePath) => {
  return await fs.readFile(getFilePath(filePath));
};

export { db, upload, download };
