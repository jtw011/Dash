
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const OLLAMA_URL = "http://127.0.0.1:11434/api/chat";
const MODEL = "qwen2.5:3b";

const WHISPER_PATH = path.join(
    os.homedir(),
    "whisper.cpp/build/bin/whisper-cli"
);

const WHISPER_MODEL = path.join(
    os.homedir(),
    "whisper.cpp/models/ggml-base.en.bin"
);

const PIPER_PYTHON = path.join(
    os.homedir(),
    "piper-tts/.venv/bin/python"
);

const PIPER_VOICE_DIR = path.join(
    os.homedir(),
    "piper-tts/voices"
);


async function chatWithAssistant(message) {
    if (!message || typeof message !== "string") {
        throw new Error("A message is required.");
    }

    const response = await fetch(OLLAMA_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: MODEL,
            stream: false,
            messages: [
                {
                    role: "system",
                    content: "You are Dash, a helpful personal desktop assistant. Give clear, concise, practical answers."
                },
                {
                    role: "user",
                    content: message
                }
            ]
        }),
        signal: AbortSignal.timeout(120000)
    });

    if (!response.ok) {
        throw new Error(`Ollama returned HTTP ${response.status}`);
    }

    const data = await response.json();

    return data.message?.content || "I couldn't generate a response.";
}

async function transcribeAudio(audioBase64, mimeType = "audio/webm") {
    if (!audioBase64 || typeof audioBase64 !== "string") {
        throw new Error("Audio data is required.");
    }

    // Remove a data URL prefix if the browser included one.
    const base64 = audioBase64.replace(/^data:.*?;base64,/, "");

    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
        throw new Error("Invalid audio data.");
    }

    const audioBuffer = Buffer.from(base64, "base64");

    if (audioBuffer.length === 0 || audioBuffer.length > 10 * 1024 * 1024) {
        throw new Error("Audio must be smaller than 10 MB.");
    }

    const extensions = {
        "audio/webm": ".webm",
        "audio/ogg": ".ogg",
        "audio/mp4": ".mp4",
        "audio/wav": ".wav",
        "audio/mpeg": ".mp3"
    };

    const extension = extensions[mimeType] || ".webm";
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "dash-audio-"));

    const inputPath = path.join(tempDir, `recording${extension}`);
    const wavPath = path.join(tempDir, "recording.wav");

    try {
        await fs.writeFile(inputPath, audioBuffer);

        await execFileAsync("ffmpeg", [
            "-y",
            "-i", inputPath,
            "-ar", "16000",
            "-ac", "1",
            "-c:a", "pcm_s16le",
            wavPath
        ], {
            timeout: 30000,
            maxBuffer: 5 * 1024 * 1024
        });

        const result = await execFileAsync(WHISPER_PATH, [
            "-m", WHISPER_MODEL,
            "-f", wavPath,
            "-nt",
            "-np"
        ], {
            timeout: 120000,
            maxBuffer: 10 * 1024 * 1024
        });

        return result.stdout.trim();

    } finally {
        await fs.rm(tempDir, {
            recursive: true,
            force: true
        });
    }
}

async function synthesizeSpeech(text) {
    if (!text || typeof text !== "string") {
        throw new Error("Text is required for speech.");
    }

    if (text.length > 5000) {
        throw new Error("Speech text is too long.");
    }

    const tempDir = await fs.mkdtemp(
        path.join(os.tmpdir(), "dash-speech-")
    );

    const outputPath = path.join(tempDir, "speech.wav");

    try {
        await execFileAsync(PIPER_PYTHON, [
            "-m",
            "piper",
            "-m",
            "en_US-lessac-medium",
            "-f",
            outputPath,
            "--data-dir",
            PIPER_VOICE_DIR,
            "--",
            text
        ], {
            timeout: 120000,
            maxBuffer: 5 * 1024 * 1024
        });

        return await fs.readFile(outputPath);

    } finally {
        await fs.rm(tempDir, {
            recursive: true,
            force: true
        });
    }
}

async function handleVoiceAssistant(audioBase64, mimeType) {
    const transcript = await transcribeAudio(audioBase64, mimeType);

    if (!transcript) {
        return {
            transcript: "",
            reply: "I didn't catch that. Could you try again?"
        };
    }

    const reply = await chatWithAssistant(transcript);

    return {
        transcript,
        reply
    };
}

module.exports = {
    chatWithAssistant,
    transcribeAudio,
    handleVoiceAssistant,
    synthesizeSpeech
};
