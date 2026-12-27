import { handleAsNodeRequest } from "cloudflare:node";
import { env as bindings } from "cloudflare:workers";
import { createApi } from "./api.ts";
import { checkSource } from "./check.ts";
import type { Env } from "./env.ts";
import { sourceForCron } from "./sources/index.ts";

const PORT = 3000;
createApi(bindings as unknown as Env).listen(PORT);

export default {
  fetch: (request) => handleAsNodeRequest(PORT, request),
  scheduled: (controller, env) => checkSource(env, sourceForCron(controller.cron), controller.scheduledTime),
} satisfies ExportedHandler<Env>;
