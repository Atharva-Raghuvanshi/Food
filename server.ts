import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Ensure history directory exists
  const historyDir = path.join(process.cwd(), "history");
  if (!fs.existsSync(historyDir)) {
    fs.mkdirSync(historyDir);
  }

  // API endpoint to save history
  app.post("/api/history", (req, res) => {
    const { data } = req.body;
    if (!data) {
      return res.status(400).json({ error: "No data provided" });
    }

    const filePath = path.join(historyDir, "nutrition_history.txt");
    
    // Write data to the file (overwrite or append? Let's overwrite with the full history for now as requested)
    fs.writeFileSync(filePath, data, "utf8");
    
    res.json({ status: "ok", message: "History saved successfully" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
