import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const progressPath = path.join(projectRoot, "drawing-progress.json");
const emptyProgress = JSON.stringify({ version: 1, seen: {} }, null, 2);

function progressPlugin(): Plugin {
  return {
    name: "progress-json",
    configureServer(server) {
      server.middlewares.use(progressMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(progressMiddleware);
    },
  };
}

function progressMiddleware(
  req: { method?: string; url?: string },
  res: {
    statusCode: number;
    setHeader: (name: string, value: string) => void;
    end: (body?: string) => void;
  },
  next: () => void,
) {
  const url = req.url?.split("?")[0];
  if (url !== "/api/progress") {
    next();
    return;
  }

  void (async () => {
    if (req.method === "GET") {
      let body = emptyProgress;
      try {
        body = await fs.readFile(progressPath, "utf8");
      } catch (error) {
        if ((error as { code?: string }).code !== "ENOENT") throw error;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(body);
      return;
    }

    if (req.method === "PUT") {
      const raw = await readRequestBody(req as NodeJS.ReadableStream);
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Progress must be an object.");
      }
      const seen = (parsed as { seen?: unknown }).seen;
      if (!seen || typeof seen !== "object") {
        throw new Error("Progress must include a seen map.");
      }
      const next = { version: 1 as const, seen };
      await fs.writeFile(progressPath, JSON.stringify(next, null, 2), "utf8");
      res.statusCode = 204;
      res.end();
      return;
    }

    res.statusCode = 405;
    res.end();
  })().catch((error: unknown) => {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Progress request failed.",
      }),
    );
  });
}

function readRequestBody(stream: NodeJS.ReadableStream): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    });
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    stream.on("error", reject);
  });
}

export default defineConfig({
  plugins: [react(), progressPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
});
