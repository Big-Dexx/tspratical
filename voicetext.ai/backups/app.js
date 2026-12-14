
const $ = (id) => document.getElementById(id);

const tabs = document.querySelectorAll(".tab");
const livePanel = $("live");
const uploadPanel = $("upload");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");

    const showLive = tab.dataset.tab === "live";
    livePanel.classList.toggle("hidden", !showLive);
    uploadPanel.classList.toggle("hidden", showLive);
  });
});

function updateWordCount() {
  const text = $("liveTranscript").textContent.trim();
  $("wordCount").textContent = text ? text.split(/\s+/).length : 0;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    alert("Transcript copied!");
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
    alert("Transcript copied!");
  }
}

// Live microphone transcription uses the browser's speech recognition.
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let isRecording = false;
let finalTranscript = "";

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

  recognition.onstart = () => {
    isRecording = true;
    $("startBtn").classList.add("recording");
    $("startBtn").textContent = "⏹️";
    $("stopBtn").disabled = false;
    $("liveStatus").textContent = "Listening… speak now";
  };

  recognition.onresult = (event) => {
    let interim = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const phrase = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += phrase + " ";
      } else {
        interim += phrase;
      }
    }

    $("liveTranscript").textContent =
      (finalTranscript + interim).trim() || "Listening…";
    updateWordCount();
  };

  recognition.onerror = (event) => {
    $("liveStatus").textContent =
      event.error === "not-allowed"
        ? "Microphone permission was denied."
        : `Speech recognition issue: ${event.error}`;
  };

  recognition.onend = () => {
    isRecording = false;
    $("startBtn").classList.remove("recording");
    $("startBtn").textContent = "🎙️";
    $("stopBtn").disabled = true;
    if ($("liveStatus").textContent === "Listening… speak now") {
      $("liveStatus").textContent = "Recording stopped";
    }
  };
} else {
  $("liveStatus").textContent =
    "Live recognition is not supported here. Try Chrome or Edge.";
  $("startBtn").disabled = true;
}

$("startBtn").addEventListener("click", () => {
  if (!recognition || isRecording) return;

  try {
    finalTranscript = "";
    $("liveTranscript").textContent = "";
    updateWordCount();
    recognition.start();
  } catch (error) {
    $("liveStatus").textContent = "Could not start the microphone. Try again.";
  }
});

$("stopBtn").addEventListener("click", () => {
  if (recognition && isRecording) recognition.stop();
});

$("clearLiveBtn").addEventListener("click", () => {
  if (recognition && isRecording) recognition.stop();
  finalTranscript = "";
  $("liveTranscript").textContent = "";
  $("liveStatus").textContent = "Ready when you are";
  updateWordCount();
});

$("liveTranscript").addEventListener("input", updateWordCount);

// Audio upload and server transcription.
let selectedFile = null;

const audioInput = $("audioFile");
const dropzone = $("dropzone");
const transcribeBtn = $("transcribeBtn");

function chooseFile(file) {
  if (!file) return;

  if (file.size > 100 * 1024 * 1024) {
    $("uploadError").textContent = "That file is larger than 100 MB.";
    return;
  }

  selectedFile = file;
  $("fileName").textContent = file.name;
  $("uploadError").textContent = "";
  $("uploadStatus").textContent = "";
  $("resultArea").classList.add("hidden");
  transcribeBtn.disabled = false;
}

audioInput.addEventListener("change", () => {
  chooseFile(audioInput.files[0]);
});

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragover");
  });
});

dropzone.addEventListener("drop", (event) => {
  chooseFile(event.dataTransfer.files[0]);
});

transcribeBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  const formData = new FormData();
  formData.append("audio", selectedFile);
  formData.append("language", $("language").value);

  transcribeBtn.disabled = true;
  $("uploadError").textContent = "";
  $("uploadStatus").textContent = "Transcribing… this may take a while.";
  $("resultArea").classList.add("hidden");

  try {
    const response = await fetch("/api/transcribe", {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Transcription failed.");
    }

    $("uploadTranscript").textContent = data.text || "(No speech detected.)";
    const seconds = Math.round(data.duration || 0);
    $("resultInfo").textContent =
      `Detected language: ${data.language || "unknown"} · Audio duration: ${seconds}s`;

    $("resultArea").classList.remove("hidden");
    $("uploadStatus").textContent = "Transcription complete!";
  } catch (error) {
    $("uploadError").textContent = error.message;
    $("uploadStatus").textContent = "";
  } finally {
    transcribeBtn.disabled = !selectedFile;
  }
});

$("copyBtn").addEventListener("click", () => {
  copyText($("uploadTranscript").textContent);
});

$("copyLiveBtn").addEventListener("click", () => {
  const text = $("liveTranscript").textContent.trim();
  if (!text || text === "Your live transcript will appear here…") {
    alert("There is no live transcript to copy yet.");
    return;
  }
  copyText(text);
});

$("downloadLiveBtn").addEventListener("click", () => {
  const text = $("liveTranscript").textContent.trim();
  if (!text || text === "Your live transcript will appear here…") {
    alert("There is no live transcript to download yet.");
    return;
  }

  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "live-transcript.txt";
  link.click();
  URL.revokeObjectURL(url);
});

$("downloadBtn").addEventListener("click", () => {
  const blob = new Blob(
    [$("uploadTranscript").textContent],
    { type: "text/plain;charset=utf-8" }
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "transcript.txt";
  link.click();
  URL.revokeObjectURL(url);
});

updateWordCount();
