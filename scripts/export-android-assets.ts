#!/usr/bin/env node

/**
 * Exports all Quotient JSON content into a pre-indexed SQLite database
 * (`quotient_content.db`) with FTS5 full-text search for bundling inside
 * the Quotient Android APK (`assets/databases/quotient_content.db`).
 *
 * Usage:
 *   yarn export:android
 *   yarn export:android --out ../Quotient-Android/app/src/main/assets
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

import { courses } from "../content/courses";
import { modules } from "../content/modules";
import { lessons } from "../content/lessons";
import { roadmaps } from "../content/roadmaps";
import { glossaryTerms } from "../content/ai/glossary";
import { promptTemplates } from "../content/ai/prompts";
import {
  COURSE_URL_CATEGORY,
  PROBLEM_COURSE_SLUGS,
  QUESTION_TECH_CATEGORY,
} from "../content/categories";
import type { ContentBlock } from "../types";

function parseOutDir(): string {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out");
  if (outIdx !== -1 && args[outIdx + 1]) {
    return path.resolve(process.cwd(), args[outIdx + 1]);
  }
  return path.resolve(process.cwd(), "..", "Quotient-Android", "app", "src", "main", "assets");
}

function extractBlockPlainText(blocks: ContentBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    if (!block?.data) continue;
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "quote":
        if (block.data.text) parts.push(block.data.text);
        break;
      case "callout":
        if (block.data.title) parts.push(block.data.title);
        if (block.data.text) parts.push(block.data.text);
        break;
      case "bullet-list":
      case "numbered-list":
        if (block.data.title) parts.push(block.data.title);
        if (Array.isArray(block.data.items)) parts.push(...block.data.items);
        break;
      case "key-terms":
        for (const t of block.data.terms ?? []) {
          if (t.term) parts.push(t.term);
          if (t.definition) parts.push(t.definition);
        }
        break;
      case "table":
        if (Array.isArray(block.data.headers)) parts.push(...block.data.headers);
        for (const row of block.data.rows ?? []) {
          if (Array.isArray(row)) parts.push(...row);
        }
        break;
      case "example":
      case "solution":
        if (block.data.title) parts.push(block.data.title);
        if (block.data.content) parts.push(block.data.content);
        break;
      case "exercise":
        if (block.data.title) parts.push(block.data.title);
        if (block.data.description) parts.push(block.data.description);
        if (Array.isArray(block.data.steps)) parts.push(...block.data.steps);
        break;
      case "checklist":
        if (block.data.title) parts.push(block.data.title);
        for (const item of block.data.items ?? []) {
          if (item.text) parts.push(item.text);
        }
        break;
      case "comparison-cards":
        if (block.data.title) parts.push(block.data.title);
        for (const card of block.data.cards ?? []) {
          if (card.title) parts.push(card.title);
          if (card.description) parts.push(card.description);
        }
        break;
      case "summary-box":
        if (block.data.title) parts.push(block.data.title);
        if (Array.isArray(block.data.points)) parts.push(...block.data.points);
        if (block.data.takeaway) parts.push(block.data.takeaway);
        break;
      case "faq-block":
        if (block.data.title) parts.push(block.data.title);
        for (const faq of block.data.items ?? []) {
          if (faq.question) parts.push(faq.question);
          if (faq.answer) parts.push(faq.answer);
        }
        break;
      default:
        break;
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function main() {
  const assetsDir = parseOutDir();
  const dbDir = path.join(assetsDir, "databases");
  fs.mkdirSync(dbDir, { recursive: true });

  const dbPath = path.join(dbDir, "quotient_content.db");
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    PRAGMA synchronous = OFF;

    CREATE TABLE meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE courses (
      slug TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      order_num INTEGER NOT NULL,
      category TEXT NOT NULL,
      url_category TEXT NOT NULL,
      is_problem INTEGER NOT NULL,
      is_question_answer INTEGER NOT NULL,
      module_slugs_json TEXT NOT NULL
    );
    CREATE INDEX idx_courses_url_cat ON courses(url_category, order_num);

    CREATE TABLE modules (
      id TEXT NOT NULL,
      slug TEXT NOT NULL,
      course_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      long_description TEXT,
      order_num INTEGER NOT NULL,
      difficulty TEXT NOT NULL,
      estimated_hours REAL NOT NULL,
      icon TEXT NOT NULL,
      url_category TEXT NOT NULL,
      tags_json TEXT NOT NULL,
      lesson_slugs_json TEXT NOT NULL,
      is_optional INTEGER NOT NULL,
      skip_label TEXT,
      prerequisites_json TEXT NOT NULL,
      what_you_learn_json TEXT NOT NULL,
      PRIMARY KEY (course_slug, slug)
    );
    CREATE INDEX idx_modules_course ON modules(course_slug, order_num);

    CREATE TABLE lessons (
      id TEXT NOT NULL,
      slug TEXT NOT NULL,
      module_slug TEXT NOT NULL,
      course_slug TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      order_num INTEGER NOT NULL,
      difficulty TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL,
      tags_json TEXT NOT NULL,
      technology TEXT,
      prerequisites_json TEXT NOT NULL,
      is_optional INTEGER NOT NULL,
      skip_label TEXT,
      blocks_json TEXT NOT NULL,
      related_lessons_json TEXT NOT NULL,
      related_glossary_json TEXT NOT NULL,
      further_reading_json TEXT NOT NULL,
      PRIMARY KEY (course_slug, module_slug, slug)
    );
    CREATE INDEX idx_lessons_module ON lessons(course_slug, module_slug, order_num);

    CREATE TABLE roadmaps (
      category TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      icon TEXT NOT NULL,
      audience TEXT,
      estimated_total TEXT,
      intro TEXT,
      stages_json TEXT NOT NULL
    );

    CREATE TABLE glossary (
      slug TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      term TEXT NOT NULL,
      phonetic TEXT,
      short_definition TEXT NOT NULL,
      full_definition TEXT NOT NULL,
      category TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      related_terms_json TEXT NOT NULL,
      learn_more_slug TEXT,
      examples_json TEXT NOT NULL,
      also_known_as_json TEXT NOT NULL
    );

    CREATE TABLE prompts (
      slug TEXT PRIMARY KEY,
      id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      template TEXT NOT NULL,
      example TEXT,
      tags_json TEXT NOT NULL,
      tips_json TEXT NOT NULL,
      is_starter INTEGER NOT NULL
    );

    CREATE VIRTUAL TABLE search_fts USING fts5(
      kind,
      title,
      subtitle,
      category,
      course_slug,
      module_slug,
      slug,
      body_text,
      tokenize='unicode61'
    );
  `);

  const problemSet = new Set(PROBLEM_COURSE_SLUGS);

  const insertCourse = db.prepare(`
    INSERT OR REPLACE INTO courses (
      slug, id, title, subtitle, description, icon, color, order_num,
      category, url_category, is_problem, is_question_answer, module_slugs_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertModule = db.prepare(`
    INSERT OR REPLACE INTO modules (
      id, slug, course_slug, title, description, long_description, order_num,
      difficulty, estimated_hours, icon, url_category, tags_json, lesson_slugs_json,
      is_optional, skip_label, prerequisites_json, what_you_learn_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLesson = db.prepare(`
    INSERT OR REPLACE INTO lessons (
      id, slug, module_slug, course_slug, title, description, order_num,
      difficulty, estimated_minutes, tags_json, technology, prerequisites_json,
      is_optional, skip_label, blocks_json, related_lessons_json,
      related_glossary_json, further_reading_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRoadmap = db.prepare(`
    INSERT OR REPLACE INTO roadmaps (
      category, id, slug, title, description, icon, audience,
      estimated_total, intro, stages_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertGlossary = db.prepare(`
    INSERT OR REPLACE INTO glossary (
      slug, id, term, phonetic, short_definition, full_definition, category,
      difficulty, related_terms_json, learn_more_slug, examples_json, also_known_as_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPrompt = db.prepare(`
    INSERT OR REPLACE INTO prompts (
      slug, id, title, description, category, difficulty, template,
      example, tags_json, tips_json, is_starter
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSearch = db.prepare(`
    INSERT INTO search_fts (
      kind, title, subtitle, category, course_slug, module_slug, slug, body_text
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec("BEGIN");

  for (const c of courses) {
    const urlCategory = c.urlCategory ?? COURSE_URL_CATEGORY[c.slug] ?? c.category ?? "general";
    const isProblem = problemSet.has(c.slug) || c.category === "problems" ? 1 : 0;
    const isQA = c.isQuestionAnswer || c.category === "question-answers" ? 1 : 0;

    insertCourse.run(
      c.slug ?? "",
      c.id ?? c.slug ?? "",
      c.title ?? "",
      c.subtitle ?? "",
      c.description ?? "",
      c.icon ?? "📘",
      c.color ?? "blue",
      c.order ?? 0,
      c.category ?? urlCategory,
      urlCategory,
      isProblem,
      isQA,
      JSON.stringify(c.moduleSlugs ?? [])
    );

    insertSearch.run(
      isProblem ? "problem-course" : isQA ? "qa-section" : "course",
      c.title ?? "",
      c.subtitle ?? "",
      urlCategory,
      c.slug ?? "",
      "",
      c.slug ?? "",
      c.description ?? ""
    );
  }

  for (const m of modules) {
    const courseSlug = m.courseSlug ?? "general";
    const urlCategory =
      m.urlCategory ??
      (courseSlug === "question-answers"
        ? (QUESTION_TECH_CATEGORY[m.slug] ?? "general")
        : (COURSE_URL_CATEGORY[courseSlug] ?? "general"));

    insertModule.run(
      m.id ?? m.slug ?? "",
      m.slug ?? "",
      courseSlug,
      m.title ?? "",
      m.description ?? "",
      m.longDescription ?? null,
      m.order ?? 0,
      m.difficulty ?? "beginner",
      m.estimatedHours ?? 0,
      m.icon ?? "📂",
      urlCategory,
      JSON.stringify(m.tags ?? []),
      JSON.stringify(m.lessonSlugs ?? []),
      m.isOptional ? 1 : 0,
      m.skipLabel ?? null,
      JSON.stringify(m.prerequisites ?? []),
      JSON.stringify(m.whatYouLearn ?? [])
    );

    insertSearch.run(
      courseSlug === "cheatsheet"
        ? "cheatsheet"
        : courseSlug === "question-answers"
          ? "qa-topic"
          : "module",
      m.title ?? "",
      m.description ?? "",
      urlCategory,
      courseSlug,
      m.slug ?? "",
      m.slug ?? "",
      `${(m.tags ?? []).join(" ")} ${m.longDescription ?? ""}`.trim()
    );
  }

  const seenLessons = new Set<string>();
  for (const l of lessons) {
    const courseSlug = l.courseSlug ?? "general";
    const moduleSlug = l.moduleSlug ?? "general";
    const lessonKey = `${courseSlug}::${moduleSlug}::${l.slug ?? ""}`;
    if (seenLessons.has(lessonKey)) continue;
    seenLessons.add(lessonKey);
    const urlCategory =
      courseSlug === "question-answers"
        ? (QUESTION_TECH_CATEGORY[moduleSlug] ?? "general")
        : (COURSE_URL_CATEGORY[courseSlug] ?? "general");

    insertLesson.run(
      l.id ?? l.slug ?? "",
      l.slug ?? "",
      moduleSlug,
      courseSlug,
      l.title ?? "",
      l.description ?? "",
      l.order ?? 0,
      l.difficulty ?? "beginner",
      l.estimatedMinutes ?? 5,
      JSON.stringify(l.tags ?? []),
      l.technology ?? null,
      JSON.stringify(l.prerequisites ?? []),
      l.isOptional ? 1 : 0,
      l.skipLabel ?? null,
      JSON.stringify(l.blocks ?? []),
      JSON.stringify(l.relatedLessons ?? []),
      JSON.stringify(l.relatedGlossaryTerms ?? []),
      JSON.stringify(l.furtherReading ?? [])
    );

    const kind =
      courseSlug === "question-answers"
        ? "qa"
        : courseSlug === "cheatsheet"
          ? "cheatsheet"
          : problemSet.has(courseSlug)
            ? "problem"
            : "lesson";

    insertSearch.run(
      kind,
      l.title ?? "",
      l.description ?? "",
      urlCategory,
      courseSlug,
      moduleSlug,
      l.slug ?? "",
      `${(l.tags ?? []).join(" ")} ${extractBlockPlainText(l.blocks ?? [])}`.trim()
    );
  }

  for (const r of roadmaps) {
    insertRoadmap.run(
      r.category ?? "general",
      r.id ?? r.category ?? "roadmap",
      r.slug ?? "roadmap",
      r.title ?? "",
      r.description ?? "",
      r.icon ?? "🗺️",
      r.audience ?? null,
      r.estimatedTotal ?? null,
      r.intro ?? null,
      JSON.stringify(r.stages ?? [])
    );
  }

  for (const g of glossaryTerms) {
    insertGlossary.run(
      g.slug ?? "",
      g.id ?? g.slug ?? "",
      g.term ?? "",
      g.phonetic ?? null,
      g.shortDefinition ?? "",
      g.fullDefinition ?? "",
      g.category ?? "core-concepts",
      g.difficulty ?? "beginner",
      JSON.stringify(g.relatedTerms ?? []),
      g.learnMoreSlug ?? null,
      JSON.stringify(g.examples ?? []),
      JSON.stringify(g.alsoKnownAs ?? [])
    );

    insertSearch.run(
      "glossary",
      g.term ?? "",
      g.shortDefinition ?? "",
      "ai",
      "ai-glossary",
      g.category ?? "core-concepts",
      g.slug ?? "",
      `${g.fullDefinition ?? ""} ${(g.alsoKnownAs ?? []).join(" ")}`.trim()
    );
  }

  for (const p of promptTemplates) {
    insertPrompt.run(
      p.slug ?? "",
      p.id ?? p.slug ?? "",
      p.title ?? "",
      p.description ?? "",
      p.category ?? "writing",
      p.difficulty ?? "beginner",
      p.template ?? "",
      p.example ?? null,
      JSON.stringify(p.tags ?? []),
      JSON.stringify(p.tips ?? []),
      p.isStarter ? 1 : 0
    );

    insertSearch.run(
      "prompt",
      p.title ?? "",
      p.description ?? "",
      "ai",
      "ai-prompts",
      p.category ?? "writing",
      p.slug ?? "",
      `${p.template ?? ""} ${(p.tags ?? []).join(" ")}`.trim()
    );
  }

  const contentHash = crypto
    .createHash("sha256")
    .update(
      `${courses.length}:${modules.length}:${lessons.length}:${roadmaps.length}:${glossaryTerms.length}:${promptTemplates.length}`
    )
    .digest("hex")
    .slice(0, 16);

  const insertMeta = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
  insertMeta.run("schema_version", "1");
  insertMeta.run("content_hash", contentHash);
  insertMeta.run("generated_at", new Date().toISOString());
  insertMeta.run(
    "counts",
    JSON.stringify({
      courses: courses.length,
      modules: modules.length,
      lessons: lessons.length,
      roadmaps: roadmaps.length,
      glossary: glossaryTerms.length,
      prompts: promptTemplates.length,
    })
  );

  db.exec("COMMIT");
  db.exec("ANALYZE;");
  db.close();

  const stats = fs.statSync(dbPath);
  console.log(
    `Exported ${dbPath} (${(stats.size / (1024 * 1024)).toFixed(2)} MB) — ` +
      `${courses.length} courses, ${modules.length} modules, ${lessons.length} lessons, ` +
      `${roadmaps.length} roadmaps, ${glossaryTerms.length} glossary, ${promptTemplates.length} prompts.`
  );
}

main();
