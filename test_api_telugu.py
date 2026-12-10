
import json
import urllib.request

payload = {
    "text": "నమస్కారం మీరు ఎలా ఉన్నారు ఇది వాయిస్ పరీక్ష కోసం ఒక చిన్న వాక్యం ఈ రోజు మనం వోకలీజ్ అప్లికేషన్ ద్వారా తెలుగు మాటలను ఆడియోగా మారుస్తున్నాము",
    "language": "te",
    "speed": 1.0
}

data = json.dumps(payload, ensure_ascii=False).encode("utf-8")

request = urllib.request.Request(
    "http://127.0.0.1:8001/generate",
    data=data,
    headers={"Content-Type": "application/json; charset=utf-8"},
    method="POST"
)

try:
    with urllib.request.urlopen(request) as response:
        audio = response.read()

    with open("api_telugu_test.wav", "wb") as file:
        file.write(audio)

    print("SUCCESS! Telugu API audio generated.")

except Exception as error:
    print("API ERROR:", error)
