#!/usr/bin/env node
/**
 * Travel Diary · 往 data/trips.json 追加或更新一条旅程记录
 *
 * 用法：
 *   node scripts/add-trip.mjs --city "京都" --en Kyoto --country "日本 · 关西" \
 *     --start 2026-12-03 --end 2026-12-07 --tags "红叶,寺院" \
 *     --summary "一句话" --note "正文" --image D:\photos\a.jpg --image D:\photos\b.mp4
 *
 * 选项：
 *   --city      必填，城市中文名
 *   --en        英文名
 *   --country   国家 / 地区
 *   --start     必填，YYYY-MM-DD（决定归到哪个月）
 *   --end       结束日期，缺省等于 --start
 *   --tags      逗号分隔
 *   --summary   一句话 TL;DR
 *   --note      文字说明（可用 \n 换行）
 *   --image     本地媒体路径，可重复；图片复制到 assets/images/，视频复制到 assets/media/
 *   --id        指定 id（默认 trip_YYYY_MM_slug）
 *   --replace   若 id 已存在则覆盖
 *   --dry-run   只打印结果，不写文件
 */

import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILE = path.join(ROOT, "data", "trips.json");
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg"]);
const VIDEO_EXT = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogv"]);

function parseArgs(argv) {
  const out = { image: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    if (key === "replace" || key === "dry-run" || key === "help") {
      out[key === "dry-run" ? "dryRun" : key] = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      out[key] = true;
      continue;
    }
    i += 1;
    if (key === "image") out.image.push(value);
    else out[key] = value;
  }
  return out;
}

const slugify = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase() || "trip";

function usage() {
  console.log(`Travel Diary · add-trip
  node scripts/add-trip.mjs --city 京都 --start 2026-12-03 [--en Kyoto] [--country "日本 · 关西"]
    [--end 2026-12-07] [--tags "红叶,寺院"] [--summary "..."] [--note "..."] [--image file.jpg ...]
    [--id custom-id] [--replace] [--dry-run]`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  if (!args.city || typeof args.city !== "string") throw new Error("缺少 --city");
  if (!args.start || !/^\d{4}-\d{2}-\d{2}$/.test(args.start)) throw new Error("缺少或格式错误的 --start（YYYY-MM-DD）");
  const end = typeof args.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.end) ? args.end : args.start;
  if (end < args.start) throw new Error("--end 不能早于 --start");

  const raw = await readFile(DATA_FILE, "utf8");
  const data = JSON.parse(raw);
  data.trips = Array.isArray(data.trips) ? data.trips : [];

  const [year, month] = args.start.split("-");
  const id = typeof args.id === "string" && args.id ? args.id : `trip_${year}_${month}_${slugify(args.en || args.city)}`;

  const media = [];
  for (const file of args.image) {
    const abs = path.resolve(process.cwd(), file);
    if (!existsSync(abs)) throw new Error(`找不到文件：${file}`);
    const ext = path.extname(abs).toLowerCase();
    const isVideo = VIDEO_EXT.has(ext);
    if (!isVideo && !IMAGE_EXT.has(ext)) throw new Error(`不支持的媒体格式：${ext}`);
    const dir = isVideo ? "assets/media" : "assets/images";
    await mkdir(path.join(ROOT, dir), { recursive: true });
    const base = `${slugify(args.en || args.city)}-${Date.now().toString(36)}${ext}`;
    const rel = `${dir}/${base}`;
    if (!args.dryRun) await copyFile(abs, path.join(ROOT, rel));
    media.push({
      id: `${id}_${slugify(path.basename(base, ext))}`,
      type: isVideo ? "video" : "image",
      src: rel,
      caption: "",
      alt: args.city
    });
  }

  const trip = {
    id,
    city: String(args.city).trim(),
    cityEn: typeof args.en === "string" ? args.en.trim() : "",
    country: typeof args.country === "string" ? args.country.trim() : "",
    start: args.start,
    end,
    summary: typeof args.summary === "string" ? args.summary.trim() : "",
    note: typeof args.note === "string" ? args.note.replace(/\\n/g, "\n") : "",
    tags: typeof args.tags === "string" ? args.tags.split(/[,，、]/).map((t) => t.trim()).filter(Boolean).slice(0, 8) : [],
    media
  };

  const existing = data.trips.findIndex((t) => t.id === id);
  if (existing >= 0 && !args.replace) {
    throw new Error(`id "${id}" 已存在；加 --replace 覆盖，或用 --id 指定新 id`);
  }
  if (existing >= 0) data.trips[existing] = trip;
  else data.trips.push(trip);

  data.trips.sort((a, b) => (a.start === b.start ? 0 : a.start < b.start ? 1 : -1));
  data.meta = { ...(data.meta || {}), version: new Date().toISOString().slice(0, 10) };

  if (args.dryRun) {
    console.log(JSON.stringify(trip, null, 2));
    return;
  }
  await writeFile(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`${existing >= 0 ? "已更新" : "已追加"}：${trip.city}（${trip.start} → ${trip.end}），共 ${data.trips.length} 段旅程。`);
  console.log("记得 git add data/trips.json assets && git commit && git push，别人才能看到。");
}

main().catch((err) => {
  console.error(`add-trip 失败：${err.message}`);
  process.exitCode = 1;
});
