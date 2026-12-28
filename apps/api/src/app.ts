import { Controller, Get, Inject, Module, type DynamicModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { Admin, AdminController, OfferController } from "./admin";
import { Auth, AuthController } from "./auth";
import { Budget } from "./budget";
import { AccountController, Accounts, PictureController } from "./accounts";
import { AccountsAdmin, AccountsAdminController } from "./accounts-admin";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";
import { DeletionAdminController, DeletionController, Deletions } from "./deletion";
import { For, Gate, Problems } from "./http";
import { Mail } from "./mail";
import { Outside } from "./platforms";
import { Sender } from "./sender";
import { Switches } from "./switches";
import { WorkspaceController, Workspaces } from "./workspace";
import { WriteController, Writer } from "./writing";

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
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ limit: 300, ttl: 60_000 }],
          skipIf: () => config.RATE_LIMITS === "off",
          // The web app says who is visiting. Its word is good: the key check has already run. Without it, everyone would
          // share the web app's own address and one busy visitor would slow down all of them.
          getTracker: (req) => String(req.headers["x-visitor"] ?? req.ip),
        }),
      ],
      controllers: [Health, AuthController, WorkspaceController, WriteController, OfferController, AccountController, PictureController, AccountsAdminController, DeletionController, DeletionAdminController, AdminController],
      providers: [
        { provide: CONFIG, useValue: config },
        Db,
        Mail,
        Auth,
        Budget,
        Outside,
        Switches,
        Accounts,
        Sender,
        AccountsAdmin,
        Deletions,
        Workspaces,
        Writer,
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
  app.disable("x-powered-by");
  // Room for one photo. Every other field has its own, much smaller limit.
  app.useBodyParser("json", { limit: "420kb" });
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  return app;
}
