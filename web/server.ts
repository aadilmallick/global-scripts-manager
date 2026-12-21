import { globals } from "../globals.ts";
import { library, resolveRoot } from "./library.ts";
import html from "./index.html" with { type: "text" };
import css from "./style.css" with { type: "text" };
import font from "./font.css" with { type: "text" };
import js from "./app.js" with { type: "text" };

export function handler(root: string, token: string, origin: string) {
  const assets = new Map([["/", [html, "text/html"]], ["/app.js", [
    js,
    "text/javascript",
  ]], ["/style.css", [font + css, "text/css"]]]);
  const headers = {
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
  let queue = Promise.resolve();
  return async (req: Request) => {
    const url = new URL(req.url);
    if (url.origin !== origin || req.headers.get("host") !== url.host) {
      return new Response(null, { status: 403 });
    }
    const asset = assets.get(url.pathname);
    if (asset && req.method === "GET") {
      return new Response(asset[0], {
        headers: { ...headers, "Content-Type": asset[1] + "; charset=utf-8" },
      });
    }
    if (
      url.pathname !== "/api" || req.method !== "POST" ||
      req.headers.get("origin") !== origin ||
      req.headers.get("authorization") !== "Bearer " + token
    ) {
      return Response.json({ error: "Open the current link printed by GSM." }, {
        headers,
        status: 403,
      });
    }
    try {
      const input = await req.json();
      const result = queue.then(() => library(root, input));
      queue = result.then(() => {}, () => {});
      return Response.json(await result, { headers });
    } catch (e) {
      return Response.json({
        error: e instanceof Error ? e.message : "Request failed",
      }, { headers, status: 400 });
    }
  };
}

export async function serveWeb(args: string[]) {
  if (args.length > 1) throw Error("Usage: gsm --web [data-folder]");
  const root = resolveRoot(args[0] || globals.jsonFolderPath);
  const token = crypto.randomUUID();
  let handle: ReturnType<typeof handler>;
  await Deno.serve({
    hostname: "127.0.0.1",
    port: 0,
    onListen({ port }) {
      const origin = "http://127.0.0.1:" + port;
      handle = handler(root, token, origin);
      console.log(
        "GSM library: " + root + "\nOpen " + origin + "/#" + token +
          "\nPress Ctrl+C to stop.",
      );
    },
  }, (req) => handle(req)).finished;
}
