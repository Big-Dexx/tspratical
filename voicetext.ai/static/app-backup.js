
const $ = (id) => document.getElementById(id);

// Tabs
const tabs = document.querySelectorAll(".tab");
const panels = {
  live: $("live"),
  upload: $("upload"),
  history: $("history")
};

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((item) => item.classList.remove("active"));
    tab.classList.add("active");

    Object.entries(panels).forEach(([name, panel]) => {
      panel.classList.toggle("hidden", name !== tab.dataset.tab);
    });

    if (tab.dataset.tab === "history") renderHistory();
  });
});

// Word count
function updateWordCount() {
  const text = $("liveTranscript").textContent.trim();
  $("wordCount").textContent = text ? text.split(/\s+/).length : 0;
}

// Copy text
async function copyText(text) {
  if (!text.trim()) {
    alert("No transcript to copy yet.");
    return;
  }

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

// Download text
function downloadText(text, filename) {
  if (!text.trim()) {
    alert("No transcript to download yet.");
    return;
  }

  const blob = new Blob([text], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getTranscript(elementId) {
  const element = $(elementId);
  return element ? element.innerText.trim() : "";
}

// Transcript history
const HISTORY_KEY = "voicetext_ai_history";

function readHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveToHistory(text, source) {
  text = text.trim();

  if (
    !text ||
    text === "Your live transcript will appear here…" ||
    text === "Listening…"
  ) {
    alert("No transcript to save yet.");
    return;
  }

  const history = readHistory();

  history.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text,
    source,
    date: new Date().toISOString()
  });

  try {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(history.slice(0, 100))
    );

    renderHistory();
    alert("Transcript saved to history!");
  } catch {
    alert("Could not save history. Your browser storage may be full.");
  }
}

function renderHistory() {
  const list = $("historyList");
  const empty = $("historyEmpty");

  list.replaceChildren();

  const history = readHistory();
  empty.classList.toggle("hidden", history.length > 0);

  history.forEach((item) => {
    const card = document.createElement("article");
    card.className = "history-card";

    const heading = document.createElement("div");
    heading.className = "history-heading";

    const title = document.createElement("strong");
    title.textContent =
      item.source === "live"
        ? "Live transcript"
        : "Uploaded audio transcript";

    const date = document.createElement("span");
    date.className = "muted";

    const parsedDate = new Date(item.date);
    date.textContent = Number.isNaN(parsedDate.getTime())
      ? ""
      : parsedDate.toLocaleString();

    heading.append(title, date);

    const preview = document.createElement("p");
    preview.className = "history-preview";
    preview.textContent =
      item.text.length > 220
        ? item.text.slice(0, 220) + "…"
        : item.text;

    const actions = document.createElement("div");
    actions.className = "actions";

    const openBtn = document.createElement("button");
    openBtn.className = "button secondary";
    openBtn.textContent = "Open";

    openBtn.addEventListener("click", () => {
      $("historyTranscript").textContent = item.text;
      $("historyDetail").classList.remove("hidden");
      $("historyDetailTitle").textContent = title.textContent;

      $("historyDetail").scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    });

    const copyBtn = document.createElement("button");
    copyBtn.className = "button secondary";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", () => copyText(item.text));

    const downloadBtn = document.createElement("button");
    downloadBtn.className = "button secondary";
    downloadBtn.textContent = "Download";

    downloadBtn.addEventListener("click", () => {
      downloadText(item.text, "voicetext-transcript.txt");
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "button secondary";
    deleteBtn.textContent = "Delete";

    deleteBtn.addEventListener("click", () => {
      if (!confirm("Delete this saved transcript?")) return;

      const remaining = readHistory().filter(
        (entry) => entry.id !== item.id
      );

      localStorage.setItem(HISTORY_KEY, JSON.stringify(remaining));
      renderHistory();
      $("historyDetail").classList.add("hidden");
    });

    actions.append(openBtn, copyBtn, downloadBtn, deleteBtn);
    card.append(heading, preview, actions);
    list.append(card);
  });
}

// Live microphone transcription
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let isRecording = false;
let recordingSeconds = 0;
let recordingTimer = null;
let recordingStartedAt = 0;
let finalTranscript = "";

function formatTime(totalSeconds) {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${minutes}:${seconds}`;
}

function updateRecordingTimer() {
  if (!recordingStartedAt || !isRecording) return;

  recordingSeconds = Math.floor(
    (Date.now() - recordingStartedAt) / 1000
  );

  $("liveStatus").textContent =
    `🔴 Recording ${formatTime(recordingSeconds)} — speak now`;
}


function resetRecordingUI(message) {
  isRecording = false;

  clearInterval(recordingTimer);
  recordingTimer = null;

  if (recordingStartedAt) {
    recordingSeconds = Math.floor(
      (Date.now() - recordingStartedAt) / 1000
    );
  }

  recordingStartedAt = 0;

  const startBtn = $("startBtn");
  const stopBtn = $("stopBtn");
  const animation = $("recordingAnimation");

  if (startBtn) {
    startBtn.classList.remove("recording");
    startBtn.textContent = "🎙️";
    startBtn.disabled = false;
  }

  if (stopBtn) {
    stopBtn.disabled = true;
  }

  if (animation) {
    animation.classList.add("hidden");
  }

  if ($("liveStatus") && message) {
    $("liveStatus").textContent = message;
  }
}


if (SpeechRecognition) {
  function resetRecordingUI(message) {
  isRecording = false;

  if (recordingTimer !== null) {
    clearInterval(recordingTimer);
    recordingTimer = null;
  }

  const elapsed = recordingStartedAt
    ? Math.floor((Date.now() - recordingStartedAt) / 1000)
    : recordingSeconds;

  recordingSeconds = elapsed;
  recordingStartedAt = 0;

  const startBtn = $("startBtn");
  const stopBtn = $("stopBtn");
  const animation = $("recordingAnimation");
  const liveStatus = $("liveStatus");

  if (startBtn) {
    startBtn.classList.remove("recording");
    startBtn.textContent = "🎙️";
    startBtn.disabled = false;
  }

  if (stopBtn) stopBtn.disabled = true;
  if (animation) animation.classList.add("hidden");

  if (liveStatus && message) {
    liveStatus.textContent = message;
  }
}
  recognition = new SpeechRecognition();

  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "en-US";

 recognition.onstart = () => {
  isRecording = true;
  recordingSeconds = 0;
  recordingStartedAt = Date.now();

  const startBtn = $("startBtn");
  const animation = $("recordingAnimation");
  const stopBtn = $("stopBtn");

  if (startBtn) {
    startBtn.classList.add("recording");
    startBtn.textContent = "⏺️";
    startBtn.disabled = false;
  }

  if (animation) {
    animation.classList.remove("hidden");
  }

  if (stopBtn) {
    stopBtn.disabled = false;
  }

  clearInterval(recordingTimer);
  updateRecordingTimer();
  recordingTimer = setInterval(updateRecordingTimer, 250);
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
    if (event.error === "aborted") return;

    if (event.error === "no-speech") {
      $("liveStatus").textContent =
        `No speech detected · ${formatTime(recordingSeconds)}`;
      return;
    }

    if (event.error === "not-allowed" ||
        event.error === "service-not-allowed") {
      resetRecordingUI("Microphone access denied. Allow it in Chrome settings.");
      return;
    }

    $("liveStatus").textContent = `Microphone error: ${event.error}`;
  };

  recognition.onend = () => {
    const elapsed = recordingStartedAt
      ? Math.floor((Date.now() - recordingStartedAt) / 1000)
      : recordingSeconds;

    resetRecordingUI(`Recording stopped · ${formatTime(elapsed)}`);
  };
} else {
  $("liveStatus").textContent =
    "Speech recognition is not supported here. Please use Google Chrome.";
}

// Start microphone

$("startBtn").addEventListener("click", () => {
  if (!recognition) {
    $("liveStatus").textContent =
      "Speech recognition is unavailable. Please use Google Chrome.";
    return;
  }

  if (isRecording) {
    // Clicking the microphone again stops recording.
    $("liveStatus").textContent = "Stopping recording…";

    try {
      recognition.stop();
    } catch (error) {
      console.error("Could not stop recording:", error);
      resetRecordingUI("Recording stopped.");
    }

    return;
  }

  finalTranscript = "";
  recordingSeconds = 0;
  recordingStartedAt = 0;

  $("liveTranscript").textContent = "";
  $("liveStatus").textContent = "Starting microphone…";
  $("startBtn").disabled = true;
  $("stopBtn").disabled = true;

  updateWordCount();

  try {
    recognition.start();
  } catch (error) {
    console.error("Could not start recording:", error);
    resetRecordingUI("Could not start the microphone. Please try again.");
  }
});


 // Stop microphone
 $("stopBtn").addEventListener("click", () => {
   if (!recognition || !isRecording) return;

   $("stopBtn").disabled = true;
   $("liveStatus").textContent = "Stopping recording…";

   try {
     recognition.stop();
   } catch (error) {
     console.error("Could not stop recognition:", error);
     resetRecordingUI("Recording stopped.");
   }
 });

// Clear live transcript
$("clearLiveBtn").addEventListener("click", () => {
  if (recognition && isRecording) {
    try {
      recognition.stop();
    } catch {
      resetRecordingUI("Recording stopped.");
    }
  }

  finalTranscript = "";
  $("liveTranscript").textContent = "";
  $("liveStatus").textContent = "Ready when you are";

  updateWordCount();
});

$("liveTranscript").addEventListener("input", () => {
  finalTranscript = $("liveTranscript").innerText;
  updateWordCount();
});

// Live transcript actions
$("copyLiveBtn").addEventListener("click", () => {
  copyText(getTranscript("liveTranscript"));
});

$("downloadLiveBtn").addEventListener("click", () => {
  downloadText(getTranscript("liveTranscript"), "live-transcript.txt");
});

$("saveLiveBtn").addEventListener("click", () => {
  saveToHistory(getTranscript("liveTranscript"), "live");
});

// Audio upload and server transcription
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
  const file = event.dataTransfer.files[0];
  if (file) chooseFile(file);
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

    $("uploadTranscript").textContent =
      data.text || "(No speech detected.)";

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

// Uploaded transcript actions
$("copyBtn").addEventListener("click", () => {
  copyText(getTranscript("uploadTranscript"));
});

$("downloadBtn").addEventListener("click", () => {
  downloadText(getTranscript("uploadTranscript"), "transcript.txt");
});

$("saveUploadBtn").addEventListener("click", () => {
  saveToHistory(getTranscript("uploadTranscript"), "upload");
});

// History detail panel
const detail = document.createElement("div");

detail.id = "historyDetail";
detail.className = "history-detail hidden";

detail.innerHTML = `
  <h3 id="historyDetailTitle">Saved transcript</h3>
  <div id="historyTranscript" class="transcript"></div>
  <div class="actions">
    <button id="copyHistoryBtn" class="button secondary" type="button">
      Copy
    </button>
    <button id="downloadHistoryBtn" class="button secondary" type="button">
      Download .txt
    </button>
  </div>
`;

$("history").append(detail);

$("copyHistoryBtn").addEventListener("click", () => {
  copyText(getTranscript("historyTranscript"));
});

$("downloadHistoryBtn").addEventListener("click", () => {
  downloadText(getTranscript("historyTranscript"), "saved-transcript.txt");
});

$("clearHistoryBtn").addEventListener("click", () => {
  if (!confirm("Delete all saved transcripts? This cannot be undone.")) {
    return;
  }

  localStorage.removeItem(HISTORY_KEY);
  $("historyDetail").classList.add("hidden");
  renderHistory();
});

// Initialise
renderHistory();
updateWordCount();
