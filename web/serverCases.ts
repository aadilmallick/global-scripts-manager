import { assert, assertEquals, assertRejects } from "@std/assert";
import path from "node:path";
import { library } from "./library.ts";
import { handler } from "./server.ts";

const create = {
  action: "create",
  name: "hello",
  description: "Test",
  tags: "dev, dev, test",
  body: "echo hello\n",
  isGlobal: false,
};
async function fixture(test: (root: string) => Promise<void>) {
  const root = await Deno.makeTempDir();
  try {
    await test(root);
  } finally {
    await Deno.remove(root, { recursive: true });
  }
}

Deno.test("loopback API requires the right host, origin and token and serializes writes", () =>
  fixture(async (root) => {
    const origin = "http://127.0.0.1:3210";
    const serve = handler(root, "secret", origin);
    function post(input: object, headers = {}) {
      return serve(
        new Request(origin + "/api", {
          method: "POST",
          headers: {
            host: "127.0.0.1:3210",
            origin,
            authorization: "Bearer secret",
            ...headers,
          },
          body: JSON.stringify(input),
        }),
      );
    }
    for (
      const headers of [{ host: "other" }, { origin: "https://example.com" }, {
        authorization: "",
      }]
    ) assertEquals((await post(create, headers)).status, 403);
    const results = await Promise.all([
      post(create),
      post({ ...create, name: "world" }),
    ]);
    for (const result of results) assertEquals(result.status, 200);
    const { scripts } = await (await post({ action: "list" })).json();
    assertEquals(scripts.length, 2);
    assertEquals(scripts[0].tags, ["dev", "test"]);
  }));

Deno.test("manual library, rename, stale edits, missing file recovery and deletion", () =>
  fixture(async (root) => {
    const run = (input: Parameters<typeof library>[1]) => library(root, input);
    const { id } = await run(create);
    assert(id);
    assertEquals(
      (await library(path.dirname(root), { root, action: "list" })).scripts
        ?.length,
      1,
    );
    await assertRejects(() => run(create), Error, "already exists");
    const { script, revision, body } = await run({ action: "read", id });
    assert(script);
    assertEquals(body, create.body);
    const update = {
      ...create,
      action: "update",
      id,
      revision,
      name: "renamed",
      body: "echo changed",
    };
    await run(update);
    await assertRejects(() => run(update), Error, "changed on disk");
    await assertRejects(() => Deno.stat(script.filepath), Deno.errors.NotFound);
    const after = await run({ action: "read", id });
    assert(after.script);
    assertEquals(after.body, update.body);
    await Deno.remove(after.script.filepath);
    const missing = await run({ action: "read", id });
    assertEquals(missing.body, null);
    await run({ ...update, revision: missing.revision });
    const restored = await run({ action: "read", id });
    assertEquals(restored.body, update.body);
    await run({ action: "delete", id, revision: restored.revision });
    assertEquals((await run({ action: "list" })).scripts, []);
    await assertRejects(
      () => Deno.stat(after.script!.filepath),
      Deno.errors.NotFound,
    );
  }));

Deno.test("rejects traversal, corrupt metadata and out-of-library files", () =>
  fixture(async (root) => {
    await assertRejects(() => library(root, { ...create, name: "../bad" }));
    const file = path.join(root, "scripts.json");
    await Deno.writeTextFile(file, "{");
    await assertRejects(() => library(root, create));
    assertEquals(await Deno.readTextFile(file), "{");
    await Deno.writeTextFile(
      file,
      JSON.stringify({
        metadata: { tags: [] },
        scripts: [{
          id: "123",
          name: "test",
          filepath: path.join(root, "test"),
          tags: [],
        }],
      }),
    );
    await assertRejects(
      () => library(root, { action: "read", id: "123" }),
      Error,
      "Invalid managed path",
    );
  }));
