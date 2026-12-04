"use client";

import {
  Check,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { PublicAiConnection } from "@/lib/ai";
import type { AiProviderKind } from "@/lib/types";
import { Badge, buttonStyles, Card, CardHeader, inputStyles, labelStyles } from "./ui";

interface Preset {
  id: string;
  label: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  keyUrl?: string;
  note?: string;
}

interface AiConfig {
  connections: PublicAiConnection[];
  activeId: string | null;
  envConnection: PublicAiConnection | null;
  presets: Preset[];
}

interface FormState {
  id?: string;
  presetId: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
  activate: boolean;
}

const KIND_LABELS: Record<AiProviderKind, string> = {
  openai: "OpenAI-compatible",
  anthropic: "Anthropic",
  gemini: "Gemini",
};

function emptyForm(preset: Preset): FormState {
  return {
    presetId: preset.id,
    name: preset.label.replace(/\s*\(.*\)\s*$/, ""),
    kind: preset.kind,
    baseUrl: preset.baseUrl,
    model: preset.model,
    apiKey: "",
    activate: true,
  };
}

function toForm(connection: PublicAiConnection): FormState {
  return {
    id: connection.id,
    presetId: "custom",
    name: connection.name,
    kind: connection.kind,
    baseUrl: connection.baseUrl,
    model: connection.model,
    apiKey: "",
    activate: false,
  };
}

/** Settings → AI: manage provider connections (OpenAI-compatible, Anthropic, Gemini). */
export function AiSettings() {
  const [config, setConfig] = useState<AiConfig | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/ai");
      if (!response.ok) return;
      setConfig((await response.json()) as AiConfig);
    } catch {
      // Keep the last known configuration.
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/ai")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: AiConfig | null) => {
        if (active && data) setConfig(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const call = async (id: string, url: string, init: RequestInit): Promise<unknown> => {
    setBusy(id);
    setMessage(null);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw new Error(String(data.error ?? `Request failed (${response.status})`));
      return data;
    } finally {
      setBusy(null);
    }
  };

  const test = async (id: string) => {
    try {
      const result = (await call(`test:${id}`, "/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })) as { ok: boolean; message: string };
      setMessage({ tone: result.ok ? "ok" : "error", text: result.message });
      await load();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Test failed" });
    }
  };

  const activate = async (id: string) => {
    try {
      await call(`activate:${id}`, "/api/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate", id }),
      });
      await load();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Failed" });
    }
  };

  const remove = async (connection: PublicAiConnection) => {
    if (!window.confirm(`Delete the connection "${connection.name}"?`)) return;
    try {
      await call(`delete:${connection.id}`, `/api/ai?id=${encodeURIComponent(connection.id)}`, {
        method: "DELETE",
      });
      await load();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Failed" });
    }
  };

  const save = async () => {
    if (!form) return;
    try {
      await call("save", "/api/ai", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setForm(null);
      setModels([]);
      setMessage({ tone: "ok", text: "Connection saved." });
      await load();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Failed" });
    }
  };

  const fetchModels = async () => {
    if (!form) return;
    try {
      const data = (await call("models", "/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: form.id,
          kind: form.kind,
          baseUrl: form.baseUrl,
          apiKey: form.apiKey,
        }),
      })) as { models: string[] };
      setModels(data.models);
      setMessage({
        tone: "ok",
        text: data.models.length
          ? `${data.models.length} models available.`
          : "The provider returned no model.",
      });
    } catch (error) {
      setModels([]);
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Failed" });
    }
  };

  const preset = config?.presets.find((candidate) => candidate.id === form?.presetId);
  const activeId = config?.activeId ?? (config && config.connections.length === 0 ? "env" : null);

  return (
    <Card>
      <CardHeader
        title="AI providers"
        description="Connect any OpenAI-compatible endpoint (FreeLLMAPI, OpenCode Zen, OpenRouter, Ollama…), Anthropic or Gemini. Keys stay on this machine in .data/ai.json."
        action={
          form ? null : (
            <button
              type="button"
              onClick={() => setForm(emptyForm(config?.presets[0] ?? {
                id: "custom",
                label: "Custom",
                kind: "openai",
                baseUrl: "",
                model: "",
                needsKey: false,
              }))}
              className={buttonStyles.small}
            >
              <Plus className="h-3.5 w-3.5" />
              Add provider
            </button>
          )
        }
      />

      <div className="space-y-3 p-4">
        {message ? (
          <p
            className={`rounded-lg border px-3 py-2 text-xs ${
              message.tone === "ok"
                ? "border-ok/30 bg-ok/10 text-ok-soft"
                : "border-danger/30 bg-danger/10 text-danger-soft"
            }`}
          >
            {message.text}
          </p>
        ) : null}

        {form ? (
          <div className="space-y-4 rounded-lg border border-line bg-bg p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="ai-preset">
                  Provider
                </label>
                <select
                  id="ai-preset"
                  value={form.presetId}
                  onChange={(event) => {
                    const next = config?.presets.find((item) => item.id === event.target.value);
                    setForm(
                      next
                        ? {
                            ...emptyForm(next),
                            id: form.id,
                            apiKey: form.apiKey,
                            activate: form.activate,
                          }
                        : { ...form, presetId: event.target.value },
                    );
                    setModels([]);
                  }}
                  className={inputStyles}
                >
                  {config?.presets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                  {form.id ? <option value="custom">Keep current settings</option> : null}
                </select>
              </div>
              <div>
                <label className={labelStyles} htmlFor="ai-name">
                  Name
                </label>
                <input
                  id="ai-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className={inputStyles}
                />
              </div>
            </div>

            {preset?.note ? <p className="text-xs text-muted">{preset.note}</p> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="ai-kind">
                  Protocol
                </label>
                <select
                  id="ai-kind"
                  value={form.kind}
                  onChange={(event) => setForm({ ...form, kind: event.target.value as AiProviderKind })}
                  className={inputStyles}
                >
                  <option value="openai">OpenAI-compatible (/chat/completions)</option>
                  <option value="anthropic">Anthropic (/messages)</option>
                  <option value="gemini">Google Gemini (generateContent)</option>
                </select>
              </div>
              <div>
                <label className={labelStyles} htmlFor="ai-base-url">
                  Base URL
                </label>
                <input
                  id="ai-base-url"
                  value={form.baseUrl}
                  onChange={(event) => setForm({ ...form, baseUrl: event.target.value })}
                  placeholder="https://api.openai.com/v1"
                  className={`${inputStyles} font-mono text-xs`}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="ai-model">
                  Model
                </label>
                <input
                  id="ai-model"
                  list="ai-model-list"
                  value={form.model}
                  onChange={(event) => setForm({ ...form, model: event.target.value })}
                  placeholder="gpt-5.4-mini"
                  className={`${inputStyles} font-mono text-xs`}
                />
                <datalist id="ai-model-list">
                  {models.map((model) => (
                    <option key={model} value={model} />
                  ))}
                </datalist>
                <button
                  type="button"
                  onClick={() => void fetchModels()}
                  disabled={busy !== null}
                  className={`${buttonStyles.small} mt-2`}
                >
                  {busy === "models" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Fetch models
                </button>
              </div>
              <div>
                <label className={labelStyles} htmlFor="ai-key">
                  API key{" "}
                  {form.id ? <span className="text-subtle">(leave empty to keep the stored key)</span> : null}
                </label>
                <input
                  id="ai-key"
                  type="password"
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
                  placeholder={preset?.needsKey ? "sk-…" : "optional"}
                  className={`${inputStyles} font-mono text-xs`}
                />
                {preset?.keyUrl ? (
                  <a
                    href={preset.keyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs text-brand-soft hover:opacity-80"
                  >
                    Get a key
                  </a>
                ) : null}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-fg-soft">
              <input
                type="checkbox"
                checked={form.activate}
                onChange={(event) => setForm({ ...form, activate: event.target.checked })}
              />
              Use this provider for AI requests
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void save()}
                disabled={busy !== null || !form.model.trim()}
                className={buttonStyles.primary}
              >
                {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm(null);
                  setModels([]);
                }}
                className={buttonStyles.secondary}
              >
                <X className="h-4 w-4" />
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {config === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : config.connections.length === 0 && !config.envConnection ? (
          <p className="text-sm text-muted">
            No provider yet. Add one to unlock the AI Studio (titles, clip ideas, channel analyst).
          </p>
        ) : null}

        {config?.connections.map((connection) => (
          <div
            key={connection.id}
            className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-fg">{connection.name}</p>
                <Badge tone="neutral">{KIND_LABELS[connection.kind]}</Badge>
                {activeId === connection.id ? <Badge tone="ok">active</Badge> : null}
                {connection.lastTestOk === true ? <Badge tone="ok">tested</Badge> : null}
                {connection.lastTestOk === false ? <Badge tone="danger">test failed</Badge> : null}
              </div>
              <p className="mt-1 truncate font-mono text-xs text-muted">
                {connection.baseUrl} · {connection.model || "no model"}
                {connection.hasKey ? ` · key ${connection.maskedKey}` : " · no key"}
              </p>
              {connection.lastError ? (
                <p className="mt-1 text-xs text-danger-soft">{connection.lastError}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1.5">
              {activeId !== connection.id ? (
                <button
                  type="button"
                  onClick={() => void activate(connection.id)}
                  disabled={busy !== null}
                  className={buttonStyles.small}
                >
                  Use
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void test(connection.id)}
                disabled={busy !== null}
                className={buttonStyles.small}
              >
                {busy === `test:${connection.id}` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Test
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm(toForm(connection));
                  setModels([]);
                  setMessage(null);
                }}
                className={buttonStyles.small}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => void remove(connection)}
                disabled={busy !== null}
                className={`${buttonStyles.small} text-danger-soft`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        ))}

        {config?.envConnection ? (
          <div className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-fg">{config.envConnection.name}</p>
                <Badge tone="neutral">{KIND_LABELS[config.envConnection.kind]}</Badge>
                {config.connections.length === 0 ? <Badge tone="ok">active</Badge> : null}
              </div>
              <p className="mt-1 truncate font-mono text-xs text-muted">
                {config.envConnection.baseUrl || "default base URL"} ·{" "}
                {config.envConnection.model || "no model (set AI_MODEL)"}
                {config.envConnection.hasKey ? ` · key ${config.envConnection.maskedKey}` : " · no key"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void test("env")}
              disabled={busy !== null}
              className={buttonStyles.small}
            >
              {busy === "test:env" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Test
            </button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
