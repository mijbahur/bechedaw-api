import { connectToMongoDB } from "./config/db.ts";
import { env } from "./config/env.ts";
import { ensureIndexes } from "./config/indexes.ts";

async function startServer() {
    await connectToMongoDB();
    await ensureIndexes();
    const { default: app } = await import("./app.ts");
    app.listen(env.PORT, () => {
        console.log(`API server listening on port ${env.PORT}`);
    });
}

startServer().catch((error: unknown) => {
    console.error("Failed to start API server", error);
    process.exitCode = 1;
});