// The part of Firefox's WebExtension API (`browser.*`) the extension uses, typed by hand: a types package for
// the whole API would be a dependency for a handful of calls (CONVENTIONS.md → "Dependencies").

declare namespace browser {
  namespace runtime {
    interface MessageSender {
      tab?: tabs.Tab;
    }
    function sendMessage(message: unknown): Promise<unknown>;
    function getURL(path: string): string;
    function openOptionsPage(): Promise<void>;
    const onMessage: {
      addListener(listener: (message: unknown, sender: MessageSender) => Promise<unknown> | undefined): void;
    };
    const onStartup: { addListener(listener: () => void): void };
    const onInstalled: { addListener(listener: () => void): void };
  }

  namespace storage {
    interface StorageArea {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    }
    const local: StorageArea;
    const onChanged: {
      addListener(listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, area: string) => void): void;
    };
  }

  namespace tabs {
    interface Tab {
      id?: number;
      url?: string;
      active: boolean;
    }
    function query(query: { active?: boolean; currentWindow?: boolean }): Promise<Tab[]>;
    function create(properties: { url: string; active?: boolean }): Promise<Tab>;
    function get(tabId: number): Promise<Tab>;
    function getCurrent(): Promise<Tab | undefined>;
    function remove(tabId: number): Promise<void>;
    function sendMessage(tabId: number, message: unknown): Promise<unknown>;
    const onRemoved: { addListener(listener: (tabId: number) => void): void };
    const onUpdated: { addListener(listener: (tabId: number, changeInfo: { url?: string }) => void): void };
  }

  namespace permissions {
    interface Permissions {
      origins?: string[];
    }
    function request(permissions: Permissions): Promise<boolean>;
    function contains(permissions: Permissions): Promise<boolean>;
  }
}
