import { ExtensionPurchaseBody } from "@board/contracts";
import type { Request, RequestHandler, Response } from "express";
import { Router } from "express";
import { type Account, readAccounts } from "./accounts.js";
import { sessionAccount } from "./authRoutes.js";
import type { Boards } from "./boards.js";
import { accountOfExtensionKey, extensionKeyInfo, makeExtensionKey, revokeExtensionKey } from "./extensionKeys.js";

const NOT_AUTHENTICATED = { error: "not authenticated" };

/**
 * `/api/extension-key`: Settings making, showing and revoking the account's extension key. Signed in the
 * board's usual way, with the session cookie.
 */
export function buildExtensionKeyRouter(dir: string): Router {
  const asAccount =
    (handle: (account: Account, req: Request, res: Response) => void): RequestHandler =>
    (req, res) => {
      const account = sessionAccount(dir, req);
      if (!account) {
        res.status(401).json(NOT_AUTHENTICATED);
        return;
      }
      handle(account, req, res);
    };

  const router = Router();
  router.get(
    "/",
    asAccount((account, _req, res) => {
      res.json(extensionKeyInfo(account));
    }),
  );
  router.post(
    "/",
    asAccount((account, _req, res) => {
      res.status(201).json(makeExtensionKey(dir, account));
    }),
  );
  router.delete(
    "/",
    asAccount((account, _req, res) => {
      if (revokeExtensionKey(dir, account)) res.status(204).end();
      else res.status(404).json({ error: "no extension key" });
    }),
  );
  return router;
}

/** The key from an `Authorization: Bearer <key>` header. */
function bearer(req: Request): string | undefined {
  const header = req.header("authorization");
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1];
}

/**
 * `/api/extension`: what the browser extension may do with its key, and nothing more — read the points and
 * the timed rewards, and buy a visit's minutes of one. Never the session cookie: a request without a key
 * that works is 401, whatever cookie it carries.
 */
export function buildExtensionRouter(dir: string, boards: Boards): Router {
  const asKeyHolder =
    (handle: (account: Account, req: Request, res: Response) => void): RequestHandler =>
    (req, res) => {
      // Read on every request, so a key revoked in Settings stops working at once.
      const account = accountOfExtensionKey(readAccounts(dir) ?? [], bearer(req));
      if (!account) {
        res.status(401).json(NOT_AUTHENTICATED);
        return;
      }
      handle(account, req, res);
    };

  const router = Router();
  router.get(
    "/shop",
    asKeyHolder((account, _req, res) => {
      res.json(boards.get(account).store.getExtensionShop());
    }),
  );
  router.post(
    "/rewards/:id/purchase",
    asKeyHolder((account, req, res) => {
      const { minutes } = ExtensionPurchaseBody.parse(req.body);
      // The extension sends one key per visit, so a bill retried after a dropped connection is paid once.
      const key = req.header("Idempotency-Key")?.trim();
      res.json(boards.get(account).store.buyMinutes(String(req.params.id), minutes, key ? `${key}:extension-purchase` : null));
    }),
  );
  return router;
}
