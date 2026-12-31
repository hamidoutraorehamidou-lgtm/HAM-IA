
require("dotenv").config();

const express = require("express");
const path = require("path");
const multer = require("multer");
const yauzl = require("yauzl");

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

// Réception des fichiers
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 40 * 1024 * 1024,
    files: 5
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    const allowed = [
      ".js", ".ts", ".html", ".css", ".json",
      ".py", ".java", ".c", ".cpp", ".swift",
      ".txt", ".md", ".ipa"
    ];

    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Format de fichier non accepté."));
    }
  }
});

// Examiner la structure d'un fichier IPA
function inspectIPA(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(
      buffer,
      {
        lazyEntries: true,
        validateEntrySizes: true,
        strictFileNames: true
      },
      (err, zip) => {
        if (err) return reject(err);

        const entries = [];
        let count = 0;

        zip.on("error", reject);

        zip.on("entry", entry => {
          count++;

          if (count > 5000) {
            zip.close();
            return reject(new Error("Archive trop complexe."));
          }

          if (entries.length < 200) {
            entries.push(entry.fileName);
          }

          zip.readEntry();
        });

        zip.on("end", () => {
          resolve({
            totalFiles: count,
            files: entries,
            hasPayload: entries.some(name =>
              name.startsWith("Payload/") &&
              name.endsWith(".app/")
            ),
            infoPlist: entries.find(name =>
              /^Payload\/[^/]+\.app\/Info\.plist$/.test(name)
            ) || null
          });
        });

        zip.readEntry();
      }
    );
  });
}

// Réception et analyse des fichiers
app.post("/api/upload", (req, res) => {
  upload.array("files", 5)(req, res, async err => {
    if (err) {
      return res.status(400).json({
        error: err.message
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        error: "Aucun fichier reçu."
      });
    }

    try {
      const files = [];

      for (const file of req.files) {
        const ext = path.extname(file.originalname).toLowerCase();

        if (ext === ".ipa") {
          const info = await inspectIPA(file.buffer);

          files.push({
            name: file.originalname,
            content:
              "FICHIER IPA : " + file.originalname +
              "\nTaille : " + file.size + " octets" +
              "\nNombre d'éléments dans l'archive : " + info.totalFiles +
              "\nStructure Payload détectée : " + info.hasPayload +
              "\nFichier Info.plist : " + (info.infoPlist || "Non trouvé") +
              "\nContenu de l'archive :\n" + info.files.join("\n") +
              "\n\nAnalyse cette structure IPA et explique ce que tu peux en déduire."
          });
        } else {
          files.push({
            name: file.originalname,
            content: file.buffer.toString("utf8")
          });
        }
      }

      res.json({
        message: "Fichiers reçus avec succès.",
        files
      });

    } catch (error) {
      console.error(error);

      res.status(400).json({
        error: "Impossible de lire cette archive IPA. Vérifie que le fichier est valide."
      });
    }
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
Tu peux examiner les informations structurelles d'une archive IPA.
Distingue toujours les informations réellement disponibles des suppositions.
Ne prétends pas avoir extrait ou analysé le contenu interne d'un IPA si tu n'as reçu que sa liste de fichiers.
Quand tu modifies un projet, donne le code complet et organise-le fichier par fichier.
Explique les étapes d'installation et de compilation.
Ne prétends jamais avoir testé un code si ce n'est pas le cas.`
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
