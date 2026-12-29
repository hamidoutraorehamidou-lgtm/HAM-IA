require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: "HAM AI n'est pas encore connecté à son moteur IA. Ajoute ta clé Gemini dans le fichier .env."
      });
    }

    const messages = Array.isArray(req.body.messages) ? req.body.messages : [];
    if (!messages.length) return res.status(400).json({ error: "Écris une demande avant d'envoyer." });

    const contents = messages.slice(-16).map(m => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content || "").slice(0, 12000) }]
    }));

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Tu es HAM AI, un assistant développeur expert qui répond en français. Aide à programmer, génère du code complet et utilisable, explique où placer les fichiers et signale les hypothèses. Quand l'utilisateur demande un projet, structure la réponse par fichiers avec des blocs de code. N'affirme jamais avoir exécuté ou testé du code si ce n'est pas le cas. Si une demande est dangereuse, illégale ou nuisible, refuse l'aide dangereuse et propose une alternative sûre."
            }]
          },
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 8192 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Le moteur IA a rencontré une erreur."
      });
    }

    const answer = data?.candidates?.[0]?.content?.parts
      ?.map(p => p.text || "").join("\n").trim();

    if (!answer) return res.status(502).json({ error: "L'IA n'a pas renvoyé de réponse. Réessaie." });
    res.json({ answer });
  } catch (err) {
    res.status(500).json({ error: "Impossible de contacter HAM AI pour le moment." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`HAM AI est lancé sur le port ${port}`));
