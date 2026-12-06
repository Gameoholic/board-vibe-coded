import { useEffect, useRef, useState } from "react";
import {
  ExtensionKeyInfo as ExtensionKeyInfoSchema,
  InviteLink as InviteLinkSchema,
  NewExtensionKey as NewExtensionKeySchema,
  NewInviteLink as NewInviteLinkSchema,
} from "@board/contracts";
import ConfirmPopover from "./ConfirmPopover";
import type { ExtensionKeyInfo, InviteLink, NewInviteLink } from "./types";

// Settings' account sections: invite links (only on the account that may make them — on any other, the
// server says there's nothing there and the section isn't drawn at all), the browser extension's key, and
// logging this device out.

/** Where an invite link's code goes: after `#`, so it never reaches the server's logs or another site's. */
export const JOIN_HASH = "join";

const linkFor = (code: string) => `${window.location.origin}/#${JOIN_HASH}=${code}`;

const dayIn = (timeZone: string) => (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone });

export function InviteSettings({ timeZone }: { timeZone: string }) {
  // null: not loaded yet, or this account doesn't make invites — either way, nothing to draw.
  const [links, setLinks] = useState<InviteLink[] | null>(null);
  const [made, setMade] = useState<NewInviteLink | null>(null);
  const [making, setMaking] = useState(false);

  const load = () =>
    fetch("/api/invites")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setLinks(data === null ? null : InviteLinkSchema.array().parse(data)));

  useEffect(() => {
    void load();
  }, []);

  async function make() {
    setMaking(true);
    try {
      const res = await fetch("/api/invites", { method: "POST" });
      if (!res.ok) return;
      setMade(NewInviteLinkSchema.parse(await res.json()));
      await load();
    } finally {
      setMaking(false);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/invites/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (made?.id === id) setMade(null);
    await load();
  }

  if (!links) return null;
  const day = dayIn(timeZone);
  const moment = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone });

  return (
    <section className="settings-group">
      <h2 className="settings-heading">Invites</h2>
      <p className="settings-note">An invite link lets one person make an account, with a board of their own. It works once, within a week.</p>

      {made && <ShownOnce label="Your new link" value={linkFor(made.code)} />}

      <div>
        <button type="button" className="ghost-btn" disabled={making} onClick={() => void make()}>
          Make an invite link
        </button>
      </div>

      {links.length > 0 && (
        <div className="field">
          <span className="field-label">Waiting to be used</span>
          <ul className="secret-rows">
            {links.map((link) => (
              <SecretRow
                key={link.id}
                label={`Made ${day(link.createdAt)} · works until ${moment(link.expiresAt)}`}
                action="Delete"
                confirm="Delete this invite link? It stops working at once."
                onConfirm={() => void remove(link.id)}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The browser extension's key: made here, pasted into the extension once, revoked here. */
export function ExtensionSettings({ timeZone }: { timeZone: string }) {
  // undefined: not loaded yet. null: no key.
  const [key, setKey] = useState<ExtensionKeyInfo | null | undefined>(undefined);
  const [made, setMade] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [replacing, setReplacing] = useState(false);

  useEffect(() => {
    void fetch("/api/extension-key")
      .then((res) => (res.ok ? res.json() : undefined))
      .then((data) => setKey(data === undefined ? undefined : ExtensionKeyInfoSchema.nullable().parse(data)));
  }, []);

  async function make() {
    setMaking(true);
    try {
      const res = await fetch("/api/extension-key", { method: "POST" });
      if (!res.ok) return;
      const { key: secret, createdAt } = NewExtensionKeySchema.parse(await res.json());
      setMade(secret);
      setKey({ createdAt });
    } finally {
      setMaking(false);
    }
  }

  async function revoke() {
    const res = await fetch("/api/extension-key", { method: "DELETE" });
    if (!res.ok && res.status !== 404) return;
    setMade(null);
    setKey(null);
  }

  if (key === undefined) return null;
  return (
    <section className="settings-group">
      <h2 className="settings-heading">Browser extension</h2>
      <p className="settings-note">
        The extension signs in with a key of its own. In its settings, put this board's address, {window.location.origin}, and the key.
      </p>

      {made && <ShownOnce label="Your new key" value={made} />}

      {key ? (
        <>
          <ul className="secret-rows">
            <SecretRow
              label={`Key made ${dayIn(timeZone)(key.createdAt)}`}
              action="Revoke"
              confirm="Revoke the key? The extension stops reaching the board until it has a new one."
              onConfirm={() => void revoke()}
            />
          </ul>
          <div className="popover-anchor">
            <button type="button" className="ghost-btn" disabled={making} onClick={() => setReplacing(true)}>
              Make a new key
            </button>
            <ConfirmPopover
              open={replacing}
              message="Make a new key? The old one stops working at once."
              confirmLabel="Make it"
              danger={false}
              onConfirm={() => {
                setReplacing(false);
                void make();
              }}
              onCancel={() => setReplacing(false)}
            />
          </div>
        </>
      ) : (
        <div>
          <button type="button" className="ghost-btn" disabled={making} onClick={() => void make()}>
            Make a key
          </button>
        </div>
      )}
    </section>
  );
}

// A secret just made, with a way to copy it: it's never shown again. Where the page may not write to the
// clipboard (plain http away from localhost), the copy button selects it instead, to copy by hand.
function ShownOnce({ label, value }: { label: string; value: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="shown-once">
        <input ref={inputRef} type="text" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn-primary" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <span className="field-hint">You'll only see it this once.</span>
    </div>
  );
}

// One secret in a list, with the one thing to do to it, confirmed beside the button.
function SecretRow({ label, action, confirm, onConfirm }: { label: string; action: string; confirm: string; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="secret-row">
      <span>{label}</span>
      <div className="popover-anchor">
        <button type="button" className="ghost-btn" onClick={() => setConfirming(true)}>
          {action}
        </button>
        <ConfirmPopover
          open={confirming}
          message={confirm}
          confirmLabel={action}
          onConfirm={() => {
            setConfirming(false);
            onConfirm();
          }}
          onCancel={() => setConfirming(false)}
        />
      </div>
    </li>
  );
}

export function LogOutSettings() {
  const [confirming, setConfirming] = useState(false);

  async function logOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    // From the top, so nothing of the board is left on screen behind the login.
    window.location.reload();
  }

  return (
    <section className="settings-group">
      <h2 className="settings-heading">Account</h2>
      <div className="popover-anchor">
        <button type="button" className="ghost-btn" onClick={() => setConfirming(true)}>
          Log out
        </button>
        <ConfirmPopover
          open={confirming}
          message="Log out on this device? You'll need your password to log back in."
          confirmLabel="Log out"
          danger={false}
          onConfirm={() => {
            setConfirming(false);
            void logOut();
          }}
          onCancel={() => setConfirming(false)}
        />
      </div>
    </section>
  );
}
