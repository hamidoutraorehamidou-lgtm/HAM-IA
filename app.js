const form = document.getElementById("chatForm");
const promptBox = document.getElementById("prompt");
const conversation = document.getElementById("conversation");
const intro = document.getElementById("intro");
const send = document.getElementById("send");
const history = [];

function addMessage(role, text) {
  const el = document.createElement("div");
  el.className = `message ${role}`;
  el.textContent = text;
  conversation.appendChild(el);
  el.scrollIntoView({ behavior: "smooth", block: "end" });
  return el;
}

document.querySelectorAll(".example").forEach(btn => {
  btn.addEventListener("click", () => {
    promptBox.value = btn.textContent;
    promptBox.focus();
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = promptBox.value.trim();
  if (!text || send.disabled) return;
  intro.style.display = "none";
  history.push({ role: "user", content: text });
  addMessage("user", text);
  promptBox.value = "";
  send.disabled = true;
  send.textContent = "Réflexion…";
  const waiting = addMessage("assistant", "HAM AI prépare une réponse…");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
    waiting.textContent = data.answer;
    history.push({ role: "assistant", content: data.answer });
  } catch (error) {
    waiting.textContent = "Impossible de répondre : " + error.message;
  } finally {
    send.disabled = false;
    send.innerHTML = 'Envoyer <b>↑</b>';
    promptBox.focus();
  }
});
