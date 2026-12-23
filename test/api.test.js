// Runs the real server against the database in DATABASE_URL. Use a local or throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3999;
const base = `http://127.0.0.1:${PORT}`;
const user = { username: `test-${Date.now()}`, password: "test-pass" };
const other = { username: `other-${Date.now()}`, password: "test-pass" };
let server;

async function call(method, path, body, token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  server = spawn("node", ["server.js"], {
    env: { ...process.env, PORT, JWT_SECRET: "test-secret" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (text) => String(text).includes("running") && resolve());
    server.on("exit", (code) => reject(new Error(`server stopped with code ${code}`)));
  });
});

after(() => server.kill());

test("signup, login, and every kind of save and load", async () => {
  assert.equal((await call("POST", "/signup", user)).status, 201);
  assert.equal((await call("POST", "/signup", user)).status, 400);
  assert.equal((await call("POST", "/login", { ...user, password: "wrong" })).status, 400);
  const { token } = (await call("POST", "/login", user)).data;
  assert.ok(token);

  assert.equal((await call("GET", "/songs")).status, 401);
  assert.equal((await call("POST", "/create", { title: "Song", bpm: 120 }, token)).status, 201);
  const [song] = (await call("GET", "/songs", null, token)).data;
  assert.equal(song.title, "Song");

  await call("PUT", `/songs/${song.id}`, { title: "New", bpm: 90 }, token);
  assert.equal((await call("GET", `/songs/${song.id}`, null, token)).data.bpm, 90);

  const notes = [{ row: "C", col: 0, octave: 3 }, { row: "E", col: 2, octave: 3 }];
  const guitar = await call("POST", "/guitar-tracks",
    { song_id: song.id, track_name: "g", instrument: "lead", guitar_notes: notes }, token);
  assert.deepEqual((await call("GET", `/guitar-tracks/${guitar.data.track_id}/notes`, null, token)).data, notes);

  const hits = [{ drum_type: "kick", col: 0 }];
  const drum = await call("POST", "/drum-tracks",
    { song_id: song.id, track_name: "d", drum_hits: hits }, token);
  assert.deepEqual((await call("GET", `/drum-tracks/${drum.data.track_id}/hits`, null, token)).data, hits);

  await call("POST", `/rhythm-guitar/${song.id}`,
    { trackName: "r", chordSlots: ["C", "G"], strumPattern: [true, false] }, token);
  const [rhythm] = (await call("GET", `/rhythm-guitar/${song.id}`, null, token)).data;
  assert.deepEqual(rhythm.chord_slots, ["C", "G"]);

  const slots = [{ trackType: "drum", trackId: drum.data.track_id, name: "d", col: 1 }];
  assert.equal((await call("PUT", `/automation/${song.id}`, { slots }, token)).status, 200);
  assert.equal((await call("GET", `/automation/${song.id}`, null, token)).data.length, 1);

  await call("POST", "/signup", other);
  const otherToken = (await call("POST", "/login", other)).data.token;
  assert.equal((await call("GET", `/songs/${song.id}`, null, otherToken)).status, 403);

  assert.equal((await call("POST", "/delete", { id: song.id }, token)).status, 200);
  assert.equal((await call("GET", `/songs/${song.id}`, null, token)).status, 404);
});
