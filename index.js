
const express = require("express");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const https = require("https");

const kv = require("./structs/kv.js");
const log = require("./structs/log.js");
const error = require("./structs/error.js");
const functions = require("./structs/functions.js");
const CheckForUpdate = require("./structs/checkforupdate.js");
const AutoBackendRestart = require("./structs/autobackendrestart.js");

const config = JSON.parse(
    fs.readFileSync("./Config/config.json", "utf8")
);

const app = express();

console.log("Welcome to Reload Backend");

if (!fs.existsSync("./ClientSettings")) {
    fs.mkdirSync("./ClientSettings", { recursive: true });
}

global.JWT_SECRET = process.env.JWT_SECRET || functions.MakeID();
global.kv = kv;
global.exchangeCodes = [];

const PORT = process.env.PORT || config.port;

app.set("trust proxy", 1);

app.use(rateLimit({
    windowMs: 30 * 1000,
    max: 55,
    standardHeaders: true,
    legacyHeaders: false
}));

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Load saved tokens safely
try {
    const tokenFile = "./tokenManager/tokens.json";

    const tokens = JSON.parse(
        fs.readFileSync(tokenFile, "utf8")
    );

    for (const tokenType of Object.keys(tokens)) {
        tokens[tokenType] = tokens[tokenType].filter(item => {
            try {
                const decoded = jwt.decode(
                    item.token.replace("eg1~", "")
                );

                if (!decoded || !decoded.creation_date ||
                    !decoded.hours_expire) {
                    return false;
                }

                const expiration = new Date(decoded.creation_date);
                expiration.setHours(
                    expiration.getHours() + decoded.hours_expire
                );

                return expiration.getTime() > Date.now();
            } catch {
                return false;
            }
        });
    }

    fs.writeFileSync(
        tokenFile,
        JSON.stringify(tokens, null, 2)
    );

    global.accessTokens = tokens.accessTokens || [];
    global.refreshTokens = tokens.refreshTokens || [];
    global.clientTokens = tokens.clientTokens || [];

    console.log("Token manager loaded successfully.");
} catch (err) {
    console.error("Token manager error:", err.message);
    global.accessTokens = [];
    global.refreshTokens = [];
    global.clientTokens = [];
}

// Load existing routes
function loadRoutes(directory, label) {
    if (!fs.existsSync(directory)) {
        console.warn(`${label} directory not found: ${directory}`);
        return;
    }

    for (const file of fs.readdirSync(directory)) {
        if (!file.endsWith(".js")) continue;

        try {
            const route = require(path.resolve(directory, file));

            if (typeof route === "function" ||
                (route && typeof route === "object")) {
                app.use(route);
                console.log(`${label} loaded: ${file}`);
            }
        } catch (err) {
            console.error(
                `${label} failed to load ${file}:`,
                err.stack || err
            );
        }
    }
}

loadRoutes("./routes", "Route");
loadRoutes("./Api", "API");

// Health check for Render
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
        msg: "Reload Backend - Made by Burlone"
    });
});

// Database connection
async function connectDatabase() {
    try {
        await mongoose.connect(config.mongodb.database);
        log.backend("App successfully connected to MongoDB!");
    } catch (err) {
        log.error("MongoDB connection failed: " + err.message);
        throw err;
    }
}

// Main server
let server;

async function startBackend() {
    try {
        await connectDatabase();

        if (config.bEnableHTTPS) {
            const sslOptions = {
                cert: fs.readFileSync(config.ssl.cert),
                key: fs.readFileSync(config.ssl.key),
                ca: config.ssl.ca && fs.existsSync(config.ssl.ca)
                    ? fs.readFileSync(config.ssl.ca)
                    : undefined
            };

            server = https.createServer(sslOptions, app);
        } else {
            server = require("http").createServer(app);
        }

        server.listen(PORT, () => {
            log.backend(
                `Backend started listening on port ${PORT}`
            );

            // Start XMPP
            try {
                require("./xmpp/xmpp.js");
            } catch (err) {
                log.error("XMPP startup failed: " + err.message);
            }

            // Discord bot
            if (config.discord?.bUseDiscordBot === true) {
                try {
                    require("./DiscordBot");
                } catch (err) {
                    log.error("Discord startup failed: " + err.message);
                }
            }

            // Auto rotate
            if (config.bUseAutoRotate === true) {
                try {
                    require("./structs/autorotate.js");
                } catch (err) {
                    log.error("Auto rotate failed: " + err.message);
                }
            }

            console.log("Reload Backend is ONLINE!");
        });

        server.on("error", err => {
            log.error("Backend server error: " + err.message);
            process.exit(1);
        });

    } catch (err) {
        console.error("Backend startup failed:", err);
        process.exit(1);
    }
}

// Update checker
if (CheckForUpdate) {
    try {
        const packageJson = require("./package.json");

        CheckForUpdate.checkForUpdate(packageJson.version)
            .catch(err => log.error("Update check failed: " + err.message));
    } catch (err) {
        log.error("Update checker error: " + err.message);
    }
}

// Caldera Service
function startCaldera() {
    if (config.bEnableCalderaService !== true) return;

    try {
        if (!config.bGameVersion) {
            log.calderaservice("Please define a version in config!");
            return;
        }

        const createCalderaService =
            require("./CalderaService/calderaservice");

        const calderaService = createCalderaService();

        calderaService.listen(config.bCalderaServicePort, () => {
            log.calderaservice(
                `Caldera Service listening on port ${config.bCalderaServicePort}`
            );
        });

        calderaService.on("error", err => {
            log.error("Caldera Service error: " + err.message);
        });

    } catch (err) {
        log.error("Caldera startup failed: " + err.message);
    }
}

// Website
function startWebsite() {
    if (config.Website?.bUseWebsite !== true) return;

    try {
        const websiteApp = express();

        require("./Website/website")(websiteApp);

        const websitePort = config.Website.websiteport || 3000;

        websiteApp.listen(websitePort, () => {
            log.website(
                `Website listening on port ${websitePort}`
            );
        });

    } catch (err) {
        log.error("Website startup failed: " + err.message);
    }
}

// Automatic backend restart
if (config.bEnableAutoBackendRestart === true) {
    try {
        AutoBackendRestart.scheduleRestart(config.bRestartTime);
    } catch (err) {
        log.error("Auto restart error: " + err.message);
    }
}

// Missing endpoint handler
app.use((req, res) => {
    log.debug(`Missing endpoint: ${req.method} ${req.originalUrl}`);

    error.createError(
        "errors.com.epicgames.common.not_found",
        "Sorry the resource you were trying to find could not be found",
        undefined,
        1004,
        undefined,
        404,
        res
    );
});

// Start services
startCaldera();
startWebsite();
startBackend();

module.exports = app;
