# VocalEase — AI-Powered Text-to-Speech Application

**Give your words a voice.**

VocalEase is a full-stack text-to-speech application that converts written text into audio using AI-powered speech synthesis. It provides multiple voice options, language selection, speech speed control, and an audio library where users can replay, download, and manage their generated speech.

The application combines a React frontend, Node.js and Express backend, Python-based text-to-speech service, and MongoDB for data storage.

## Features

### Text-to-Speech Generation

- Convert written text into speech.
- Choose from multiple configured AI voices.
- Select a supported language.
- Adjust speech speed.
- Listen to generated audio.
- Download generated audio.

### User Authentication

- User registration and login.
- Password hashing using bcrypt.
- JWT-based authentication.
- Protected user-specific application features.

### Speech History

- Save generated speech records.
- View previously generated audio.
- Replay saved audio.
- Download audio files.
- Delete individual history records.

### User Interface

- Custom dark cosmic-inspired interface.
- Responsive layout.
- Speech generation controls.
- Audio history management.
- Feedback for application actions.

## Technology Stack

| Component              | Technologies            |
| ---------------------- | ----------------------- |
| Frontend               | React, Vite, CSS        |
| Backend                | Node.js, Express.js     |
| Text-to-Speech Service | Python, FastAPI, Kokoro |
| Database               | MongoDB                 |
| Authentication         | JWT, bcrypt             |
| API Documentation      | FastAPI Swagger UI      |

## Supported Languages

The application currently provides these language options:

- English (US)
- English (UK)
- Hindi
- Telugu
- Spanish
- French
- Italian
- Japanese
- Chinese
- Portuguese
- Thai
- Korean

Language availability and voice quality depend on the configured speech synthesis model and its supported voices.

## Available Voices

The application currently provides these configured voice options:

- `af_heart`
- `af_bella`
- `af_nicole`
- `af_sarah`
- `am_adam`
- `am_michael`

## Application Architecture

VocalEase uses a frontend-backend architecture with a separate Python speech synthesis service.

```text
                 USER
                   |
                   v
          React + Vite Frontend
                   |
                   v
          Node.js + Express API
             |          |
             v          v
          MongoDB    Python FastAPI
                     TTS Service
                          |
                          v
                       Kokoro
                          |
                          v
                    Generated Audio
                          |
                          v
                 Frontend Playback
```

### How It Works

1. A user registers or logs in.
2. The user enters text and selects a voice, language, and speech speed.
3. The React frontend sends the request to the Express backend.
4. The backend communicates with the Python speech synthesis service.
5. Kokoro generates the speech audio.
6. The generated audio is returned to the frontend.
7. The user can listen to or download the audio.
8. Generated speech records can be accessed through the history section.

## Project Structure

The following is a simplified overview of the main application directories:

```text
Sclaria_Internship_Text_To_Speech/
│
├── client/
│   └── src/
│       ├── App.jsx
│       ├── App.css
│       └── ...
│
├── server/
│   ├── server.js
│   ├── tts_api.py
│   └── ...
│
├── tts-env/
│
└── README.md
```

Additional configuration and dependency files may be present.

## Installation and Setup

### Prerequisites

- Node.js and npm
- Python 3.11
- MongoDB database access
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/kaipachaturyareddy7275-code/Sclaria_Internship_Text_To_Speech.git

cd Sclaria_Internship_Text_To_Speech
```

### 2. Set Up the Python Environment

From the project root:

```bash
python -m venv tts-env
```

Activate the environment on Windows:

```powershell
.\tts-env\Scripts\activate
```

Install the Python dependencies listed in the project's dependency file.

### 3. Configure Environment Variables

Create the required `.env` file in the backend directory.

Configure the MongoDB connection string and JWT secret using the variable names expected by the backend code.

**Security note:** Never commit actual credentials, database connection strings, JWT secrets, or `.env` files to GitHub.

### 4. Start the Python TTS Service

From the project root:

```bash
python -m uvicorn server.tts_api:app --host 127.0.0.1 --port 8001
```

### 5. Start the Express Backend

Open another terminal:

```bash
cd server
npm install
npm start
```

The Express backend runs on:

```text
http://localhost:5000
```

### 6. Start the React Frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Open the local URL displayed by Vite in your browser.

## API Overview

The application uses the Express backend for frontend communication and the Python FastAPI service for speech synthesis.

### Speech Generation

| Method | Endpoint    | Purpose               |
| ------ | ----------- | --------------------- |
| POST   | `/generate` | Generate speech audio |

Example request body:

```json
{
  "text": "Welcome to VocalEase!",
  "voice": "af_heart",
  "speed": 1.0,
  "language": "en-US"
}
```

The generation endpoint returns audio data for playback and download.

### Speech History

| Method | Endpoint                | Purpose                   |
| ------ | ----------------------- | ------------------------- |
| GET    | `/history`              | Retrieve speech history   |
| GET    | `/history/:id/audio`    | Retrieve audio for replay |
| GET    | `/history/:id/download` | Download saved audio      |
| DELETE | `/history/:id`          | Delete a history record   |

Authentication is required for protected user-specific operations.

### API Documentation

When the Python service is running, its interactive Swagger UI documentation is available at:

```text
http://127.0.0.1:8001/docs
```

## Security Considerations

- Passwords are hashed using bcrypt.
- JWT tokens are used for authentication.
- Sensitive configuration values are stored in environment variables.
- Protected operations should verify the authenticated user.
- User-specific history should only be accessible to its owner.

## Screenshots

Application screenshots will be added here.

Planned screenshots:

1. Login and registration page.
2. Main speech generation interface.
3. Voice and language selection.
4. Generated audio playback.
5. Speech history section.

## Deployment

VocalEase is deployed using a hybrid deployment setup.

### Live Application

- **Frontend:** [VocalEase](https://sclaria-internship-text-to-speech.vercel.app/)
- **Frontend Hosting:** Vercel
- **Backend Access:** Cloudflare Quick Tunnel
- **Database:** MongoDB Atlas

### Deployment Architecture

- The React + Vite frontend is deployed on Vercel.
- The Node.js + Express backend runs locally on the development machine.
- The Python FastAPI text-to-speech service runs locally and handles speech generation.
- Cloudflare Quick Tunnel provides public access to the Express backend.
- MongoDB Atlas stores user accounts and speech history.

### Running the Backend

Start the Python TTS service:

```bash
python -m uvicorn server.tts_api:app --host 127.0.0.1 --port 8001
```

Start the Express backend:

```bash
cd server
npm start
```

Expose the Express backend using Cloudflare Quick Tunnel:

```bash
cloudflared tunnel --url http://localhost:5000
```

Configure the generated tunnel URL as the `VITE_API_URL` environment variable in Vercel and redeploy the frontend when the URL changes.

### Deployment Notes

- The backend services must remain running on the host machine for the live application to work.
- The host machine must remain powered on and connected to the internet.
- Cloudflare Quick Tunnel generates a temporary URL that may change when restarted.
- This deployment is intended as a free demonstration setup, not permanent 24/7 backend hosting.


## Future Improvements

Potential improvements for future versions include:

- Additional voice and language options.
- More audio customization controls.
- Improved handling of longer text inputs.
- Enhanced audio management.
- Further performance and deployment optimizations.

These are possible future enhancements, not features currently claimed as implemented.

## Learning Outcomes

Through VocalEase, I gained practical experience in:

- Building a full-stack application.
- Connecting React with an Express backend.
- Integrating a Python-based AI service.
- Working with REST APIs.
- Implementing authentication using JWT.
- Managing application data with MongoDB.
- Handling generated audio and browser playback.
- Debugging and integrating multiple services.

## Author

**Chaturya Reddy Kaipa**

Computer Science and Engineering Undergraduate

- [GitHub Profile](https://github.com/kaipachaturyareddy7275-code)
- [VocalEase Repository](https://github.com/kaipachaturyareddy7275-code/Sclaria_Internship_Text_To_Speech)

---

*VocalEase — Give your words a voice.*
