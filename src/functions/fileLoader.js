const { readdirSync, statSync } = require("node:fs");
const path = require("node:path");

function getJsFiles(dir) {
  if (!statSync(dir, { throwIfNoEntry: false })) return [];

  const files = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...getJsFiles(fullPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(fullPath);
    }
  }

  return files;
}

module.exports = { getJsFiles };
