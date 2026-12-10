
from pathlib import Path
import uuid
import gc
from threading import RLock
import traceback

import numpy as np
import soundfile as sf
import torch

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from kokoro import KPipeline
from transformers import AutoTokenizer, VitsModel


app = FastAPI(title="VocalEase TTS API")


# --------------------------------------------------
# LANGUAGE CONFIGURATION
# --------------------------------------------------

KOKORO_LANGUAGES = {
    "en-US": "a",
    "en-GB": "b",
    "hi": "h",
    "es": "e",
    "fr": "f",
    "it": "i",
    "ja": "j",
    "zh": "z",
    "pt": "p"
}

MMS_LANGUAGES = {
    "te": "facebook/mms-tts-tel",
    "th": "facebook/mms-tts-tha",
    "ko": "facebook/mms-tts-kor"
}

LANGUAGE_ALIASES = {
    "english": "en-US",
    "english (us)": "en-US",
    "english (uk)": "en-GB",
    "en-us": "en-US",
    "en-gb": "en-GB",
    "hindi": "hi",
    "spanish": "es",
    "french": "fr",
    "italian": "it",
    "japanese": "ja",
    "chinese": "zh",
    "mandarin": "zh",
    "portuguese": "pt",
    "brazilian portuguese": "pt",
    "telugu": "te",
    "thai": "th",
    "korean": "ko"
}

DEFAULT_VOICES = {
    "a": "af_heart",
    "b": "bf_emma",
    "h": "hf_alpha",
    "e": "ef_dora",
    "f": "ff_siwis",
    "i": "if_sara",
    "j": "jf_alpha",
    "z": "zf_xiaobei",
    "p": "pf_dora"
}

VOICE_PREFIXES = {
    "a": ("af_", "am_"),
    "b": ("bf_", "bm_"),
    "h": ("hf_", "hm_"),
    "e": ("ef_", "em_"),
    "f": ("ff_",),
    "i": ("if_", "im_"),
    "j": ("jf_", "jm_"),
    "z": ("zf_", "zm_"),
    "p": ("pf_", "pm_")
}


# --------------------------------------------------
# MODEL MANAGEMENT
# --------------------------------------------------

model_lock = RLock()

active_engine = None
active_language = None

kokoro_pipeline = None

mms_tokenizer = None
mms_model = None


def release_models():
    global active_engine, active_language
    global kokoro_pipeline, mms_tokenizer, mms_model

    kokoro_pipeline = None
    mms_tokenizer = None
    mms_model = None

    active_engine = None
    active_language = None

    gc.collect()


def get_kokoro_pipeline(language_code):
    global active_engine, active_language
    global kokoro_pipeline

    if active_engine != "kokoro" or active_language != language_code:
        release_models()

        active_engine = "kokoro"
        active_language = language_code

    if kokoro_pipeline is None:
        print(f"Loading Kokoro language model: {language_code}")

        kokoro_pipeline = KPipeline(
            lang_code=language_code
        )

        print("Kokoro model loaded successfully!")

    return kokoro_pipeline


def get_mms_model(language):
    global active_engine, active_language
    global mms_tokenizer, mms_model

    if active_engine != "mms" or active_language != language:
        release_models()

        active_engine = "mms"
        active_language = language

    if mms_model is None:
        model_id = MMS_LANGUAGES[language]

        print(f"Loading MMS model: {model_id}")

        mms_tokenizer = AutoTokenizer.from_pretrained(model_id)

        mms_model = VitsModel.from_pretrained(model_id)

        mms_model.eval()

        print(f"{language} MMS model loaded successfully!")

    return mms_tokenizer, mms_model


# --------------------------------------------------
# REQUEST MODEL
# --------------------------------------------------

class SpeechRequest(BaseModel):
    text: str
    voice: str = "af_heart"
    speed: float = 1.0
    language: str = "en-US"


# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def normalize_language(language):
    value = language.strip().lower()

    if value in LANGUAGE_ALIASES:
        return LANGUAGE_ALIASES[value]

    for supported_language in list(KOKORO_LANGUAGES) + list(MMS_LANGUAGES):
        if value == supported_language.lower():
            return supported_language

    return value


def generate_kokoro_audio(request, language):
    language_code = KOKORO_LANGUAGES[language]

    pipeline = get_kokoro_pipeline(language_code)

    requested_voice = request.voice or ""

    valid_prefixes = VOICE_PREFIXES[language_code]

    if not requested_voice.startswith(valid_prefixes):
        requested_voice = DEFAULT_VOICES[language_code]

    generator = pipeline(
        request.text,
        voice=requested_voice,
        speed=request.speed
    )

    audio_chunks = []

    for _, _, audio in generator:
        audio_chunks.append(audio)

    if not audio_chunks:
        raise HTTPException(
            status_code=500,
            detail="No audio was generated"
        )

    audio = np.concatenate(audio_chunks)

    return audio, 24000


def generate_mms_audio(request, language):
    tokenizer, model = get_mms_model(language)

    inputs = tokenizer(
        request.text,
        return_tensors="pt"
    )

    if inputs["input_ids"].shape[1] == 0:
        raise HTTPException(
            status_code=400,
            detail="Text could not be processed by the selected language model."
        )

    with torch.inference_mode():
        output = model(**inputs)

    audio = output.waveform.squeeze().cpu().numpy()

    if audio.size == 0:
        raise HTTPException(
            status_code=500,
            detail="No audio was generated"
        )

    sample_rate = model.config.sampling_rate

    return audio, sample_rate


# --------------------------------------------------
# API ROUTES
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "VocalEase TTS API is running!",
        "supported_languages": list(KOKORO_LANGUAGES.keys())
        + list(MMS_LANGUAGES.keys())
    }


@app.post("/generate")
def generate_speech(request: SpeechRequest):

    if not request.text.strip():
        raise HTTPException(
            status_code=400,
            detail="Text cannot be empty"
        )

    if not 0.5 <= request.speed <= 2.0:
        raise HTTPException(
            status_code=400,
            detail="Speed must be between 0.5 and 2.0"
        )

    language = normalize_language(request.language)

    if language not in KOKORO_LANGUAGES and language not in MMS_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported language: {request.language}"
        )

    try:
        with model_lock:
            if language in KOKORO_LANGUAGES:
                audio, sample_rate = generate_kokoro_audio(
                    request, language
                )
            else:
                audio, sample_rate = generate_mms_audio(
                    request, language
                )

            output_dir = (
                Path(__file__).resolve().parent.parent / "outputs"
            )

            output_dir.mkdir(parents=True, exist_ok=True)

            filename = f"vocalease_{uuid.uuid4().hex}.wav"
            output_path = output_dir / filename

            sf.write(str(output_path), audio, sample_rate)

        return FileResponse(
            path=output_path,
            media_type="audio/wav",
            filename=filename
        )

    except HTTPException:
        raise

    except Exception as error:
        print("TTS generation error:")
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=str(error)
        )
