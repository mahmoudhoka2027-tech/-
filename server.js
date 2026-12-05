const express = require("express");
const session = require("express-session");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "stickers.json");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, "[]");

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "mahmoudyhiaa1";
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || "replace-this-session-secret-before-public-launch",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 }
}));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname, "public")));

function readStickers() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch { return []; }
}
function writeStickers(items) {
  fs.writeFileSync(DB_FILE, JSON.stringify(items, null, 2));
}
function ownerOnly(req, res, next) {
  if (req.session && req.session.isOwner) return next();
  return res.status(401).json({ error: "سجّل دخول المالك أولاً" });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 10) || ".png";
    cb(null, Date.now() + "-" + Math.random().toString(36).slice(2, 9) + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) return cb(new Error("ارفع صورة فقط"));
    cb(null, true);
  }
});

app.get("/api/stickers", (_req, res) => res.json(readStickers()));
app.post("/api/login", (req, res) => {
  if (!req.body || req.body.password !== ADMIN_PASSWORD) return res.status(403).json({ error: "كلمة المرور غير صحيحة" });
  req.session.isOwner = true;
  res.json({ ok: true });
});
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", (req, res) => res.json({ isOwner: !!(req.session && req.session.isOwner) }));

app.post("/api/stickers", ownerOnly, upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "اختار صورة أولاً" });
  const items = readStickers();
  const sticker = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: (req.body.name || "").trim().slice(0, 70) || "استيكر جديد",
    image: "/uploads/" + req.file.filename,
    createdAt: new Date().toISOString()
  };
  items.unshift(sticker);
  writeStickers(items);
  res.json(sticker);
});
app.delete("/api/stickers/:id", ownerOnly, (req, res) => {
  const items = readStickers();
  const item = items.find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: "الاستيكر غير موجود" });
  const filename = path.basename(item.image || "");
  if (filename) { try { fs.unlinkSync(path.join(UPLOAD_DIR, filename)); } catch {} }
  writeStickers(items.filter(x => x.id !== req.params.id));
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => res.status(400).json({ error: err.message || "حصل خطأ" }));
app.listen(PORT, () => console.log("Hasib Lta3raf running on " + PORT));
