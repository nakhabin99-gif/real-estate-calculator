// Локальный запуск одной командой: установка зависимостей и сборка при необходимости, старт, открытие браузера.
// Флаги: --no-browser, --smoke (проверить вход и выйти).
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const smoke = process.argv.includes("--smoke");
const openBrowser = !smoke && !process.argv.includes("--no-browser") && !process.env.NO_BROWSER;
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --disable-warning=ExperimentalWarning`.trim(),
};
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

function fail(message) {
  console.error(`\nОшибка: ${message}`);
  process.exit(1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  fail(`нужен Node.js 22.13 или новее, установлен ${process.versions.node}. Скачайте LTS: https://nodejs.org/`);
}

function hashOf(files) {
  const hash = createHash("sha256");
  for (const file of files) hash.update(file).update(readFileSync(file));
  return hash.digest("hex");
}

function listFiles(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const full = path.join(dir, name);
      return statSync(full).isDirectory() ? listFiles(full) : [full];
    });
}

const readStamp = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");

function step(title, command, args, options = {}) {
  console.log(`\n== ${title}`);
  const result = spawnSync(command, args, { stdio: "inherit", env, ...options });
  if (result.status !== 0) fail(`не удалось: ${title.toLowerCase()}. Сообщения выше объясняют причину.`);
}

function ensureDependencies() {
  const stampFile = path.join("node_modules", ".start-stamp");
  const stamp = hashOf(["package-lock.json"]);
  if (existsSync(nextBin) && readStamp(stampFile) === stamp) return;
  // shell нужен, чтобы на Windows найти npm.cmd
  step("Установка библиотек (только при первом запуске, нужен интернет)", "npm ci --no-audit --no-fund", [], { shell: true });
  writeFileSync(stampFile, stamp);
}

function ensureBuild() {
  const stampFile = path.join(".next", "start-stamp");
  const stamp = hashOf([...listFiles("src"), "package-lock.json", "next.config.ts", "tsconfig.json"]);
  if (existsSync(path.join(".next", "BUILD_ID")) && readStamp(stampFile) === stamp) return;
  step("Сборка приложения", process.execPath, [nextBin, "build"]);
  mkdirSync(".next", { recursive: true });
  writeFileSync(stampFile, stamp);
}

const listening = (port, host) =>
  new Promise((resolve) => {
    const socket = connect({ port, host });
    socket.setTimeout(1000);
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });

const portBusy = async (port) => (await listening(port, "127.0.0.1")) || (await listening(port, "::1"));

async function isThisApp(port) {
  try {
    const response = await fetch(`http://localhost:${port}/login`, { signal: AbortSignal.timeout(3000) });
    return (await response.text()).includes("Сценарное моделирование девелоперского проекта");
  } catch {
    return false;
  }
}

function open(url) {
  const [command, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => console.log(`Откройте в браузере: ${url}`));
  child.unref();
}

async function smokeCheck(url) {
  const login = await fetch(`${url}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ login: "owner", password: process.env.SEED_PASSWORD || "demo2026" }),
  });
  if (!login.ok) throw new Error(`вход не выполнен: HTTP ${login.status}`);
  const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
  for (const page of ["/", "/breakeven", "/overview", "/cashflow", "/assumptions"]) {
    const response = await fetch(url + page, { headers: { cookie }, redirect: "manual" });
    if (response.status !== 200) throw new Error(`${page}: HTTP ${response.status}`);
    console.log(`OK ${page}`);
  }
}

const preferred = Number(process.env.PORT) || 3000;
let port = preferred;
if (await portBusy(port)) {
  if (!smoke && (await isThisApp(port))) {
    console.log(`Приложение уже запущено: http://localhost:${port}`);
    if (openBrowser) open(`http://localhost:${port}`);
    process.exit(0);
  }
  while (port < preferred + 20 && (await portBusy(port))) port++;
  console.log(`Порт ${preferred} занят другой программой, используется ${port}.`);
}

ensureDependencies();
ensureBuild();

const url = `http://localhost:${port}`;
console.log("\n== Запуск");
const server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], { stdio: "inherit", env });
server.on("exit", (code) => process.exit(code ?? 0));

const deadline = Date.now() + 60_000;
while (!(await isThisApp(port))) {
  if (Date.now() > deadline) {
    server.kill();
    fail("сервер не ответил за 60 секунд");
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
}

if (smoke) {
  server.removeAllListeners("exit");
  let code = 0;
  try {
    await smokeCheck(url);
    console.log("Проверка запуска пройдена");
  } catch (error) {
    console.error(`Проверка запуска не пройдена: ${error.message}`);
    code = 1;
  }
  server.kill();
  process.exit(code);
}

console.log(`\n  Приложение работает: ${url}\n  Чтобы остановить, закройте это окно или нажмите Ctrl+C.\n`);
if (openBrowser) open(url);
