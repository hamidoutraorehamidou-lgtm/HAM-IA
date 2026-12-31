
require("dotenv").config();

const express = require("express");
const path = require("path");
const multer = require("multer");

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

// Configuration de la réception des fichiers
const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 5
  },
  fileFilter: (req, file, cb) => {
    const allowed = [
      ".js", ".ts", ".html", ".css", ".json",
      ".py", ".java", ".c", ".cpp", ".swift",
      ".txt", ".md"
    ];

    const ext = path.extname(file.originalname).toLowerCase();

    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Ce type de fichier n'est pas encore accepté."));
    }
  }
});

// Réception et lecture des fichiers
app.post("/api/upload", (req, res) => {
  upload.array("files", 5)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        error: "Aucun fichier reçu."
      });
    }

    const files = req.files.map(file => ({
      name: file.originalname,
      content: file.buffer.toString("utf8")
    }));

    res.json({
      message: "Fichiers reçus avec succès.",
      files
    });
  });
});

// Conversation avec Gemini
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: "HAM AI n'est pas encore connecté à Gemini."
      });
    }

    const messages = Array.isArray(req.body.messages)
      ? req.body.messages
      : [];

    if (!messages.length) {
      return res.status(400).json({
        error: "Écris une demande avant d'envoyer."
      });
    }

    const contents = messages.slice(-16).map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{
        text: String(m.content || "").slice(0, 12000)
      }]
    }));

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `Tu es HAM AI, un ingénieur logiciel expert qui répond en français.
Tu sais créer des sites web, applications et logiciels.
Tu maîtrises HTML, CSS, JavaScript, Python, Swift et les autres langages.
Tu peux analyser, corriger et améliorer les fichiers de code fournis.
Quand tu modifies un projet, donne le code complet et organise-le fichier par fichier.
Explique les étapes d'installation et de compilation.
Pour les projets iOS, vérifie les compatibilités et explique les limites.
Ne prétends jamais avoir testé un code si ce n'est pas le cas.
Ne garantis jamais une compatibilité sans vérification.`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 8192
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Erreur du moteur IA."
      });
    }

    const answer = data?.candidates?.[0]?.content?.parts
      ?.map(p => p.text || "")
      .join("\n")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "L'IA n'a pas renvoyé de réponse."
      });
    }

    res.json({ answer });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: "Impossible de contacter HAM AI."
    });
  }
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`HAM AI est lancé sur le port ${port}`);
});
