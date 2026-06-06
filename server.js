const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png"
};

const defaultData = {
  employees: [],
  settings: {
    company: "Eco Park Sao Joaquim",
    panelTitle: "Mapa de ferias",
    bannerTitle: "Equipe organizada, ferias sem surpresa.",
    bannerText: "Cadastre funcionarios, acompanhe periodos e ajuste datas quando a operacao precisar.",
    loginCompany: "Eco Park Sao Joaquim",
    loginTitle: "Controle de Ferias",
    loginLead: "Organizacao profissional para periodos de ferias, retornos e ajustes da equipe.",
    loginCardTitle: "Entrar no painel",
    loginCardText: "Use seu usuario e senha autorizados para abrir o sistema.",
    primary: "#075c2f",
    accent: "#f7b719",
    logo: "☀",
    logoImage: "",
    loginImage: "assets/banner-contratando.jpeg",
    bannerImage: "assets/banner-eco-park.jpeg"
  }
};

const users = {
  "Julio&bruna": { password: "212722", role: "Dono", level: "owner" },
  "Gerencia": { password: "861143", role: "Gerencia", level: "manager" },
  "Gerência": { password: "861143", role: "Gerencia", level: "manager" },
  "admins": { password: "742915", role: "Acompanhamento", level: "viewer" }
};

const sessions = new Map();

function normalizeLogin(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function createToken() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

function currentSession(request) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  return sessions.get(token);
}

function readData() {
  try {
    const stored = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      employees: Array.isArray(stored.employees) ? stored.employees : [],
      settings: { ...defaultData.settings, ...(stored.settings || {}) }
    };
  } catch {
    return defaultData;
  }
}

function writeData(nextData) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(nextData, null, 2), "utf8");
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 8_000_000) request.destroy();
    });
    request.on("end", () => resolve(body ? JSON.parse(body) : {}));
    request.on("error", reject);
  });
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}

function serveFile(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const requestedPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] || "application/octet-stream",
      "Cache-Control": extension === ".html" ? "no-store" : "public, max-age=3600"
    });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  try {
    if (request.url === "/api/public-settings" && request.method === "GET") {
      sendJson(response, 200, { settings: readData().settings });
      return;
    }

    if (request.url === "/api/login" && request.method === "POST") {
      const incoming = await readBody(request);
      const accountEntry = Object.entries(users).find(([name, account]) => {
        return normalizeLogin(name) === normalizeLogin(incoming.username) && account.password === incoming.password;
      });

      if (!accountEntry) {
        sendJson(response, 401, { error: "Login ou senha incorretos." });
        return;
      }

      const token = createToken();
      const user = { username: accountEntry[0], role: accountEntry[1].role, level: accountEntry[1].level };
      sessions.set(token, user);
      sendJson(response, 200, { token, user });
      return;
    }

    if (request.url === "/api/data" && request.method === "GET") {
      if (!currentSession(request)) {
        sendJson(response, 401, { error: "Acesso nao autorizado." });
        return;
      }
      sendJson(response, 200, readData());
      return;
    }

    if (request.url === "/api/data" && request.method === "POST") {
      const session = currentSession(request);
      if (!session || !["owner", "manager"].includes(session.level)) {
        sendJson(response, 403, { error: "Sem permissao para alterar dados." });
        return;
      }

      const incoming = await readBody(request);
      const current = readData();
      const nextData = {
        employees: Array.isArray(incoming.employees) ? incoming.employees : current.employees,
        settings: session.level === "owner" && incoming.settings && typeof incoming.settings === "object"
          ? { ...current.settings, ...incoming.settings }
          : current.settings
      };
      writeData(nextData);
      sendJson(response, 200, nextData);
      return;
    }

    serveFile(request, response);
  } catch {
    sendJson(response, 500, { error: "Erro interno do servidor." });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Eco Park Ferias rodando em http://0.0.0.0:${PORT}`);
});
