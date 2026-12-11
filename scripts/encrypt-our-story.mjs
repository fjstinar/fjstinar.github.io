#!/usr/bin/env node
/**
 * Encrypt scripts/our-story.source.json → assets/data/our-story.enc.json
 *
 * Usage (password is never written to the repo):
 *   OUR_STORY_PASSWORD='your-password' node scripts/encrypt-our-story.mjs
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const sourcePath = path.join(__dirname, "our-story.source.json");
const outPath = path.join(root, "assets", "data", "our-story.enc.json");

const password = process.env.OUR_STORY_PASSWORD;
if (!password) {
  console.error("Set OUR_STORY_PASSWORD in the environment (not in this repo).");
  process.exit(1);
}

if (!fs.existsSync(sourcePath)) {
  console.error(`Missing ${sourcePath} (gitignored — keep this file local only).`);
  process.exit(1);
}

const plaintext = fs.readFileSync(sourcePath, "utf8");
JSON.parse(plaintext);

const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(password, salt, 250000, 32, "sha256");
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
const tag = cipher.getAuthTag();

const payload = {
  v: 1,
  kdf: { name: "PBKDF2", iterations: 250000, hash: "SHA-256" },
  salt: salt.toString("base64"),
  iv: iv.toString("base64"),
  tag: tag.toString("base64"),
  ciphertext: encrypted.toString("base64"),
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");
console.log(`Wrote ${path.relative(root, outPath)}`);