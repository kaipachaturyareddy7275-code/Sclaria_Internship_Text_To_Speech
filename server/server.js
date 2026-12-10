
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB, getDB } from "./database.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ObjectId } from "mongodb";
import fs from "node:fs/promises";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const TTS_SERVICE_URL =
    process.env.TTS_SERVICE_URL || "http://127.0.0.1:8001";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outputDir = path.resolve(__dirname, "../outputs");

app.use(cors());
app.use(express.json());

// Public home route
app.get("/", (req, res) => {
    res.send("VocalEase Backend is running!");
});

// ==========================================
// 1. USER REGISTRATION
// ==========================================

app.post("/auth/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                error: "Name, email and password are required."
            });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (!cleanName) {
            return res.status(400).json({
                error: "Please enter your name."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                error: "Please enter a valid email address."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: "Password must contain at least 8 characters."
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                error: "Authentication is not configured."
            });
        }

        const db = getDB();
        const users = db.collection("users");

        const existingUser = await users.findOne({
            email: cleanEmail
        });

        if (existingUser) {
            return res.status(409).json({
                error: "An account with this email already exists."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = await users.insertOne({
            name: cleanName,
            email: cleanEmail,
            password: hashedPassword,
            createdAt: new Date()
        });

        const token = jwt.sign(
            { userId: result.insertedId.toString() },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(201).json({
            message: "Registration successful!",
            token,
            user: {
                id: result.insertedId.toString(),
                name: cleanName,
                email: cleanEmail
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

        if (error.code === 11000) {
            return res.status(409).json({
                error: "An account with this email already exists."
            });
        }

        return res.status(500).json({
            error: "Unable to register user."
        });
    }
});

// ==========================================
// 2. USER LOGIN
// ==========================================

app.post("/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                error: "Email and password are required."
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                error: "Authentication is not configured."
            });
        }

        const db = getDB();
        const users = db.collection("users");

        const user = await users.findOne({
            email: email.trim().toLowerCase()
        });

        if (!user) {
            return res.status(401).json({
                error: "Invalid email or password."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                error: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { userId: user._id.toString() },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
            message: "Login successful!",
            token,
            user: {
                id: user._id.toString(),
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            error: "Unable to login."
        });
    }
});

// ==========================================
// 3. JWT AUTHENTICATION MIDDLEWARE
// ==========================================

const authenticateToken = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Please login to continue."
        });
    }

    const token = authHeader.split(" ")[1];

    if (!process.env.JWT_SECRET) {
        return res.status(500).json({
            error: "Authentication is not configured."
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (!decoded.userId) {
            return res.status(403).json({
                error: "Invalid authentication token."
            });
        }

        req.user = decoded;
        next();

    } catch (error) {
        return res.status(403).json({
            error: "Your session has expired. Please login again."
        });
    }
};

// All routes below this line require authentication.
// Registration and login remain public.
app.use(authenticateToken);

// ==========================================
// 4. GENERATE SPEECH
// ==========================================

app.post("/generate", async (req, res) => {
    try {
        const { text, voice, speed, language } = req.body;

        if (typeof text !== "string" || !text.trim()) {
            return res.status(400).json({
                error: "Please provide text to generate speech."
            });
        }

        const response = await fetch(
            `${TTS_SERVICE_URL}/generate`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8"
                },
                body: JSON.stringify({
                    text,
                    voice: voice || "af_heart",
                    speed: speed ?? 1.0,
                    language: language || "en-US"
                })
            }
        );

        if (!response.ok) {
            const errorMessage = await response.text();

            console.error("Python TTS error:", errorMessage);

            return res.status(response.status).send(errorMessage);
        }

        const audioBuffer = Buffer.from(
            await response.arrayBuffer()
        );

        const filename =
            response.headers
                .get("content-disposition")
                ?.match(/filename="([^"]+)"/)?.[1] || "unknown.wav";

        const db = getDB();

        // Every speech belongs to the currently logged-in user.
        const result = await db.collection("speech_history").insertOne({
            userId: req.user.userId,
            text: text.trim(),
            language: language || "en-US",
            voice: voice || "af_heart",
            speed: speed ?? 1.0,
            filename,
            createdAt: new Date()
        });

        console.log("Speech saved:", result.insertedId.toString());

        res.set(
            "Content-Type",
            response.headers.get("content-type") || "audio/wav"
        );

        res.set(
            "Content-Disposition",
            response.headers.get("content-disposition") ||
            'attachment; filename="vocalease_output.wav"'
        );

        return res.send(audioBuffer);

    } catch (error) {
        console.error("Speech generation error:", error);

        return res.status(500).json({
            error: "Unable to connect to Python TTS service."
        });
    }
});

// ==========================================
// 5. GET USER'S SPEECH HISTORY
// ==========================================

app.get("/history", async (req, res) => {
    try {
        const db = getDB();

        const history = await db.collection("speech_history")
            .find({
                userId: req.user.userId
            })
            .sort({ createdAt: -1 })
            .toArray();

        return res.json(history);

    } catch (error) {
        console.error("History fetch error:", error);

        return res.status(500).json({
            error: "Unable to fetch speech history."
        });
    }
});

// ==========================================
// 6. FIND A USER-OWNED SPEECH RECORD
// ==========================================

const findUserSpeech = async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
        res.status(400).json({
            error: "Invalid history ID."
        });

        return null;
    }

    const db = getDB();

    const record = await db.collection("speech_history").findOne({
        _id: new ObjectId(req.params.id),
        userId: req.user.userId
    });

    if (!record) {
        res.status(404).json({
            error: "Speech record not found."
        });

        return null;
    }

    return record;
};

// Safely resolve an audio filename inside the outputs directory.
const getAudioPath = (filename) => {
    const safeFilename = path.basename(filename);
    const audioPath = path.resolve(outputDir, safeFilename);

    if (!audioPath.startsWith(outputDir + path.sep)) {
        throw new Error("Invalid audio filename.");
    }

    return {
        filename: safeFilename,
        audioPath
    };
};

// ==========================================
// 7. REPLAY SPEECH
// ==========================================

app.get("/history/:id/audio", async (req, res) => {
    try {
        const record = await findUserSpeech(req, res);

        if (!record) return;

        const { filename, audioPath } = getAudioPath(record.filename);

        return res.sendFile(
            audioPath,
            {
                headers: {
                    "Content-Type": "audio/wav",
                    "Content-Disposition": `inline; filename="${filename}"`
                }
            },
            (error) => {
                if (error && !res.headersSent) {
                    res.status(404).json({
                        error: "Audio file not found."
                    });
                }
            }
        );

    } catch (error) {
        console.error("Audio replay error:", error);

        if (!res.headersSent) {
            return res.status(500).json({
                error: "Unable to replay audio."
            });
        }
    }
});

// ==========================================
// 8. DOWNLOAD SPEECH
// ==========================================

app.get("/history/:id/download", async (req, res) => {
    try {
        const record = await findUserSpeech(req, res);

        if (!record) return;

        const { filename, audioPath } = getAudioPath(record.filename);

        return res.download(audioPath, filename, (error) => {
            if (error && !res.headersSent) {
                res.status(404).json({
                    error: "Audio file not found."
                });
            }
        });

    } catch (error) {
        console.error("Audio download error:", error);

        if (!res.headersSent) {
            return res.status(500).json({
                error: "Unable to download audio."
            });
        }
    }
});

// ==========================================
// 9. DELETE SPEECH
// ==========================================

app.delete("/history/:id", async (req, res) => {
    try {
        const record = await findUserSpeech(req, res);

        if (!record) return;

        const { audioPath } = getAudioPath(record.filename);

        const db = getDB();

        // Delete only this user's record.
        await db.collection("speech_history").deleteOne({
            _id: record._id,
            userId: req.user.userId
        });

        try {
            await fs.unlink(audioPath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                console.error("Audio file deletion error:", error);
            }
        }

        return res.json({
            message: "Speech history deleted successfully."
        });

    } catch (error) {
        console.error("Delete history error:", error);

        return res.status(500).json({
            error: "Unable to delete speech history."
        });
    }
});

// ==========================================
// 10. START SERVER
// ==========================================

connectDB()
    .then(async () => {
        const db = getDB();

        // Unique email addresses for user accounts.
        await db.collection("users").createIndex(
            { email: 1 },
            { unique: true }
        );

        // Improve user-specific history lookups.
        await db.collection("speech_history").createIndex({
            userId: 1,
            createdAt: -1
        });

        app.listen(PORT, () => {
            console.log(`VocalEase backend running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error(
            "Unable to start server:",
            error.message
        );
    });
