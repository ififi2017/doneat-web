import { codecs, readSettings, settingForKey, DEFAULT_SETTINGS, type Settings } from "./settings";

/**
 * The live settings for this tab. Reads localStorage once in the browser,
 * writes each change back under its own key, and picks up changes other tabs
 * make through the `storage` event, as classic does.
 */
class SettingsStore {
  value = $state<Settings>({ ...DEFAULT_SETTINGS });
  loaded = $state(false);

  load() {
    if (this.loaded) return;
    this.value = readSettings(localStorage);
    this.loaded = true;
    window.addEventListener("storage", (event) => {
      if (event.storageArea !== localStorage) return;
      const name = settingForKey(event.key);
      if (!name) return;
      const next = { ...this.value };
      (next as Record<string, unknown>)[name] = codecs[name].read(event.newValue);
      this.value = next;
    });
  }

  set<K extends keyof Settings>(name: K, value: Settings[K]) {
    this.value = { ...this.value, [name]: value };
    try {
      localStorage.setItem(codecs[name].key, codecs[name].write(value));
    } catch {
      // Private mode or full storage: keep the value for this tab only.
    }
  }
}

export const settings = new SettingsStore();
