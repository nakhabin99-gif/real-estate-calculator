import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { BASE_LEVERS } from "../src/engine/types";
import { DEMO_PROJECT } from "../src/lib/demo-project";
import { FIELD_GROUPS } from "../src/lib/fields";
import { assumptionsSchema, leversSchema } from "../src/lib/schema";
import { DEFAULT_PASSWORD, getDb, seedProject } from "../src/server/db";
import { readProject, saveProject } from "../src/server/projects";
import { createScenario, deleteScenario, listScenarios } from "../src/server/scenarios";
import { signIn, signOut, userByToken } from "../src/server/session";

const dir = mkdtempSync(path.join(tmpdir(), "pulse-"));
process.env.DATA_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("сервер", () => {
  it("создаёт пользователей и демо-проект при первом запуске", () => {
    expect(readProject(getDb())).toEqual(DEMO_PROJECT);
    for (const login of ["owner", "cfo", "sales"]) expect(signIn(getDb(), login, DEFAULT_PASSWORD)).toBeTruthy();
  });

  it("проверяет пароль и завершает сессию", () => {
    const db = getDb();
    expect(signIn(db, "owner", "wrong")).toBeNull();
    expect(signIn(db, "nobody", DEFAULT_PASSWORD)).toBeNull();
    const token = signIn(db, "owner", DEFAULT_PASSWORD)!;
    expect(userByToken(db, token)?.role).toBe("owner");
    signOut(db, token);
    expect(userByToken(db, token)).toBeNull();
  });

  it("сохраняет допущения и факт", () => {
    const db = getDb();
    const changed = structuredClone(DEMO_PROJECT);
    changed.sales.paceBeforeRnvM2 = 555;
    changed.actuals = changed.actuals.slice(0, 3);
    saveProject(db, changed, 1);
    expect(readProject(db)).toEqual(changed);
  });

  it("сохраняет и удаляет сценарии", () => {
    const db = getDb();
    const id = createScenario(db, "Скидка 5%", { ...BASE_LEVERS, discountPct: 5 }, 2);
    expect(listScenarios(db)).toMatchObject([{ name: "Скидка 5%", author: "Финансовый директор", levers: { discountPct: 5 } }]);
    expect(deleteScenario(db, id)).toBe(true);
    expect(listScenarios(db)).toEqual([]);
  });

  it("берёт начальные данные из project.local.json, в том числе с BOM из Блокнота", () => {
    const local = { ...DEMO_PROJECT, project: { ...DEMO_PROJECT.project, name: "Свой проект" } };
    writeFileSync(path.join(dir, "project.local.json"), "\uFEFF" + JSON.stringify(local));
    expect(seedProject().project.name).toBe("Свой проект");
    writeFileSync(path.join(dir, "project.local.json"), JSON.stringify({ project: {} }));
    expect(() => seedProject()).toThrow(/project\.local\.json/);
  });
});

describe("проверка входных данных", () => {
  it("принимает демо-проект и базовые параметры", () => {
    expect(assumptionsSchema.parse(DEMO_PROJECT)).toEqual(DEMO_PROJECT);
    expect(leversSchema.parse(BASE_LEVERS)).toEqual(BASE_LEVERS);
  });

  it.each([
    ["РНВ раньше старта ПФ", (a: typeof DEMO_PROJECT) => (a.timeline.rnvMonth = "2023-01")],
    ["неверный месяц", (a: typeof DEMO_PROJECT) => (a.timeline.pfStart = "2023-13")],
    ["отрицательный темп", (a: typeof DEMO_PROJECT) => (a.sales.paceBeforeRnvM2 = -1)],
    ["повтор месяца факта", (a: typeof DEMO_PROJECT) => a.actuals.push({ ...a.actuals[0] })],
  ])("отклоняет: %s", (_, patch) => {
    const broken = structuredClone(DEMO_PROJECT);
    patch(broken);
    expect(assumptionsSchema.safeParse(broken).success).toBe(false);
  });
});

describe("полнота допущений", () => {
  const fields = FIELD_GROUPS.flatMap((g) => g.fields);

  it("каждое допущение можно отредактировать в интерфейсе", () => {
    const { actuals: _actuals, covenants, ...sections } = DEMO_PROJECT;
    const { priceBands: _bands, ...rest } = covenants;
    const paths = Object.entries({ ...sections, covenants: rest }).flatMap(([section, values]) =>
      Object.keys(values).map((key) => `${section}.${key}`),
    );
    expect(fields.map((f) => f.path).sort()).toEqual(paths.sort());
  });

  it("каждое допущение описано в docs/assumptions.md", () => {
    const doc = readFileSync(path.join(import.meta.dirname, "..", "docs", "assumptions.md"), "utf8");
    expect(fields.filter((f) => !doc.includes(`| ${f.label} |`)).map((f) => f.label)).toEqual([]);
  });
});
