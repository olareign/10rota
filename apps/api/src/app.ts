import { Controller, Get, Inject, Module, type DynamicModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { Admin, AdminController, OfferController } from "./admin";
import { Auth, AuthController } from "./auth";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";
import { For, Gate, Problems } from "./http";
import { WorkspaceController, Workspaces } from "./workspace";

@Controller("health")
class Health {
  constructor(@Inject(Db) private readonly db: Db) {}
  @For("public")
  @Get()
  async check() {
    await this.db.pool.query("select 1");
    return { ok: true };
  }
}

@Module({})
class App {
  static with(config: Config): DynamicModule {
    return {
      module: App,
      imports: [ThrottlerModule.forRoot({ throttlers: [{ limit: 300, ttl: 60_000 }], skipIf: () => config.RATE_LIMITS === "off" })],
      controllers: [Health, AuthController, WorkspaceController, OfferController, AdminController],
      providers: [
        { provide: CONFIG, useValue: config },
        Db,
        Auth,
        Workspaces,
        Admin,
        { provide: APP_FILTER, useClass: Problems },
        // The key check runs first, so a stranger can't use up anyone's allowance.
        { provide: APP_GUARD, useClass: Gate },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    };
  }
}

export async function start(config: Config) {
  const app = await NestFactory.create<NestExpressApplication>(App.with(config), { logger: ["error", "warn"] });
  // Only the web app can reach us, and it passes on the visitor's address as the last hop.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.useBodyParser("json", { limit: "32kb" });
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  return app;
}
