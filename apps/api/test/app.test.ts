import { demoMark } from "@cad-ai/parts";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { demoAssistant } from "../src/demoAssistant";

const app = createApp({ assistant: demoAssistant, mode: "demo", webOrigin: "http://localhost:3100" });

const post = (path: string, body: unknown) =>
  app.request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const part = {
  templateId: "l-bracket",
  material: "mild-steel",
  params: { widthMm: 40, uprightMm: 60, baseMm: 50, thicknessMm: 2, innerRadiusMm: 2, holeDiameterMm: 5 },
};

async function propose(content: string, current: unknown = null) {
  const body = await (await post("/chat", { messages: [{ role: "user", content }], current })).text();
  const data = /event: part_proposal\ndata: (.*)/.exec(body)?.[1];
  return data ? JSON.parse(data) : null;
}

describe("api", () => {
  it("answers the health check", async () => {
    expect(await (await app.request("/health")).json()).toEqual({ status: "ok" });
  });

  it("builds a bracket", async () => {
    const response = await post("/parts/build", part);
    expect(response.status).toBe(200);
    expect((await response.json()).flat.lengthMm).toBeCloseTo(106.5239, 3);
  });

  it("names the size that has to change", async () => {
    const response = await post("/parts/build", { ...part, params: { ...part.params, widthMm: 5 } });
    expect(response.status).toBe(422);
    expect((await response.json()).issues[0].key).toBe("widthMm");
  });

  it("exports unchecked parts only as a marked demo", async () => {
    for (const format of ["dxf", "step"]) {
      expect((await post("/parts/export", { ...part, format })).status).toBe(422);
      const demo = await post("/parts/export", { ...part, format, demo: true });
      expect(demo.headers.get("Content-Disposition")).toContain("DEMO-");
      expect(await demo.text()).toContain(demoMark);
    }
  });

  it("rejects an unreadable chat request", async () => {
    expect((await post("/chat", { messages: [] })).status).toBe(400);
  });
});

describe("demo assistant", () => {
  it("reads stated sizes and converts units", async () => {
    const proposal = await propose("A stainless shelf, 12 in wide and 150mm deep, 2 mm thick");
    expect(proposal).toMatchObject({
      templateId: "wall-shelf",
      material: "stainless-steel",
      params: { widthMm: 304.8, depthMm: 150, thicknessMm: 2 },
      convertedFrom: { widthMm: "12 in" },
    });
    expect(proposal.missing).toContain("backMm");
  });

  it("does not guess vague sizes or sizes without a unit", async () => {
    expect((await propose("a bracket about 300 mm wide")).params).toEqual({});
    expect((await propose("a bracket 300 wide")).params).toEqual({});
  });

  it("keeps values edited in the form", async () => {
    const proposal = await propose("make it 80 mm wide", part);
    expect(proposal.params).toEqual({ ...part.params, widthMm: 80 });
  });

  it("does not force a template", async () => {
    expect(await propose("I want a chair")).toBeNull();
  });
});
