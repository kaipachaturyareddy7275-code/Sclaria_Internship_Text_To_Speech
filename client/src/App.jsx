
import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const languages = [
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "hi", label: "Hindi" },
  { value: "te", label: "Telugu" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "it", label: "Italian" },
  { value: "ja", label: "Japanese" },
  { value: "zh", label: "Chinese" },
  { value: "pt", label: "Portuguese" },
  { value: "th", label: "Thai" },
  { value: "ko", label: "Korean" },
];

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("vocalease_user")) || null;
  } catch {
    return null;
  }
}

function App() {
  // ==========================================
  // AUTHENTICATION STATES
  // ==========================================

  const [token, setToken] = useState(
    () => localStorage.getItem("vocalease_token")
  );

  const [user, setUser] = useState(getStoredUser);

  const [isCheckingSession, setIsCheckingSession] = useState(
    () => Boolean(localStorage.getItem("vocalease_token"))
  );

  const [authMode, setAuthMode] = useState("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  // ==========================================
  // SPEECH STUDIO STATES
  // ==========================================

  const [text, setText] = useState("");
  const [selectedVoice, setSelectedVoice] = useState("af_heart");
  const [selectedLanguage, setSelectedLanguage] = useState("en-US");
  const [rate, setRate] = useState(1);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notification, setNotification] = useState("");

  // ==========================================
  // SPEECH HISTORY STATES
  // ==========================================

  const [history, setHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // ==========================================
  // REFERENCES
  // ==========================================

  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const requestControllerRef = useRef(null);

  // ==========================================
  // AUTHENTICATION HELPERS
  // ==========================================

  const clearSession = useCallback(() => {
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    localStorage.removeItem("vocalease_token");
    localStorage.removeItem("vocalease_user");

    setToken(null);
    setUser(null);
    setHistory([]);
    setHistoryError("");

    setIsSpeaking(false);
    setIsPaused(false);
    setIsGenerating(false);
    setIsCheckingSession(false);

    setNotification("");
    setAuthNotice("Your session has ended. Please login again.");
  }, []);

  const getAuthHeaders = useCallback(
    (extraHeaders = {}) => ({
      ...extraHeaders,
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const handleUnauthorized = (response) => {
    if (response.status === 401 || response.status === 403) {
      clearSession();
      return true;
    }

    return false;
  };

  // ==========================================
  // LOGIN AND REGISTRATION
  // ==========================================

  const handleAuthSubmit = async (event) => {
    event.preventDefault();

    setAuthError("");
    setAuthNotice("");
    setIsAuthLoading(true);

    const endpoint =
      authMode === "register"
        ? "/auth/register"
        : "/auth/login";

    const requestBody =
      authMode === "register"
        ? {
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          }
        : {
            email: authEmail.trim(),
            password: authPassword,
          };

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Authentication failed.");
      }

      if (!data.token || !data.user) {
        throw new Error("Invalid response from the server.");
      }

      localStorage.setItem("vocalease_token", data.token);
      localStorage.setItem(
        "vocalease_user",
        JSON.stringify(data.user)
      );

      setToken(data.token);
      setUser(data.user);

      setAuthPassword("");
      setAuthError("");
      setAuthNotice("");

      setNotification(
        authMode === "register"
          ? "Welcome to VocalEase! Your account has been created."
          : "Login successful. Welcome back!"
      );
    } catch (error) {
      console.error("Authentication error:", error);
      setAuthError(error.message || "Unable to connect to the server.");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const switchAuthMode = (mode) => {
    setAuthMode(mode);
    setAuthError("");
    setAuthNotice("");
    setAuthPassword("");
  };

  const handleLogout = () => {
    clearSession();
    setAuthNotice("You have successfully logged out.");
  };

  // ==========================================
  // GET LANGUAGE NAME
  // ==========================================

  const getLanguageName = (languageCode) => {
    return (
      languages.find(
        (language) => language.value === languageCode
      )?.label || "Unknown language"
    );
  };

  // ==========================================
  // FETCH USER'S SPEECH HISTORY
  // ==========================================

  const fetchHistory = useCallback(async () => {
    if (!token) {
      setHistory([]);
      setIsCheckingSession(false);
      return;
    }

    setIsHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(`${API_URL}/history`, {
        headers: getAuthHeaders(),
      });

      if (handleUnauthorized(response)) {
        setHistoryError("Your session has expired. Please login again.");
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to fetch speech history.");
      }

      const data = await response.json();
      setHistory(data);

    } catch (error) {
      console.error("History error:", error);
      setHistoryError("Unable to load speech history.");
    } finally {
      setIsHistoryLoading(false);
      setIsCheckingSession(false);
    }
  }, [token, getAuthHeaders, clearSession]);

  // Load history after login or session restoration.
  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // ==========================================
  // CLEANUP
  // ==========================================

  useEffect(() => {
    return () => {
      requestControllerRef.current?.abort();
      audioRef.current?.pause();

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  // ==========================================
  // GENERATE SPEECH
  // ==========================================

  const speakText = async () => {
    if (!text.trim()) {
      alert("Please enter some text first!");
      return;
    }

    setNotification("");

    requestControllerRef.current?.abort();
    audioRef.current?.pause();

    setIsSpeaking(false);
    setIsPaused(false);
    setIsGenerating(true);

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    const controller = new AbortController();
    requestControllerRef.current = controller;

    try {
      const response = await fetch(`${API_URL}/generate`, {
        method: "POST",
        headers: getAuthHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          text,
          voice: selectedVoice,
          speed: rate,
          language: selectedLanguage,
        }),
        signal: controller.signal,
      });

      if (handleUnauthorized(response)) {
        throw new Error("Please login again to continue.");
      }

      if (!response.ok) {
        const errorMessage = await response.text();
        throw new Error(errorMessage || "Speech generation failed.");
      }

      const audioBlob = await response.blob();

      await fetchHistory();

      setNotification("Your speech has been generated successfully!");

      const audioUrl = URL.createObjectURL(audioBlob);
      audioUrlRef.current = audioUrl;

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onplay = () => {
        setIsSpeaking(true);
        setIsPaused(false);
      };

      audio.onended = () => {
        setIsSpeaking(false);
        setIsPaused(false);
      };

      audio.onerror = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setNotification("Unable to play the generated audio.");
      };

      await audio.play();

    } catch (error) {
      if (error.name !== "AbortError") {
        setNotification(
          error.message || "Speech generation failed. Please try again."
        );

        console.error("Speech generation error:", error);
      }
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setIsGenerating(false);
      }
    }
  };

  // ==========================================
  // PAUSE SPEECH
  // ==========================================

  const pauseSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPaused(true);
    }
  };

  // ==========================================
  // RESUME SPEECH
  // ==========================================

  const resumeSpeech = async () => {
    if (audioRef.current) {
      try {
        await audioRef.current.play();
        setIsPaused(false);
      } catch (error) {
        console.error("Unable to resume audio:", error);
      }
    }
  };

  // ==========================================
  // STOP SPEECH
  // ==========================================

  const stopSpeech = () => {
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    setIsSpeaking(false);
    setIsPaused(false);
    setIsGenerating(false);
  };

  // ==========================================
  // DOWNLOAD CURRENT SPEECH
  // ==========================================

  const downloadAudio = () => {
    if (!audioUrlRef.current) {
      alert("Please generate speech first!");
      return;
    }

    const link = document.createElement("a");
    link.href = audioUrlRef.current;
    link.download = "vocalease_audio.wav";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ==========================================
  // REPLAY HISTORY AUDIO
  // ==========================================

  const replayHistoryAudio = async (id) => {
    try {
      setNotification("");

      requestControllerRef.current?.abort();
      requestControllerRef.current = null;

      audioRef.current?.pause();

      setIsGenerating(false);
      setIsSpeaking(false);
      setIsPaused(false);

      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }

      const response = await fetch(
        `${API_URL}/history/${id}/audio`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (handleUnauthorized(response)) {
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to load audio.");
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      audioUrlRef.current = audioUrl;

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onplay = () => {
        setIsSpeaking(true);
        setIsPaused(false);
      };

      audio.onended = () => {
        setIsSpeaking(false);
        setIsPaused(false);
      };

      audio.onerror = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setNotification("Unable to play this speech.");
      };

      await audio.play();

    } catch (error) {
      console.error("Replay error:", error);
      setNotification("Unable to replay this speech.");
    }
  };

  // ==========================================
  // DOWNLOAD HISTORY AUDIO
  // ==========================================

  const downloadHistoryAudio = async (id) => {
    try {
      const response = await fetch(
        `${API_URL}/history/${id}/download`,
        {
          headers: getAuthHeaders(),
        }
      );

      if (handleUnauthorized(response)) {
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to download speech.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `vocalease_${id}.wav`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);

    } catch (error) {
      console.error("Download error:", error);
      setNotification("Unable to download this speech.");
    }
  };

  // ==========================================
  // DELETE HISTORY AUDIO
  // ==========================================

  const deleteHistoryAudio = async (id) => {
    if (!window.confirm("Delete this speech and its audio file?")) {
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/history/${id}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (handleUnauthorized(response)) {
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to delete speech.");
      }

      await fetchHistory();

      setNotification("Speech history deleted successfully!");

    } catch (error) {
      console.error("Delete error:", error);
      setNotification("Unable to delete speech.");
    }
  };

  // ==========================================
  // SESSION LOADING SCREEN
  // ==========================================

  if (isCheckingSession) {
    return (
      <div className="app">
        <header className="header">
          <div className="logo">
            Vocal<span>Ease</span>
          </div>
          <p>Your personal speech studio</p>
        </header>

        <div className="auth-loading">
          <div className="auth-spinner"></div>
          <p>Preparing your speech studio...</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // LOGIN / REGISTRATION SCREEN
  // ==========================================

  if (!token) {
    return (
      <div className="app">
        <header className="header">
          <div className="logo">
            Vocal<span>Ease</span>
          </div>

          <p>Your personal speech studio</p>
        </header>

        <main className="auth-container">
          <section className="auth-welcome">
            <p className="eyebrow">YOUR PERSONAL SPEECH STUDIO</p>

            <h1>
              Give your words
              <br />
              a voice.
            </h1>

            <p>
              Create natural speech, explore AI voices and keep
              your audio library in one place.
            </p>
          </section>

          <section className="auth-card">
            <div className="auth-logo">
              <div className="auth-rocket">🚀</div>
            </div>

            <h2>
              {authMode === "login"
                ? "Welcome back"
                : "Create your account"}
            </h2>

            <p className="auth-subtitle">
              {authMode === "login"
                ? "Login to continue to your speech studio."
                : "Join VocalEase and bring your words to life."}
            </p>

            <div className="auth-tabs">
              <button
                type="button"
                className={authMode === "login" ? "active" : ""}
                onClick={() => switchAuthMode("login")}
              >
                Login
              </button>

              <button
                type="button"
                className={authMode === "register" ? "active" : ""}
                onClick={() => switchAuthMode("register")}
              >
                Register
              </button>
            </div>

            {authNotice && (
              <p className="auth-notice">{authNotice}</p>
            )}

            {authError && (
              <p className="auth-error">{authError}</p>
            )}

            <form onSubmit={handleAuthSubmit}>
              {authMode === "register" && (
                <div className="auth-field">
                  <label htmlFor="auth-name">Full name</label>

                  <input
                    id="auth-name"
                    type="text"
                    placeholder="Enter your name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    autoComplete="name"
                    required
                    maxLength={80}
                  />
                </div>
              )}

              <div className="auth-field">
                <label htmlFor="auth-email">Email address</label>

                <input
                  id="auth-email"
                  type="email"
                  placeholder="you@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="auth-password">Password</label>

                <div className="password-wrapper">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    autoComplete={
                      authMode === "register"
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={authMode === "register" ? 8 : undefined}
                    required
                  />

                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>

                {authMode === "register" && (
                  <span className="password-hint">
                    Use at least 8 characters.
                  </span>
                )}
              </div>

              <button
                className="auth-submit"
                type="submit"
                disabled={isAuthLoading}
              >
                {isAuthLoading
                  ? "Please wait..."
                  : authMode === "login"
                  ? "Login to VocalEase"
                  : "Create Account"}
              </button>
            </form>

            <p className="auth-switch">
              {authMode === "login"
                ? "Don't have an account?"
                : "Already have an account?"}

              <button
                type="button"
                onClick={() =>
                  switchAuthMode(
                    authMode === "login" ? "register" : "login"
                  )
                }
              >
                {authMode === "login" ? "Register" : "Login"}
              </button>
            </p>
          </section>

          <footer className="auth-footer">
            Made with care · VocalEase Text-to-Speech
          </footer>
        </main>
      </div>
    );
  }

  // ==========================================
  // MAIN SPEECH STUDIO
  // ==========================================

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          Vocal<span>Ease</span>
        </div>

        <div className="header-account">
          <div className="account-details">
            <span className="account-greeting">
              Welcome back,
            </span>

            <strong>{user?.name || "User"}</strong>
          </div>

          <button
            className="logout-button"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      <main className="main-container">
        <section className="welcome">
          <p className="eyebrow">YOUR PERSONAL SPEECH STUDIO</p>

          <h1>Give your text a voice.</h1>

          <p>
            Type, customize and listen to your words come alive.
          </p>
        </section>

        {/* SPEECH GENERATION WORKSPACE */}

        <section className="workspace">
          <div className="section-heading">
            <h2>Enter your text</h2>

            <div className="text-actions">
              <span className={text.length >= 5000 ? "limit-reached" : ""}>
                {text.trim() ? text.trim().split(/\s+/).length : 0} words ·{" "}
                {text.length}/5000 characters
              </span>

              <button
                onClick={() =>
                  setText(
                    "Welcome to VocalEase! Transform your written words into natural speech with your personal AI speech studio."
                  )
                }
              >
                Sample Text
              </button>

              <button onClick={() => setText("")}>
                Clear
              </button>
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Start typing or paste your text here..."
            maxLength={5000}
          />

          <div className="settings">
            <div className="setting">
              <label htmlFor="language">Language</label>

              <select
                id="language"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                disabled={isGenerating || isSpeaking}
              >
                {languages.map((language) => (
                  <option key={language.value} value={language.value}>
                    {language.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="setting">
              <label htmlFor="voice">AI Voice</label>

              <select
                id="voice"
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                disabled={isGenerating || isSpeaking}
              >
                <option value="af_heart">Heart (Female)</option>
                <option value="af_bella">Bella (Female)</option>
                <option value="af_nicole">Nicole (Female)</option>
                <option value="af_sarah">Sarah (Female)</option>
                <option value="am_adam">Adam (Male)</option>
                <option value="am_michael">Michael (Male)</option>
              </select>
            </div>

            <div className="setting">
              <label htmlFor="rate">
                Speed: {rate.toFixed(1)}x
              </label>

              <input
                id="rate"
                type="range"
                min="0.5"
                max="2"
                step="0.1"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              />
            </div>
          </div>

          {/* SPEECH CONTROLS */}

          <div className="controls">
            <button
              className="play-button"
              onClick={speakText}
              disabled={isGenerating}
            >
              {isGenerating ? "Generating..." : "▶ Play Speech"}
            </button>

            <button
              onClick={pauseSpeech}
              disabled={!isSpeaking || isPaused}
            >
              Pause
            </button>

            <button
              onClick={resumeSpeech}
              disabled={!isSpeaking || !isPaused}
            >
              Resume
            </button>

            <button
              onClick={stopSpeech}
              disabled={!isSpeaking && !isGenerating}
            >
              Stop
            </button>

            <button
              onClick={downloadAudio}
              disabled={!audioUrlRef.current}
            >
              ↓ Download Audio
            </button>

            <button
              onClick={() => {
                setRate(1);
                stopSpeech();
              }}
            >
              Reset Settings
            </button>
          </div>

          {/* ANIMATED VOICE ORB */}

          <div
            className={`voice-orb ${
              isSpeaking
                ? isPaused
                  ? "paused"
                  : "speaking"
                : "idle"
            }`}
          >
            <div className="orb-glow">
              <div className="orb-core">
                <span>🚀</span>
              </div>
            </div>

            <p className="orb-label">
              {isGenerating
                ? "GENERATING VOICE"
                : isPaused
                ? "VOICE PAUSED"
                : isSpeaking
                ? "AI VOICE ACTIVE"
                : "VOICE STANDBY"}
            </p>
          </div>

          <p className="status">
            {isGenerating
              ? "Generating your speech..."
              : !isSpeaking
              ? "Ready to speak"
              : isPaused
              ? "Speech paused"
              : "Speaking..."}
          </p>

          {notification && (
            <p className="notification">{notification}</p>
          )}
        </section>

        {/* SPEECH HISTORY */}

        <section className="history-section">
          <div className="history-heading">
            <div>
              <p className="eyebrow">YOUR LIBRARY</p>

              <h2>Speech History</h2>

              <p>
                Listen to and manage your previously generated speeches.
              </p>
            </div>

            <button
              className="refresh-history"
              onClick={fetchHistory}
              disabled={isHistoryLoading}
            >
              {isHistoryLoading ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>

          {historyError && (
            <p className="history-error">{historyError}</p>
          )}

          {isHistoryLoading && history.length === 0 ? (
            <p className="history-empty">
              Loading your speeches...
            </p>
          ) : history.length === 0 ? (
            <div className="history-empty">
              <span>🎙️</span>

              <h3>No speech history yet</h3>

              <p>
                Your generated speeches will appear here.
              </p>
            </div>
          ) : (
            <div className="history-list">
              {history.map((item) => (
                <article className="history-card" key={item._id}>
                  <div className="history-card-info">
                    <h3>
                      {item.text.length > 90
                        ? item.text.slice(0, 90) + "..."
                        : item.text}
                    </h3>

                    <p>
                      {getLanguageName(item.language)} ·{" "}
                      {item.voice} · {item.speed}x speed
                    </p>

                    <span>
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <div className="history-actions">
                    <button
                      onClick={() => replayHistoryAudio(item._id)}
                    >
                      ▶ Replay
                    </button>

                    <button
                      onClick={() => downloadHistoryAudio(item._id)}
                    >
                      ↓ Download
                    </button>

                    <button
                      className="delete-history"
                      onClick={() => deleteHistoryAudio(item._id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer>
          Made with care · VocalEase Text-to-Speech
        </footer>
      </main>
    </div>
  );
}

export default App;
