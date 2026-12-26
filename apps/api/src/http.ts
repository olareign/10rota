import {
  Catch,
  HttpException,
  Inject,
  Injectable,
  SetMetadata,
  createParamDecorator,
  type ArgumentsHost,
  type CanActivate,
  type ExceptionFilter,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { CONFIG, type Config } from "./config";
import { Db } from "./db";

export type Person = {
  id: string;
  role: "owner" | "admin";
  businessId: string | null;
  email: string | null;
  name: string;
  photo: string | null;
  /** An owner has confirmed their email. An admin has entered the code on this device. */
  confirmed: boolean;
  /** The address the newest code went to, while it still matters. */
  confirming: string | null;
};
type Asked = Request & { person?: Person };
export const hash = (secret: string) => createHash("sha256").update(secret).digest();

/** Every answer that isn't good news has the same shape: words a person can act on, and which field if there is one. */
export class No extends HttpException {
  constructor(status: number, error: string, field?: string) {
    super({ error, ...(field && { field }) }, status);
  }
}

export function read<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const found = schema.safeParse(input);
  if (found.success) return found.data;
  const first = found.error.issues[0];
  throw new No(400, first?.message ?? "Check what you entered.", first?.path.join("."));
}

@Catch()
export class Problems implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e instanceof No) return res.status(e.getStatus()).json(e.getResponse());
    if (e instanceof HttpException) {
      const status = e.getStatus();
      const words: Record<number, string> = { 404: "We couldn’t find that.", 413: "That’s too long.", 429: "Too many tries. Wait a minute, then try again." };
      return res.status(status).json({ error: words[status] ?? "That didn’t work. Check it and try again." });
    }
    // The cause goes to our log. The person gets words that help and nothing about the inside.
    console.error(e);
    return res.status(500).json({ error: "Something went wrong on our side. Please try again." });
  }
}

type Who = "public" | "signed-in" | "owner" | "admin";
const ACCESS = "access";
/** Says who may use a route. A route without it is refused, so forgetting it can never open a door. */
export const For = (who: Who) => SetMetadata(ACCESS, who);

export const Me = createParamDecorator((_: unknown, at: ExecutionContext) => at.switchToHttp().getRequest<Asked>().person);

@Injectable()
export class Gate implements CanActivate {
  private readonly key: Buffer;
  /** With emails off nobody could get a code, so nobody is asked for one. */
  private readonly asks: boolean;
  constructor(
    @Inject(Reflector) private readonly reflect: Reflector,
    @Inject(Db) private readonly db: Db,
    @Inject(CONFIG) config: Config,
  ) {
    this.key = hash(config.WEB_KEY);
    this.asks = !!config.RESEND_API_KEY;
  }

  async canActivate(at: ExecutionContext) {
    const who = this.reflect.getAllAndOverride<Who | undefined>(ACCESS, [at.getHandler(), at.getClass()]);
    const req = at.switchToHttp().getRequest<Asked>();
    if (!who) throw new No(403, "You can’t open this.");
    if (req.path !== "/health" && !timingSafeEqual(hash(req.get("x-web-key") ?? ""), this.key)) throw new No(403, "You can’t open this.");
    if (who === "public") return true;

    const token = req.get("authorization")?.replace(/^Bearer /, "");
    if (!token) throw new No(401, "Sign in first.");
    const { rows } = await this.db.pool.query<Person>(
      `select u.id, u.role, u.business_id as "businessId", u.email, u.name, extract(epoch from u.photo_at)::text as photo,
         (not $2 or u.email is null or case u.role when 'admin' then s.confirmed_at else u.verified_at end is not null) as confirmed,
         case when c.email is distinct from u.email or u.verified_at is null then c.email end as confirming
       from sessions s join users u on u.id = s.user_id left join email_codes c on c.user_id = u.id
       where s.token_hash = $1 and s.expires_at > now() and u.removed_at is null`,
      [hash(token), this.asks],
    );
    const person = rows[0];
    if (!person) throw new No(401, "Your sign-in has ended. Sign in again.");
    if (who !== "signed-in" && person.role !== who) throw new No(403, who === "admin" ? "This page is for 10rota admins." : "Admins don’t have a business of their own.");
    if (who === "admin" && !person.confirmed) throw new No(403, "Enter the code we emailed you first.", "code");
    req.person = person;
    return true;
  }
}
