
const XMLBuilder = require("xmlbuilder");
const uuid = require("uuid");
const bcrypt = require("bcrypt");
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");

const User = require("../model/user.js");
const Profile = require("../model/profiles.js");
const profileManager = require("../structs/profile.js");
const Friends = require("../model/friends.js");
const SaCCodes = require("../model/saccodes.js");

async function sleep(ms) {
    await new Promise((resolve) => setTimeout(resolve, ms));
}

function GetVersionInfo(req) {
    let memory = {
        season: 0,
        build: 0.0,
        CL: "0",
        lobby: ""
    };

    if (req.headers["user-agent"]) {
        let CL = "";

        try {
            let BuildID = req.headers["user-agent"].split("-")[3].split(",")[0];

            if (!Number.isNaN(Number(BuildID))) CL = BuildID;
            else {
                BuildID = req.headers["user-agent"].split("-")[3].split(" ")[0];
                if (!Number.isNaN(Number(BuildID))) CL = BuildID;
            }
        } catch {
            try {
                let BuildID = req.headers["user-agent"].split("-")[1].split("+")[0];
                if (!Number.isNaN(Number(BuildID))) CL = BuildID;
            } catch {}
        }

        try {
            let Build = req.headers["user-agent"].split("Release-")[1].split("-")[0];

            if (Build.split(".").length == 3) {
                let Value = Build.split(".");
                Build = Value[0] + "." + Value[1] + Value[2];
            }

            memory.season = Number(Build.split(".")[0]);
            memory.build = Number(Build);
            memory.CL = CL;
            memory.lobby = `LobbySeason${memory.season}`;

            if (Number.isNaN(memory.season)) throw new Error();
        } catch {
            if (Number(memory.CL) < 3724489) {
                memory.season = 0;
                memory.build = 0.0;
                memory.CL = CL;
                memory.lobby = "LobbySeason0";
            } else if (Number(memory.CL) <= 3790078) {
                memory.season = 1;
                memory.build = 1.0;
                memory.CL = CL;
                memory.lobby = "LobbySeason1";
            } else {
                memory.season = 2;
                memory.build = 2.0;
                memory.CL = CL;
                memory.lobby = "LobbyWinterDecor";
            }
        }
    }

    return memory;
}

function getContentPages(req) {
    const memory = GetVersionInfo(req);

    const contentpages = JSON.parse(
        fs.readFileSync(path.join(__dirname, "..", "responses", "contentpages.json")).toString()
    );

    let Language = "en";

    try {
        if (req.headers["accept-language"]) {
            if (req.headers["accept-language"].includes("-") && req.headers["accept-language"] != "es-419") {
                Language = req.headers["accept-language"].split("-")[0];
            } else {
                Language = req.headers["accept-language"];
            }
        }
    } catch {}

    const modes = ["saveTheWorldUnowned", "battleRoyale", "creative", "saveTheWorld"];
    const news = ["savetheworldnews", "battleroyalenews"];

    try {
        modes.forEach(mode => {
            contentpages.subgameselectdata[mode].message.title =
                contentpages.subgameselectdata[mode].message.title[Language];

            contentpages.subgameselectdata[mode].message.body =
                contentpages.subgameselectdata[mode].message.body[Language];
        });
    } catch {}

    try {
        if (memory.build < 5.30) {
            news.forEach(mode => {
                contentpages[mode].news.messages[0].image = "https://discordapp.com";
                contentpages[mode].news.messages[1].image = "https://imgur.com";
            });
        }
    } catch {}

    try {
        contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = `season${memory.season}`;
        contentpages.dynamicbackgrounds.backgrounds.backgrounds[1].stage = `season${memory.season}`;

        if (memory.season == 10) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "seasonx";
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[1].stage = "seasonx";
        }

        if (memory.build == 11.31 || memory.build == 11.40) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "Winter19";
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[1].stage = "Winter19";
        }

        if (memory.build == 19.01) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "winter2021";
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://discordapp.com";
            contentpages.subgameinfo.battleroyale.image = "https://discordapp.com";
            contentpages.specialoffervideo.bSpecialOfferEnabled = "true";
        }

        if (memory.season == 20) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";
        }

        if (memory.season == 21) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";

            if (memory.build == 21.10) {
                contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "season2100";
            }

            if (memory.build == 21.30) {
                contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";
                contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "season2130";
            }
        }

        if (memory.season == 22) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";
        }

        if (memory.season == 23) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";

            if (memory.build == 23.10) {
                contentpages.specialoffervideo.bSpecialOfferEnabled = "true";
            }
        }

        if (memory.season == 24) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";
        }

        if (memory.season == 25) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].backgroundimage = "https://unrealengine.com";
        }

        if (memory.season == 27) {
            contentpages.dynamicbackgrounds.backgrounds.backgrounds[0].stage = "rufus";
        }
    } catch {}

    return contentpages;
}

function getItemShop() {
    const catalog = JSON.parse(
        fs.readFileSync(path.join(__dirname, "..", "responses", "catalog.json")).toString()
    );

    const CatalogConfig = JSON.parse(
        fs.readFileSync(path.join(__dirname, "..", "Config", "catalog_config.json")).toString()
    );

    const todayAtMidnight = new Date();
    todayAtMidnight.setHours(24, 0, 0, 0);

    const todayOneMinuteBeforeMidnight = new Date(todayAtMidnight.getTime() - 60000);
    const isoDate = todayOneMinuteBeforeMidnight.toISOString();

    try {
        for (let value in CatalogConfig) {
            if (!Array.isArray(CatalogConfig[value].itemGrants)) continue;
            if (CatalogConfig[value].itemGrants.length == 0) continue;

            const CatalogEntry = {
                "devName": "",
                "offerId": "",
                "fulfillmentIds": [],
                "dailyLimit": -1,
                "weeklyLimit": -1,
                "monthlyLimit": -1,
                "categories": [],
                "prices": [{
                    "currencyType": "MtxCurrency",
                    "currencySubType": "",
                    "regularPrice": 0,
                    "finalPrice": 0,
                    "saleExpiration": "9999-12-02T01:12:00Z",
                    "basePrice": 0
                }],
                "meta": {
                    "SectionId": "Featured",
                    "TileSize": "Small"
                },
                "matchFilter": "",
                "filterWeight": 0,
                "appStoreId": [],
                "requirements": [],
                "offerType": "StaticPrice",
                "giftInfo": {
                    "bIsEnabled": true,
                    "forcedGiftBoxTemplateId": "",
                    "purchaseRequirements": [],
                    "giftRecordIds": []
                },
                "refundable": true,
                "metaInfo": [
                    {"key": "SectionId", "value": "Featured"},
                    {"key": "TileSize", "value": "Small"}
                ],
                "displayAssetPath": "",
                "itemGrants": [],
                "sortPriority": 0,
                "catalogGroupPriority": 0
            };

            let i = catalog.storefronts.findIndex(
                p => p.name == (
                    value.toLowerCase().startsWith("daily")
                        ? "BRDailyStorefront"
                        : "BRWeeklyStorefront"
                )
            );

            if (i == -1) continue;

            if (value.toLowerCase().startsWith("daily")) {
                CatalogEntry.sortPriority = -1;
            } else {
                CatalogEntry.meta.TileSize = "Normal";
                CatalogEntry.metaInfo[1].value = "Normal";
            }

            for (let itemGrant of CatalogConfig[value].itemGrants) {
                if (typeof itemGrant != "string") continue;
                if (itemGrant.length == 0) continue;

                CatalogEntry.requirements.push({
                    "requirementType": "DenyOnItemOwnership",
                    "requiredId": itemGrant,
                    "minQuantity": 1
                });

                CatalogEntry.itemGrants.push({
                    "templateId": itemGrant,
                    "quantity": 1
                });
            }

            CatalogEntry.prices = [{
                "currencyType": "MtxCurrency",
                "currencySubType": "",
                "regularPrice": CatalogConfig[value].price,
                "finalPrice": CatalogConfig[value].price,
                "saleExpiration": isoDate,
                "basePrice": CatalogConfig[value].price
            }];

            if (CatalogEntry.itemGrants.length > 0) {
                let uniqueIdentifier = crypto.createHash("sha1")
                    .update(`${JSON.stringify(CatalogConfig[value].itemGrants)}_${CatalogConfig[value].price}`)
                    .digest("hex");

                CatalogEntry.devName = uniqueIdentifier;
                CatalogEntry.offerId = uniqueIdentifier;

                catalog.storefronts[i].catalogEntries.push(CatalogEntry);
            }
        }
    } catch (error) {
        console.error("getItemShop error:", error);
    }

    return catalog;
}

function getOfferID(offerId) {
    const catalog = getItemShop();

    for (let storefront of catalog.storefronts) {
        let findOfferId = storefront.catalogEntries.find(i => i.offerId == offerId);

        if (findOfferId) {
            return {
                name: storefront.name,
                offerId: findOfferId
            };
        }
    }
}

function MakeID() {
    return uuid.v4();
}

function sendXmppMessageToAll(body) {
    if (!global.Clients) return;

    if (typeof body == "object") body = JSON.stringify(body);

    global.Clients.forEach(ClientData => {
        ClientData.client.send(
            XMLBuilder.create("message")
                .attribute("from", `xmpp-admin@${global.xmppDomain}`)
                .attribute("xmlns", "jabber:client")
                .attribute("to", ClientData.jid)
                .element("body", body)
                .up()
                .toString()
        );
    });
}

function sendXmppMessageToId(body, toAccountId) {
    if (!global.Clients) return;

    if (typeof body == "object") body = JSON.stringify(body);

    let receiver = global.Clients.find(i => i.accountId == toAccountId);
    if (!receiver) return;

    receiver.client.send(
        XMLBuilder.create("message")
            .attribute("from", `xmpp-admin@${global.xmppDomain}`)
            .attribute("to", receiver.jid)
            .attribute("xmlns", "jabber:client")
            .element("body", body)
            .up()
            .toString()
    );
}

function getPresenceFromUser(fromId, toId, offline) {
    if (!global.Clients) return;

    let SenderData = global.Clients.find(i => i.accountId == fromId);
    let ClientData = global.Clients.find(i => i.accountId == toId);

    if (!SenderData || !ClientData) return;

    let xml = XMLBuilder.create("presence")
        .attribute("to", ClientData.jid)
        .attribute("xmlns", "jabber:client")
        .attribute("from", SenderData.jid)
        .attribute("type", offline ? "unavailable" : "available");

    if (SenderData.lastPresenceUpdate.away) {
        xml = xml.element("show", "away")
            .up()
            .element("status", SenderData.lastPresenceUpdate.status)
            .up();
    } else {
        xml = xml.element("status", SenderData.lastPresenceUpdate.status).up();
    }

    ClientData.client.send(xml.toString());
}

async function registerUser(discordId, username, email, plainPassword) {
    email = email.toLowerCase();

    if (!username || !email || !plainPassword) {
        return { message: "Username, email, or password is required.", status: 400 };
    }

    if (await User.findOne({ email })) {
        return { message: "Email is already in use.", status: 400 };
    }

    const accountId = MakeID().replace(/-/ig, "");
    const matchmakingId = MakeID().replace(/-/ig, "");

    if (username.length >= 25) username = username.substring(0, 24);
    if (username.length < 3) username = username + "123";

    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    try {
        const createdUser = await User.create({
            created: new Date().toISOString(),
            discordId: discordId ? String(discordId) : MakeID(),
            accountId,
            username,
            username_lower: username.toLowerCase(),
            email,
            password: hashedPassword,
            matchmakingId
        });

        await Profile.create({
            created: createdUser.created,
            accountId: createdUser.accountId,
            profiles: profileManager.createProfiles(createdUser.accountId)
        });

        await Friends.create({
            created: createdUser.created,
            accountId: createdUser.accountId
        });

        profileManager.createUserStatsProfiles(createdUser.accountId);
    } catch (err) {
        console.error("registerUser error:", err);

        return {
            message: err.message || "An unknown error has occurred.",
            status: 400
        };
    }

    return {
        message: `Successfully created an account with the username ${username}`,
        status: 200
    };
}

async function createSAC(code, username, creator) {
    if (!code || !username) {
        return { message: "Code or Ingame Username is required.", status: 400 };
    }

    const account = await User.findOne({ username });

    if (account == null) {
        return { message: `${username} doesnt exist!`, status: 400 };
    }

    if (await SaCCodes.findOne({ code })) {
        return { message: `${code} already exists!`, status: 400 };
    }

    if (await SaCCodes.findOne({ owneraccountId: account.accountId })) {
        return {
            message: `${username} already has a Support-A-Creator code (${code})!`,
            status: 400
        };
    }

    const creatorprofile = await User.findOne({ discordId: creator });

    if (!creatorprofile) {
        return { message: "Creator account was not found.", status: 400 };
    }

    if (!/^[!-~]+$/.test(code)) {
        return { message: "The code contains unsupported characters!", status: 400 };
    }

    try {
        await SaCCodes.create({
            created: new Date().toISOString(),
            createdby: creatorprofile.accountId,
            owneraccountId: account.accountId,
            code,
            code_lower: code.toLowerCase(),
            code_higher: code.toUpperCase()
        });
    } catch (error) {
        return { message: error.message || String(error), status: 400 };
    }

    return {
        message: "You successfully created an Support a Creator Code!",
        status: 200
    };
}

function PlaylistNames(playlist) {
    switch (playlist) {
        case "2": return "Playlist_DefaultSolo";
        case "10": return "Playlist_DefaultDuo";
        case "9": return "Playlist_DefaultSquad";
        case "50": return "Playlist_50v50";
        case "11": return "Playlist_50v50";
        case "13": return "Playlist_HighExplosives_Squads";
        case "22": return "Playlist_5x20";
        case "36": return "Playlist_Blitz_Solo";
        case "37": return "Playlist_Blitz_Duos";
        case "19": return "Playlist_Blitz_Squad";
        case "33": return "Playlist_Carmine";
        case "32": return "Playlist_Fortnite";
        case "23": return "Playlist_HighExplosives_Solo";
        case "24": return "Playlist_HighExplosives_Squads";
        case "44": return "Playlist_Impact_Solo";
        case "45": return "Playlist_Impact_Duos";
        case "46": return "Playlist_Impact_Squads";
        case "35": return "Playlist_Playground";
        case "30": return "Playlist_SkySupply";
        case "42": return "Playlist_SkySupply_Duos";
        case "43": return "Playlist_SkySupply_Squads";
        case "41": return "Playlist_Snipers";
        case "39": return "Playlist_Snipers_Solo";
        case "40": return "Playlist_Snipers_Duos";
        case "26": return "Playlist_SolidGold_Solo";
        case "27": return "Playlist_SolidGold_Squads";
        case "28": return "Playlist_ShowdownAlt_Solo";
        case "solo": return "2";
        case "duo": return "10";
        case "squad": return "9";
        default: return playlist;
    }
}

function DecodeBase64(str) {
    return Buffer.from(str, "base64").toString();
}

function UpdateTokens() {
    fs.writeFileSync(
        "./tokenManager/tokens.json",
        JSON.stringify({
            accessTokens: global.accessTokens,
            refreshTokens: global.refreshTokens,
            clientTokens: global.clientTokens
        }, null, 2)
    );
}

module.exports = {
    sleep,
    GetVersionInfo,
    getContentPages,
    getItemShop,
    getOfferID,
    MakeID,
    sendXmppMessageToAll,
    sendXmppMessageToId,
    getPresenceFromUser,
    registerUser,
    createSAC,
    PlaylistNames,
    DecodeBase64,
    UpdateTokens
};
