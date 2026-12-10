
from pathlib import Path
import soundfile as sf
from kokoro import KPipeline

print("Loading Kokoro model...")

pipeline = KPipeline(lang_code="a")

text = "Hello! Welcome to VocalEase. Your words are becoming a voice."

generator = pipeline(text, voice="af_heart", speed=1)

output_dir = Path("outputs")
output_dir.mkdir(exist_ok=True)

for i, (graphemes, phonemes, audio) in enumerate(generator):
    output_path = output_dir / f"vocalease_test_{i + 1}.wav"
    sf.write(str(output_path), audio, 24000)
    print(f"Audio saved successfully: {output_path}")

print("VocalEase audio generation completed!")
