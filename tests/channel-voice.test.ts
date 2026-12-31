import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { getChannelVoice, getChannelVoiceSpeed, saveChannelVoice } from "../src/lib/channel-voice.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

/** Fake backend holding one channel. PATCH replaces settings, like the real one. */
function mockChannel(settings: unknown) {
  const state = { settings, patches: [] as unknown[] };
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      state.patches.push(body);
      state.settings = body.settings;
    }
    return Response.json({ id: "c1", name: "Test", settings: state.settings });
  }) as typeof fetch;
  return state;
}

test("saves voice and speed under the backend's keys and keeps other settings", async () => {
  const state = mockChannel({ visual_style: "flat", require_approval: false });
  const saved = await saveChannelVoice("c1", { voice: "bf_emma", speed: 1.2 });

  assert.deepEqual(state.patches, [
    { settings: { visual_style: "flat", require_approval: false, voice: "bf_emma", voice_speed: 1.2 } },
  ]);
  assert.equal(getChannelVoice(saved.settings), "bf_emma");
  assert.equal(getChannelVoiceSpeed(saved.settings), 1.2);
});

test("sends only what changed", async () => {
  const state = mockChannel({ voice: "am_adam", voice_speed: 0.94 });
  await saveChannelVoice("c1", { speed: 1 });
  assert.deepEqual(state.patches, [{ settings: { voice: "am_adam", voice_speed: 1 } }]);
});

test("automatic voice removes the saved voice", async () => {
  const state = mockChannel({ voice: "am_adam", voice_speed: 1.1 });
  await saveChannelVoice("c1", { voice: "" });
  assert.deepEqual(state.patches, [{ settings: { voice_speed: 1.1 } }]);
});

test("works when the channel has no settings", async () => {
  const state = mockChannel(null);
  await saveChannelVoice("c1", { speed: 1.1 });
  assert.deepEqual(state.patches, [{ settings: { voice_speed: 1.1 } }]);
});

test("a failed save throws the server's error", async () => {
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) =>
    init?.method === "PATCH"
      ? Response.json({ detail: "Save failed" }, { status: 422 })
      : Response.json({ id: "c1", settings: {} })) as typeof fetch;
  await assert.rejects(saveChannelVoice("c1", { speed: 1.1 }), /Save failed/);
});

test("reads saved values the way the backend does", () => {
  assert.equal(getChannelVoice({}), "");
  assert.equal(getChannelVoice({ voice: " am_echo " }), "am_echo");
  assert.equal(getChannelVoiceSpeed(undefined), 1);
  assert.equal(getChannelVoiceSpeed({ voice_speed: 0.94 }), 0.94);
  assert.equal(getChannelVoiceSpeed({ voice_speed: "fast" }), 1);
  assert.equal(getChannelVoiceSpeed({ voice_speed: 5 }), 1);
});
