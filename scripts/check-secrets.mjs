import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const failures = [];

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (entry.isFile()) acc.push(full);
  }
  return acc;
}

let secretValue = "";
const envPath = path.join(root, ".env.local");
if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, "utf8");
  const match = envText.match(/^\s*POLZA_API_KEY\s*=\s*(.+?)\s*$/m);
  if (match) secretValue = match[1].replace(/^['"]|['"]$/g, "");
}

const clientBundleDir = path.join(root, ".next", "static");
const clientFiles = walkFiles(clientBundleDir).filter((f) => /\.(js|css|map|txt|json)$/.test(f));
if (clientFiles.length === 0) {
  failures.push("Не найдены файлы клиентского bundle .next/static — сначала выполните npm run build");
}

const forbiddenNeedles = [
  { label: "имя серверной переменной POLZA_API_KEY", value: "POLZA_API_KEY" },
  {
    label: "системный промпт сервера",
    value: "Ты анализируешь текстовые расшифровки рабочих встреч"
  },
  {
    label: "серверный вызов Polza",
    value: "polza.ai/api/v1/chat/completions"
  },
  {
    label: "эталонный разбор «Ладьи»",
    value: "Команда подтвердила запуск «Ладьи» 18 октября без расширения"
  },
  {
    label: "эталонный разбор «Пульса»",
    value: "Команда обсудила восемь интервью с опытными пользователями «Пульса»"
  },
  {
    label: "эталонный разбор «Маршрута»",
    value: "Команда разобрала потери пользователей на экране выбора интересов в «Маршруте». Основные проблемы"
  },
  { label: "тестовые fixtures", value: "referenceSummary" }
];

if (secretValue) forbiddenNeedles.push({ label: "значение POLZA_API_KEY", value: secretValue });

for (const file of clientFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const needle of forbiddenNeedles) {
    if (content.includes(needle.value)) {
      failures.push(`В клиентском файле ${path.relative(root, file)} найдено: ${needle.label}`);
    }
  }
}

const publicDir = path.join(root, "public");
for (const file of walkFiles(publicDir)) {
  if (!secretValue) continue;
  if (fs.readFileSync(file, "utf8").includes(secretValue)) {
    failures.push(`Секрет найден в public/: ${path.relative(root, file)}`);
  }
}

const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter(Boolean);
for (const forbiddenTracked of [".env.local", ".next", "node_modules"]) {
  if (tracked.some((f) => f === forbiddenTracked || f.startsWith(`${forbiddenTracked}/`))) {
    failures.push(`В Git отслеживается запрещённый путь: ${forbiddenTracked}`);
  }
}

if (secretValue) {
  for (const file of tracked) {
    const full = path.join(root, file);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const content = fs.readFileSync(full, "utf8");
    if (content.includes(secretValue)) {
      failures.push(`Значение секрета найдено в отслеживаемом файле Git: ${file}`);
    }
  }
  try {
    execFileSync("git", ["check-ignore", "-q", ".env.local"], { cwd: root });
  } catch {
    failures.push(".env.local не исключён через .gitignore");
  }
}

if (failures.length > 0) {
  console.error("SECURITY CHECK FAILED:\n" + failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}

console.log(
  `SECURITY CHECK PASSED: проверено ${clientFiles.length} файлов клиентского bundle, ${tracked.length} отслеживаемых файлов Git и каталог public/. Секрет, имя серверного ключа, серверный модуль и эталоны в клиенте отсутствуют.`
);
