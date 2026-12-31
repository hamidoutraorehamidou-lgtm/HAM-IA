
const form = document.getElementById("chatForm");
const promptBox = document.getElementById("prompt");
const conversation = document.getElementById("conversation");
const intro = document.getElementById("intro");
const send = document.getElementById("send");
const fileInput = document.getElementById("fileInput");
const fileName = document.getElementById("fileName");

const history = [];

// Afficher les messages
function addMessage(role, text) {
  const el = document.createElement("div");
  el.className = `message ${role}`;
  el.textContent = text;
  conversation.appendChild(el);
  el.scrollIntoView({ behavior: "smooth", block: "end" });
  return el;
}

// Afficher les fichiers sélectionnés
fileInput.addEventListener("change", () => {
  const files = Array.from(fileInput.files || []);

  fileName.textContent = files.length
    ? files.map(file => file.name).join(", ")
    : "Aucun fichier sélectionné";
});

// Exemples de demandes
document.querySelectorAll(".example").forEach(btn => {
  btn.addEventListener("click", () => {
    promptBox.value = btn.textContent;
    promptBox.focus();
  });
});

// Envoyer une demande et ses fichiers
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const text = promptBox.value.trim();
  const files = Array.from(fileInput.files || []);

  if ((!text && !files.length) || send.disabled) return;

  intro.style.display = "none";

  const displayText = files.length
    ? text + "\nFichiers joints : " + files.map(f => f.name).join(", ")
    : text;

  addMessage("user", displayText);

  promptBox.value = "";
  send.disabled = true;
  send.textContent = "Réflexion…";

  const waiting = addMessage(
    "assistant",
    "HAM AI prépare une réponse…"
  );

  try {
    let fileContents = "";

    // Envoyer les fichiers au serveur
    if (files.length > 0) {
      const formData = new FormData();

      files.forEach(file => {
        formData.append("files", file);
      });

      const uploadResponse = await fetch("/api/upload", {
        method: "POST",
        body: formData
      });

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(uploadData.error || "Erreur lors de l'envoi des fichiers.");
      }

      fileContents = uploadData.files.map(file => {
        return (
          "\n\n--- FICHIER : " + file.name + " ---\n" +
          file.content +
          "\n--- FIN DU FICHIER ---"
        );
      }).join("\n");
    }

    // Ajouter le contenu des fichiers à la demande
    const completeMessage =
      text +
      (fileContents
        ? "\n\nAnalyse les fichiers suivants :\n" + fileContents
        : "");

    history.push({
      role: "user",
      content: completeMessage
    });

    // Envoyer la demande à Gemini
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Une erreur est survenue.");
    }

    waiting.textContent = data.answer;

    history.push({
      role: "assistant",
      content: data.answer
    });

    // Réinitialiser les fichiers après succès
    fileInput.value = "";
    fileName.textContent = "Aucun fichier sélectionné";

  } catch (error) {
    waiting.textContent =
      "Impossible de répondre : " + error.message;

    if (history.length && history[history.length - 1].role === "user") {
      history.pop();
    }

  } finally {
    send.disabled = false;
    send.innerHTML = 'Envoyer <b>↑</b>';
    promptBox.focus();
  }
});
