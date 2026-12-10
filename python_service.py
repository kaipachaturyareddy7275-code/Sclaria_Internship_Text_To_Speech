
from email import generator
from fileinput import filename
from pathlib import Path

import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from kokoro import KPipeline
from uuid import uuid4

app = FastAPI(title="VocalEase TTS Service")

# Output directory
OUTPUT_DIR = Path("outputs")
OUTPUT_DIR.mkdir(exist_ok=True)

# Load Kokoro model once when the service starts
print("Loading Kokoro model...")
pipeline = KPipeline(lang_code="a")
print("Kokoro model loaded successfully!")


class SpeechRequest(BaseModel):
    text: str
    voice: str = "af_heart"
    speed: float = 1.0


@app.get("/")
def home():
    return {"message": "VocalEase Python TTS Service is running!"}


@app.post("/generate")
def generate_speech(request: SpeechRequest):

    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")

    try:
        generator = pipeline(
            request.text,
            voice=request.voice,
            speed=request.speed
        )

        filename = f"vocalease_{uuid4().hex}.wav"
        output_path = OUTPUT_DIR / filename

        for _, (_, _, audio) in enumerate(generator):
            sf.write(str(output_path), audio, 24000)

        if not output_path.exists():
            raise HTTPException(
                status_code=500,
                detail="Audio generation failed"
            )

        return FileResponse(
            path=output_path,
            media_type="audio/wav",
            filename="vocalease_output.wav"
        )

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )
