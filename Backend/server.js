import "dotenv/config";
import { createServer } from "node:http";
import app from "./src/app.js";
import connectDB from "./src/db/db.js";
import { initializeSockets } from "./src/sockets/index.js";

const port = Number(process.env.PORT) || 3000;

async function startServer() {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
        throw new Error("JWT_SECRET must be set to at least 32 characters");
    }

    await connectDB();
    const httpServer = createServer(app);
    initializeSockets(httpServer);
    httpServer.listen(port, () => {
        console.log(`Sahulat Services API listening on port ${port}`);
    });
}

startServer().catch(error => {
    console.error("Could not start the Sahulat Services API:", error.message);
    process.exitCode = 1;
});
