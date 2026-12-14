
const chat = document.getElementById("assistant-chat");
const form = document.getElementById("assistant-form");
const input = document.getElementById("assistant-input");
const sendButton = document.getElementById("assistant-send");
const micButton = document.getElementById("assistant-mic");
const status = document.getElementById("assistant-status");

const API_URL = "http://127.0.0.1:3000";

function addMessage(sender, message) {
    const paragraph = document.createElement("p");
    paragraph.textContent = `${sender}: ${message}`;
    chat.appendChild(paragraph);
    chat.scrollTop = chat.scrollHeight;
}

function speak(text) {
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utterance);
}

async function sendMessage(message) {
    if (!message.trim()) return;

    addMessage("You", message);
    input.value = "";
    sendButton.disabled = true;
    status.textContent = "Dash is thinking...";

    try {
        const response = await fetch(`${API_URL}/api/assistant/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ message })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Assistant request failed.");
        }

        addMessage("Dash", data.reply);
        speak(data.reply);
        status.textContent = "Ready";

    } catch (error) {
        console.error(error);
        status.textContent = "Error connecting to Dash.";
        addMessage("System", error.message);

    } finally {
        sendButton.disabled = false;
        input.focus();
    }
}

form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(input.value);
});
