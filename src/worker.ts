import { createApp, type Env } from "./server/app";

const app = createApp();

export default {
  fetch: (req: Request, env: Env, ctx: unknown) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app.fetch(req, env, ctx as any),
};
