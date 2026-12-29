
const express = require("express");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const rateLimit = require("express-rate-limit");

const config = JSON.parse(
    fs.readFileSync("./Config/config.json", "utf8")
);

const log = require("./structs/log.js");
const error = require("./structs/error.js");

const app = express();

const PORT = process.env.PORT || config.port;

app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(rateLimit({
    windowMs: 30 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false
}));

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "online",
        backend: "Reload Backend",
        database: mongoose.connection.readyState === 1
            ? "connected"
            : "disconnected"
    });
});

app.get("/unknown", (req, res) => {
    res.json({
        msg: "Reload Backend",
        status: "online"
    });
});

// Load backend routes
for (const folder of ["routes", "Api"]) {
    const directory = path.join(__dirname, folder);

    if (!fs.existsSync(directory)) {
        console.warn(`Missing directory: ${folder}`);
        continue;
    }

    for (const file of fs.readdirSync(directory)) {
        if (!file.endsWith(".js")) continue;

        try {
            const route = require(path.join(directory, file));
            app.use(route);
            console.log(`Loaded ${folder}/${file}`);
        } catch (err) {
            console.error(`Failed loading ${folder}/${file}:`, err);
        }
    }
}

// Missing route handler
app.use((req, res) => {
    log.debug(`Missing endpoint: ${req.method} ${req.originalUrl}`);

    return error.createError(
        "errors.com.epicgames.common.not_found",
        "The requested resource could not be found.",
        undefined,
        1004,
        undefined,
        404,
        res
    );
});

async function start() {
    try {
        if (!config.mongodb.database) {
            throw new Error("MongoDB connection string is missing.");
        }

        await mongoose.connect(config.mongodb.database);

        log.backend("MongoDB connected successfully!");

        const server = app.listen(PORT, "0.0.0.0", () => {
            log.backend(`Backend listening on port ${PORT}`);
        });

        server.on("error", err => {
            log.error("Backend server error:", err);
        });

        // Start XMPP and matchmaking
        require("./xmpp/xmpp.js");

        // Start Discord bot if enabled
        if (config.discord?.bUseDiscordBot === true) {
            require("./DiscordBot");
        }

        // Start auto rotation if enabled
        if (config.bUseAutoRotate === true) {
            require("./structs/autorotate.js");
        }

        log.backend("Reload Backend is ONLINE!");

    } catch (err) {
        log.error("Backend startup failed:", err);
        process.exit(1);
    }
}

mongoose.connection.on("error", err => {
    log.error("MongoDB error:", err);
});

process.on("unhandledRejection", err => {
    log.error("Unhandled rejection:", err);
});

start();

module.exports = app;
