const chat = document.getElementById("assistant-chat");
const form = document.getElementById("assistant-form");
const input = document.getElementById("assistant-input");
const sendButton = document.getElementById("assistant-send");
const micButton = document.getElementById("assistant-mic");
const status = document.getElementById("assistant-status");

const API_URL = "http://127.0.0.1:3000";

let mediaRecorder = null;
let audioChunks = [];
let microphoneStream = null;

function addMessage(sender, message) {
    const paragraph = document.createElement("p");
    paragraph.textContent = `${sender}: ${message}`;
    chat.appendChild(paragraph);
    chat.scrollTop = chat.scrollHeight;
}

async function speak(text) {
    try {
        const response = await fetch(`${API_URL}/api/assistant/speak`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ text })
        });

        if (!response.ok) {
            throw new Error("Piper speech generation failed.");
        }

        const audioBlob = await response.blob();
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);

        audio.onended = () => URL.revokeObjectURL(audioUrl);
        audio.onerror = () => URL.revokeObjectURL(audioUrl);

        await audio.play();

    } catch (error) {
        console.error("Dash speech error:", error);
        status.textContent = "Speech playback failed.";
    }
}

async function sendMessage(message) {
    if (!message.trim()) return;

    addMessage("You", message);
    input.value = "";
    sendButton.disabled = true;
    micButton.disabled = true;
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
        await speak(data.reply);
        status.textContent = "Ready";

    } catch (error) {
        console.error(error);
        status.textContent = "Error connecting to Dash.";
        addMessage("System", error.message);

    } finally {
        sendButton.disabled = false;
        micButton.disabled = false;
        input.focus();
    }
}

async function sendVoice(audioBlob) {
    status.textContent = "Transcribing your voice...";

    try {
        const reader = new FileReader();

        const audioBase64 = await new Promise((resolve, reject) => {
            reader.onloadend = () => {
                const result = reader.result;
                resolve(result.split(",")[1]);
            };

            reader.onerror = reject;
            reader.readAsDataURL(audioBlob);
        });

        const response = await fetch(`${API_URL}/api/assistant/voice`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                audio: audioBase64,
                mimeType: audioBlob.type
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Voice request failed.");
        }

        if (data.transcript) {
            addMessage("You", data.transcript);
        }

        if (data.reply) {
            addMessage("Dash", data.reply);
            await speak(data.reply);
        }

        status.textContent = "Ready";

    } catch (error) {
        console.error(error);
        status.textContent = "Voice error.";
        addMessage("System", error.message);

    } finally {
        sendButton.disabled = false;
        micButton.disabled = false;
    }
}

async function startRecording() {
    try {
        microphoneStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        audioChunks = [];

        let options = {};

        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
            options.mimeType = "audio/webm;codecs=opus";
        }

        mediaRecorder = new MediaRecorder(microphoneStream, options);

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunks, {
                type: mediaRecorder.mimeType
            });

            microphoneStream.getTracks().forEach(track => track.stop());
            microphoneStream = null;

            if (audioBlob.size === 0) {
                status.textContent = "No audio recorded.";
                sendButton.disabled = false;
                micButton.disabled = false;
                return;
            }

            await sendVoice(audioBlob);
        };

        mediaRecorder.start();

        micButton.textContent = "Stop";
        sendButton.disabled = true;
        status.textContent = "Recording...";

    } catch (error) {
        console.error(error);
        status.textContent = "Microphone access failed.";
        addMessage("System", error.message);

        if (microphoneStream) {
            microphoneStream.getTracks().forEach(track => track.stop());
            microphoneStream = null;
        }

        sendButton.disabled = false;
        micButton.disabled = false;
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        micButton.textContent = "Speak";
        status.textContent = "Processing recording...";
    }
}

micButton.addEventListener("click", () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        stopRecording();
    } else {
        startRecording();
    }
});

form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(input.value);
});