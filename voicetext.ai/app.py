
import os
import traceback
import tempfile
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from faster_whisper import WhisperModel
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024 * 1024

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_FOLDER = BASE_DIR / "uploads"
UPLOAD_FOLDER.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {
    "wav", "mp3", "m4a", "mp4", "mpeg", "mpga",
    "webm", "ogg", "oga", "flac", "aac", "wma"
}

model = None


def get_model():
    global model
    if model is None:
        model_name = os.getenv("WHISPER_MODEL", "base")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        model = WhisperModel(
            model_name,
            device=device,
            compute_type=compute_type
        )
    return model


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/transcribe", methods=["POST"])
def transcribe():
    audio = request.files.get("audio")
    if not audio or not audio.filename:
        return jsonify({"error": "Choose an audio file first."}), 400

    filename = secure_filename(audio.filename)
    if "." not in filename:
        return jsonify({"error": "Invalid filename."}), 400

    extension = filename.rsplit(".", 1)[1].lower()
    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "Unsupported audio format."}), 400

    language = request.form.get("language", "auto").strip()
    language = None if language in ("", "auto") else language

    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            suffix=f".{extension}", delete=False, dir=UPLOAD_FOLDER
        ) as temp:
            temp_path = temp.name
            audio.save(temp_path)

        whisper = get_model()
        segments, info = whisper.transcribe(
            temp_path,
            language=language,
            vad_filter=True,
            beam_size=1,
            condition_on_previous_text=False
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()


        return jsonify({
            "text": text,
            "language": info.language,
            "language_probability": info.language_probability,
            "duration": info.duration,
            "filename": filename
        })
    except  Exception as exc:
        app.logger.exception("Transcription failed")
        print("DEBUG: Transcription error handler reached!")
        traceback.print_exc()
        return jsonify({
            "error": f"Transcription failed: {str(exc)}"
        }), 500
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)



@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": "File too large. Maximum size is 100 MB."}), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
