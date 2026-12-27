// Writes files.js: the list of files the app keeps for offline play. Run "npm run files" after adding or removing a file.
import { readdirSync, writeFileSync } from "node:fs";

const files = ["./", "manifest.webmanifest"];
for (const folder of ["css", "js", "img", "img/cards", "fonts", "sounds"]) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.endsWith(".txt")) files.push(`${folder}/${entry.name}`);
  }
}
writeFileSync("files.js", `// Written by "npm run files", don't edit by hand.\nself.FILES = ${JSON.stringify(files, null, 2)};\n`);
console.log(files.length + " files");
