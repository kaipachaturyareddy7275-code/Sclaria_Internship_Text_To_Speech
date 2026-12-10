
import "dotenv/config";
import dns from "node:dns";
import tls from "node:tls";
import { MongoClient } from "mongodb";

// Use Cloudflare DNS
dns.setServers(["1.1.1.1"]);

// Configure TLS 1.2
const secureContext = tls.createSecureContext({
    minVersion: "TLSv1.2",
    maxVersion: "TLSv1.2"
});

const client = new MongoClient(process.env.MONGODB_URI, {
    secureContext
});

let database;

export async function connectDB() {
    try {
        await client.connect();

        database = client.db("vocalease");

        console.log("MongoDB connected successfully!");
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
}

export function getDB() {
    if (!database) {
        throw new Error("Database is not connected");
    }

    return database;
}
