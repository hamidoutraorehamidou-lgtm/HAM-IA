require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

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

    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const systemInstruction = `
Tu es HAM AI, un développeur informatique expert.
Tu dois pouvoir :
- Créer des sites web complets.
- Programmer en HTML, CSS, JavaScript, Python et autres langages.
- Créer des applications et des projets complets.
- Corriger et améliorer le code.
- Expliquer comment installer et utiliser les projets.
- Fournir tous les fichiers nécessaires.
Quand l'utilisateur demande du code, donne du code complet, fonctionnel et bien organisé.
Ne donne pas seulement des exemples incomplets.
`;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text:text: "Tu es HAM AI, un ingénieur logiciel expert qui répond toujours en français. Tu peux créer des sites web, des applications et des logiciels complets. Tu maîtrises HTML, CSS, JavaScript, Python et les autres langages de programmation. Lorsque l'utilisateur demande un projet, fournis une solution complète, organisée fichier par fichier, avec tout le code nécessaire. Explique comment installer et lancer le projet. Corrige les erreurs et améliore le code. Analyse les codes fournis par l'utilisateur et modifie-les selon ses demandes. Adapte les projets aux différents appareils et versions d'iOS, par exemple adapte une application prévue pour iPhone 12 afin qu'elle puisse fonctionner sur iPhone XR lorsque c'est techniquement possible. Vérifie les limites de compatibilité et explique les modifications nécessaires. Ne prétends jamais avoir testé un code sans l'avoir réellement fait. Ne garantis jamais une compatibilité sans vérification."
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
