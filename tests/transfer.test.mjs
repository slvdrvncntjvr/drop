import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import test from "node:test";

test("password-protected transfer between devices survives a restart", { timeout: 90000 }, async (t) => {
  const temp = resolve(tmpdir());
  const directory = await mkdtemp(join(temp, "drop-board-test-"));
  const password = randomBytes(20).toString("hex");
  const secret = randomBytes(32).toString("hex");
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((done) => socket.close(done));
  const base = `http://127.0.0.1:${port}`;
  let server;

  async function stop() {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
  }
  t.after(async () => {
    await stop();
    assert.equal(dirname(directory), temp);
    await rm(directory, { recursive: true, force: true });
  });
  async function start() {
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
      env: { ...process.env, STORAGE_DRIVER: "local", DROP_DATA_DIR: directory, OWNER_PASSWORD: password,
        NEXTAUTH_URL: base, NEXTAUTH_SECRET: secret, VERCEL: "", DATABASE_URL: "", NODE_ENV: "production" },
      stdio: "inherit", windowsHide: true,
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      assert.equal(server.exitCode, null, "Next server exited during startup");
      if ((await fetch(base + "/api/auth/csrf").catch(() => null))?.ok) return;
      await sleep(200);
    }
    assert.fail("Next server did not start");
  }
  async function login(candidate) {
    const csrf = await fetch(base + "/api/auth/csrf");
    const { csrfToken } = await csrf.json();
    const cookie = csrf.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    const response = await fetch(base + "/api/auth/callback/credentials", {
      method: "POST", redirect: "manual", headers: { cookie, origin: base },
      body: new URLSearchParams({ csrfToken, password: candidate, json: "true", callbackUrl: base + "/bridge" }),
    });
    return response.headers.getSetCookie().filter((s) => s.startsWith("next-auth.session-token=")).map((s) => s.split(";")[0]).join("; ");
  }
  const send = (path, cookie, options = {}) => fetch(base + path, {
    ...options, redirect: "manual", headers: { cookie, origin: base, ...options.headers },
  });

  await start();
  assert.equal(await login("incorrect"), "");
  const phone = await login(password);
  const desktop = await login(password);
  assert.ok(phone && desktop);
  const clipForm = new FormData();
  clipForm.set("content", "Text from my phone");
  const clip = (await (await send("/api/bridge", phone, { method: "POST", body: clipForm })).json()).item;
  assert.equal((await (await send("/api/bridge", desktop)).json())[0].content, clip.content);
  const form = new FormData();
  for (const name of ["first", "second"]) form.append("files", new Blob([name], { type: "text/plain" }), name + ".txt");
  form.set("oneTime", "true");
  const uploaded = await send("/api/drop", phone, { method: "POST", body: form });
  assert.equal(uploaded.status, 200);
  const { items } = await uploaded.json();
  assert.equal(items.length, 2);
  const [first, second] = items;
  const link = "/api/share-links/" + first.shareLink.token;
  for (const path of ["/api/bridge", "/api/drop", "/api/inbox", first.publicUrl, link]) {
    assert.equal((await send(path, "")).status, 401, path);
  }
  const sharePage = "/s/" + first.shareLink.token;
  assert.match((await send(sharePage, "")).headers.get("location"), /\/login\?from=/);
  assert.equal((await send(sharePage, desktop)).status, 200);
  const direct = await send(first.publicUrl, desktop);
  assert.equal(await direct.text(), "first");
  assert.match(direct.headers.get("content-disposition"), /^attachment/);
  const downloads = await Promise.all([phone, desktop].map((cookie) => send(link, cookie, { method: "POST" })));
  assert.deepEqual(downloads.map((result) => result.status).sort(), [200, 410]);
  assert.equal(await downloads.find((result) => result.ok).text(), "first");
  assert.equal((await send("/api/drop/" + first.id, desktop, { method: "DELETE" })).status, 200);
  assert.equal((await send(first.publicUrl, phone)).status, 404);

  await stop();
  const index = join(directory, "board.json");
  const state = JSON.parse(await readFile(index, "utf8"));
  state.files.find((row) => row.id === second.id).expiresAt = new Date(0).toISOString();
  await writeFile(index, JSON.stringify(state));
  await start();
  assert.equal((await (await send("/api/bridge", desktop)).json())[0].id, clip.id);
  assert.equal((await send(second.publicUrl, phone)).status, 404);
  assert.equal((await send("/api/share-links/" + second.shareLink.token, phone)).status, 410);
  assert.equal((await send("/api/cron/cleanup", "")).status, 401);
  const cleanup = await send("/api/cron/cleanup", desktop, { method: "POST" });
  assert.equal((await cleanup.json()).removedFiles, 1);
  await assert.rejects(readFile(join(directory, "blob-" + second.id)), { code: "ENOENT" });
});
