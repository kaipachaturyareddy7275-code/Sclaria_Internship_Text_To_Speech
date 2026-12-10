import torch
import soundfile as sf
from transformers import AutoTokenizer, VitsModel

model_id = "facebook/mms-tts-tel"

print("Loading Telugu model and tokenizer...")
tokenizer = AutoTokenizer.from_pretrained(model_id)
model = VitsModel.from_pretrained(model_id)
model.eval()

text = "నమస్కారం మీరు ఎలా ఉన్నారు ఇది వాయిస్ పరీక్ష కోసం ఒక చిన్న వాక్యం ఈ రోజు మనం వోకలీజ్ అప్లికేషన్ ద్వారా తెలుగు మాటలను ఆడియోగా మారుస్తున్నాము"

inputs = tokenizer(text, return_tensors="pt")

print("Generating Telugu speech...")

with torch.inference_mode():
    output = model(**inputs)

audio = output.waveform.squeeze().cpu().numpy()

sf.write("telugu_test.wav", audio, model.config.sampling_rate)

print("SUCCESS! Telugu audio generated.")