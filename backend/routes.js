
import { Router } from "express";
import multer from "multer";
import { randomInt } from "node:crypto";

import {
  db,
  upload,
  download,
  signedUrl,
} from "./firebase.js";

import { makeQR, makePDF } from "./certificate.js";
import { sendCertificate } from "./email.js";

const router = Router();

// PHOTO UPLOAD CONFIGURATION

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
}).single("photo");

// COMMON HELPERS

const fail = (status, message) =>
  Object.assign(new Error(message), { status });

const now = () => new Date().toISOString();

const get = async (col, id) => {
  if (!/^[\w-]+$/.test(id)) return undefined;

  const doc = await db.collection(col).doc(id).get();

  return doc.exists ? doc.data() : undefined;
};

const must = async (col, id) => {
  const data = await get(col, id);

  if (!data || data.deleted) {
    throw fail(404, "Record not found");
  }

  return data;
};

const all = async (col) =>
  (await db.collection(col).get()).docs.map((d) => d.data());

const where = async (col, field, value) =>
  (
    await db.collection(col).where(field, "==", value).get()
  ).docs.map((d) => d.data());

const pick = (body, keys) =>
  Object.fromEntries(
    keys.map((k) => [
      k,
      String(body[k] ?? "")
        .trim()
        .slice(0, k === "description" ? 1000 : 120),
    ])
  );

const need = (data, keys) =>
  keys.forEach((k) => {
    if (!data[k]) throw fail(400, `${k} is required`);
  });

const isDate = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !isNaN(Date.parse(d));

// STUDENT VALIDATION

function readStudent(body) {
  const s = pick(body, [
    "name",
    "email",
    "college",
    "department",
  ]);

  need(s, ["name", "email"]);

  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s.email)) {
    throw fail(400, "Enter a valid email");
  }

  return s;
}

// PROJECT VALIDATION

function readProject(body) {
  const p = pick(body, [
    "title",
    "description",
    "technologies",
    "startDate",
    "endDate",
    "grade",
    "mentorName",
  ]);

  need(p, [
    "title",
    "description",
    "startDate",
    "endDate",
  ]);

  if (
    !isDate(p.startDate) ||
    !isDate(p.endDate) ||
    p.endDate < p.startDate
  ) {
    throw fail(400, "Check the project dates");
  }

  p.duration = `${
    (Date.parse(p.endDate) - Date.parse(p.startDate)) /
      864e5 +
    1
  } days`;

  return p;
}

// PHOTO VALIDATION

function checkPhoto(file) {
  if (!file?.buffer) {
    throw fail(400, "Photo is required");
  }

  const b = file.buffer;

  const png =
    b.subarray(0, 4).toString("hex") === "89504e47";

  const jpg =
    b.subarray(0, 3).toString("hex") === "ffd8ff";

  if (!png && !jpg) {
    throw fail(400, "Photo must be a JPG or PNG");
  }

  return png ? "image/png" : "image/jpeg";
}

// SUPABASE SIGNED PHOTO URL

async function getPhotoURL(photoPath, studentId) {
  const path =
    photoPath || (studentId ? `photos/${studentId}` : null);

  if (!path || !String(path).startsWith("photos/")) {
    return path || null;
  }

  try {
    return await signedUrl(path, 3600);
  } catch (error) {
    console.warn(
      `Student photo unavailable (${path}):`,
      error.message
    );

    return null;
  }
}

// GENERATE PDF AND QR CODE

async function buildPDF(certificate, student, project, photo) {
  const qr = await makeQR(certificate.qrVerificationURL);

  const photoPath =
    student.photoURL || `photos/${student.studentId}`;

  const photoBuffer = photo || await download(photoPath);

  const pdf = await makePDF(
    { student, project, certificate },
    photoBuffer,
    qr
  );

  const qrCodeURL = await upload(
    `qr/${certificate.certificateId}.png`,
    qr,
    "image/png"
  );

  const pdfURL = await upload(
    `certificates/${certificate.certificateId}.pdf`,
    pdf,
    "application/pdf"
  );

  return {
    qrCodeURL,
    pdfURL,
    version: Date.now(),
  };
}

// ADMIN LOGIN COMPATIBILITY
// Other routes do not require JWT authentication.

router.post("/admin/login", (req, res) => {
  const {
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
  } = process.env;

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw fail(500, "Admin login is not configured");
  }

  if (
    req.body?.email !== ADMIN_EMAIL ||
    req.body?.password !== ADMIN_PASSWORD
  ) {
    throw fail(401, "Wrong email or password");
  }

  res.json({
    success: true,
    message: "Login successful",
  });
});

// STATISTICS

router.get("/stats", async (req, res) => {
  const count = async (q) =>
    (await q.count().get()).data().count;

  res.json({
    students: await count(
      db.collection("students").where("deleted", "==", false)
    ),

    certificates: await count(
      db.collection("certificates")
    ),
  });
});

// PUBLIC QR CERTIFICATE VERIFICATION
// Includes signed photo URL for private Supabase bucket.

router.get("/verify/:certificateId", async (req, res) => {
  const id = req.params.certificateId;

  const c = await get("certificates", id);

  res.set("Cache-Control", "no-store");

  await db.collection("verification_logs").add({
    certificateId: id.slice(0, 60),
    checkedAt: now(),
    result: c?.status || "NOT FOUND",
  });

  if (!c) {
    return res.json({ status: "NOT FOUND" });
  }

  const [s, p] = await Promise.all([
    get("students", c.studentId),
    get("projects", c.projectId),
  ]);

  if (!s || !p) {
    throw fail(404, "Student or project record not found");
  }

  const {
    email,
    createdAt,
    deleted,
    ...student
  } = s;

  // Generate signed URL for private student photo.
  const photoURL = deleted
    ? null
    : await getPhotoURL(s.photoURL, s.studentId);

  const {
    certificateId,
    certificateTitle,
    issueDate,
    status,
    revokedAt,
  } = c;

  res.json({
    status,

    student: deleted
      ? {
          studentId: s.studentId,
          name: s.name,
          photoURL: null,
        }
      : {
          ...student,
          photoURL,
        },

    project: p,

    certificate: {
      certificateId,
      certificateTitle,
      issueDate,
      status,
      revokedAt,
    },
  });
});

// PUBLIC PDF VERIFICATION AND DOWNLOAD

router.get("/verify/:certificateId/pdf", async (req, res) => {
  const c = await must(
    "certificates",
    req.params.certificateId
  );

  if (c.status !== "VALID") {
    throw fail(410, "This certificate has been revoked");
  }

  const pdf = await download(
    `certificates/${c.certificateId}.pdf`
  );

  res.set({
    "Content-Type": "application/pdf",
    "Cache-Control": "no-store",

    "Content-Disposition": `${
      req.query.download ? "attachment" : "inline"
    }; filename="${c.certificateId}.pdf"`,
  }).send(pdf);
});

// DASHBOARD

router.get("/dashboard", async (req, res) => {
  const [students, projects, certs] = await Promise.all([
    all("students"),
    all("projects"),
    all("certificates"),
  ]);

  const active = students.filter((s) => !s.deleted);

  res.json({
    students: active.length,
    projects: projects.length,
    certificates: certs.length,

    valid: certs.filter(
      (c) => c.status === "VALID"
    ).length,

    revoked: certs.filter(
      (c) => c.status === "REVOKED"
    ).length,

    recent: active
      .sort(
        (a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
      )
      .slice(0, 5),
  });
});

// GET ALL STUDENTS

router.get("/students", async (req, res) => {
  const [students, projects] = await Promise.all([
    all("students"),
    all("projects"),
  ]);

  const result = await Promise.all(
    students
      .filter((s) => !s.deleted)
      .map(async (s) => ({
        ...s,

        photoURL: await getPhotoURL(
          s.photoURL,
          s.studentId
        ),

        projectIds: projects
          .filter((p) => p.studentId === s.studentId)
          .map((p) => p.projectId),
      }))
  );

  res.json(result);
});

// CREATE STUDENT + PROJECT + CERTIFICATE

router.post("/students", photoUpload, async (req, res) => {
  const body = req.body;

  const existing = body.studentId
    ? await must("students", body.studentId)
    : null;

  const info = existing || readStudent(body);
  const projectInfo = readProject(body);

  const certInfo = pick(body, [
    "certificateTitle",
    "issueDate",
    "templateId",
  ]);

  need(certInfo, [
    "certificateTitle",
    "issueDate",
    "templateId",
  ]);

  if (
    !isDate(certInfo.issueDate) ||
    !["classic", "modern"].includes(certInfo.templateId)
  ) {
    throw fail(400, "Check the certificate details");
  }

  if (!existing && !req.file) {
    throw fail(400, "Photo is required");
  }

  const type = req.file
    ? checkPhoto(req.file)
    : null;

  if (!process.env.PUBLIC_APP_URL) {
    throw fail(500, "PUBLIC_APP_URL is not set");
  }

  const counter = db.collection("counters").doc("ids");

  const n = await db.runTransaction(async (t) => {
    const next =
      ((await t.get(counter)).data()?.last || 0) + 1;

    t.set(counter, { last: next });

    return next;
  });

  const year = new Date().getFullYear();
  const number = String(n).padStart(4, "0");

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const suffix = Array.from(
    { length: 4 },
    () => chars[randomInt(chars.length)]
  ).join("");

  const studentId =
    existing?.studentId || `STU-${year}-${number}`;

  const projectId = `PRJ-${year}-${number}`;

  const certificateId =
    `CERT-${year}-${number}-${suffix}`;

  const photoBuffer = req.file?.buffer;

  let student;

  if (existing) {
    student = {
      ...existing,
      deleted: false,
    };

    if (req.file) {
      student.photoURL = await upload(
        `photos/${studentId}`,
        req.file.buffer,
        type
      );
    }
  } else {
    student = {
      studentId,
      ...info,

      photoURL: await upload(
        `photos/${studentId}`,
        req.file.buffer,
        type
      ),

      createdAt: now(),
      deleted: false,
    };
  }

  const project = {
    projectId,
    studentId,
    ...projectInfo,
  };

  const certificate = {
    certificateId,
    studentId,
    projectId,
    ...certInfo,

    status: "VALID",
    revokedAt: null,
    emailStatus: "Not sent",

    qrVerificationURL:
      `${process.env.PUBLIC_APP_URL.replace(/\/$/, "")}/verify/${certificateId}`,
  };

  Object.assign(
    certificate,
    await buildPDF(
      certificate,
      student,
      project,
      photoBuffer
    )
  );

  const batch = db.batch();

  if (existing) {
    batch.set(
      db.collection("students").doc(studentId),
      student
    );
  } else {
    batch.create(
      db.collection("students").doc(studentId),
      student
    );
  }

  batch.create(
    db.collection("projects").doc(projectId),
    project
  );

  batch.create(
    db.collection("certificates").doc(certificateId),
    certificate
  );

  await batch.commit();

  res.status(201).json({
    studentId,
    projectId,
    certificateId,
    certificate,
  });
});

// GET SINGLE STUDENT

router.get("/students/:id", async (req, res) => {
  const student = await must(
    "students",
    req.params.id
  );

  const [projects, certificates] = await Promise.all([
    where("projects", "studentId", student.studentId),
    where("certificates", "studentId", student.studentId),
  ]);

  res.json({
    student: {
      ...student,

      photoURL: await getPhotoURL(
        student.photoURL,
        student.studentId
      ),
    },

    projects,
    certificates,
  });
});

// UPDATE STUDENT

router.put("/students/:id", photoUpload, async (req, res) => {
  const student = {
    ...await must("students", req.params.id),
    ...readStudent(req.body),
  };

  const project = {
    ...await must("projects", req.body.projectId),
    ...readProject(req.body),
  };

  if (project.studentId !== student.studentId) {
    throw fail(400, "Project belongs to another student");
  }

  if (req.file) {
    student.photoURL = await upload(
      `photos/${student.studentId}`,
      req.file.buffer,
      checkPhoto(req.file)
    );
  }

  await db.collection("students")
    .doc(student.studentId)
    .set(student);

  await db.collection("projects")
    .doc(project.projectId)
    .set(project);

  for (
    const c of await where(
      "certificates",
      "studentId",
      student.studentId
    )
  ) {
    if (c.status !== "VALID") continue;

    const p =
      c.projectId === project.projectId
        ? project
        : await get("projects", c.projectId);

    if (!p) continue;

    const generated = await buildPDF(
      c,
      student,
      p
    );

    await db.collection("certificates")
      .doc(c.certificateId)
      .update(generated);
  }

  res.json({
    studentId: student.studentId,
  });
});

// DELETE STUDENT (SOFT DELETE)

router.delete("/students/:id", async (req, res) => {
  const s = await must(
    "students",
    req.params.id
  );

  const batch = db.batch();

  batch.update(
    db.collection("students").doc(s.studentId),
    { deleted: true }
  );

  for (
    const c of await where(
      "certificates",
      "studentId",
      s.studentId
    )
  ) {
    if (c.status === "VALID") {
      batch.update(
        db.collection("certificates").doc(c.certificateId),
        {
          status: "REVOKED",
          revokedAt: now(),
        }
      );
    }
  }

  await batch.commit();

  res.json({ ok: true });
});

// GET PROJECT

router.get("/projects/:id", async (req, res) => {
  res.json(
    await must("projects", req.params.id)
  );
});

// GET CERTIFICATE

router.get("/certificates/:id", async (req, res) => {
  res.json(
    await must("certificates", req.params.id)
  );
});

// SEND CERTIFICATE EMAIL

router.post("/certificates/:id/send", async (req, res) => {
  const c = await must(
    "certificates",
    req.params.id
  );

  if (c.status !== "VALID") {
    throw fail(
      400,
      "Revoked certificates cannot be sent"
    );
  }

  const s = await must(
    "students",
    c.studentId
  );

  const record = async (deliveryStatus) => {
    await db.collection("email_logs").add({
      studentId: s.studentId,
      certificateId: c.certificateId,
      recipientEmail: s.email,
      sentAt: now(),
      deliveryStatus,
    });

    await db.collection("certificates")
      .doc(c.certificateId)
      .update({
        emailStatus: deliveryStatus,
      });
  };

  try {
    let pdf;

    try {
      pdf = await download(
        `certificates/${c.certificateId}.pdf`
      );
    } catch (storageError) {
      console.warn(
        "Stored PDF missing; regenerating:",
        storageError.message
      );

      const project = await must(
        "projects",
        c.projectId
      );

      const generated = await buildPDF(
        c,
        s,
        project
      );

      await db.collection("certificates")
        .doc(c.certificateId)
        .update(generated);

      pdf = await download(
        `certificates/${c.certificateId}.pdf`
      );
    }

    const qr = await makeQR(
      c.qrVerificationURL
    );

    await sendCertificate(
      s,
      c,
      pdf,
      qr
    );

  } catch (err) {
    console.error(
      "Certificate email error:",
      err
    );

    try {
      await record("Failed");
    } catch (logError) {
      console.error(
        "Could not record failed email status:",
        logError
      );
    }

    throw fail(
      502,
      `Email failed: ${err.message}`
    );
  }

  await record("Sent");

  res.json({ ok: true });
});

// REVOKE CERTIFICATE

router.post("/certificates/:id/revoke", async (req, res) => {
  const c = await must(
    "certificates",
    req.params.id
  );

  if (c.status === "VALID") {
    await db.collection("certificates")
      .doc(c.certificateId)
      .update({
        status: "REVOKED",
        revokedAt: now(),
      });
  }

  res.json({ ok: true });
});

export default router;
