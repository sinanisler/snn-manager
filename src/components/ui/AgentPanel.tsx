import { useState, useRef, useEffect, useCallback } from "react";
import { useUiStore } from "../../store/ui";
import { useSiteStore } from "../../store/sites";
import { wpRequest } from "../../api/client";
import {
  chatCompletion,
  agentMessagesToOpenRouter,
  WP_AGENT_TOOLS,
} from "../../api/openrouter";
import type { AgentMessage } from "../../types/wordpress";
import type { OpenRouterChatMessage } from "../../api/openrouter";
import { v4 as uuidv4 } from "uuid";
import { X, Send, Loader2, Settings, RotateCcw, ChevronDown, Globe } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../ui/Toast";

// ── System prompt builder ─────────────────────────────────────────────────────

function buildSystemPrompt(siteUrl: string, siteName: string): string {
  return `You are SNN Agent, an expert WordPress site management assistant integrated into SNN WordPress Manager.

You are currently managing the WordPress site: "${siteName}" at ${siteUrl}

You have access to the full WordPress REST API via these tools:
- wp_get: Fetch any data (posts, pages, users, comments, settings, plugins, themes, menus, templates, sidebars, widgets, taxonomies, media, site health)
- wp_post: Create new resources
- wp_patch: Update existing resources  
- wp_delete: Delete resources

Available WordPress REST API namespaces:
- /wp/v2/ — Core WordPress (posts, pages, media, users, comments, settings, plugins, themes, menus, menu-items, navigation, templates, template-parts, widgets, sidebars, taxonomies, categories, tags, types, search, block-types, block-patterns, global-styles, font-families)
- /wp-site-health/v1/ — Site health tests (background-updates, loopback-requests, https-status, dotorg-communication, authorization-header, directory-sizes, page-cache)
- /wc/v3/ — WooCommerce (products, orders, customers, coupons, reports)

Key capabilities:
- Create/edit/publish/delete posts, pages, and custom post types
- Manage users, roles, and capabilities
- Moderate and manage comments
- Handle media library
- Configure site settings
- Manage plugins and themes
- Create menus and navigation
- Run site health checks and report issues
- Analyze WooCommerce sales data
- Manage taxonomies (categories, tags, custom)
- Work with templates and template parts
- Manage widgets and sidebars

When users ask for reports or summaries, fetch the data you need and present it clearly.
When users ask you to create drafts, use wp_post to create them as drafts (status: "draft").
Always be helpful, concise, and accurate. If a task requires multiple steps, do them systematically.
Today's date: ${new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`;
}

// ── Message bubble ────────────────────────────────────────────────────────────

function MessageBubble({ msg }: { msg: AgentMessage }) {
  const isUser = msg.role === "user";
  const isTool = msg.role === "tool";

  if (isTool) {
    const result = msg.toolResult;
    const preview = typeof result === "string"
      ? result.slice(0, 120)
      : JSON.stringify(result).slice(0, 120);
    return (
      <div className="mx-4 my-1">
        <div className="text-xs text-[var(--text-muted)] bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 font-mono">
          <span className="text-[var(--status-green)]">✓</span> {msg.toolCall?.name ?? "tool"}: {preview}
          {preview.length >= 120 && <span className="text-[var(--text-muted)]">…</span>}
        </div>
      </div>
    );
  }

  if (msg.role === "assistant" && msg.toolCall && !msg.content) {
    return (
      <div className="mx-4 my-1">
        <div className="text-xs text-[var(--text-muted)] bg-[var(--bg-tertiary)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 font-mono flex items-center gap-2">
          <Loader2 size={11} className="animate-spin shrink-0" />
          Calling {msg.toolCall.name}({JSON.stringify(msg.toolCall.arguments).slice(0, 60)})
        </div>
      </div>
    );
  }

  return (
    <div className={`mx-4 my-1.5 flex ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="w-6 h-6 rounded-full flex items-center justify-center mr-2 shrink-0 mt-1"
          style={{
            background: "linear-gradient(135deg, #60a5fa 0%, #ffffff 100%)",
          }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: "#0a0a0a", lineHeight: 1 }}>✦</span>
        </div>
      )}
      <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
        isUser
          ? "bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-br-sm"
          : "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-bl-sm"
      } ${msg.isLoading ? "opacity-60" : ""}`}>
        {msg.isLoading ? (
          <span className="flex items-center gap-2 text-[var(--text-muted)]">
            <Loader2 size={13} className="animate-spin" />
            Thinking...
          </span>
        ) : (
          <span className="whitespace-pre-wrap">{msg.content}</span>
        )}
      </div>
    </div>
  );
}

// ── Agent panel ────────────────────────────────────────────────────────────────

export function AgentPanel() {
  const { agentPanelOpen, setAgentPanelOpen, openRouterApiKey, openRouterModel, agentMaxTokens } = useUiStore();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { sites, activeSiteId, setActiveSite } = useSiteStore();
  const site = sites.find((x) => x.id === activeSiteId);

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [siteSwitcherOpen, setSiteSwitcherOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (agentPanelOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [agentPanelOpen]);

  // Execute a WordPress tool call
  const executeTool = useCallback(async (
    toolName: string,
    args: Record<string, unknown>
  ): Promise<unknown> => {
    if (!site) return { error: "No active site" };
    const endpoint = (args.endpoint as string) ?? "";
    const body = args.body as Record<string, unknown> | undefined;
    const queryParams = args.queryParams
      ? Object.entries(args.queryParams as Record<string, string>).map(([k, v]) => [k, v] as [string, string])
      : undefined;
    const force = args.force as boolean | undefined;

    try {
      if (toolName === "wp_get") {
        return await wpRequest({ site, method: "GET", endpoint, queryParams });
      } else if (toolName === "wp_post") {
        return await wpRequest({ site, method: "POST", endpoint, body, queryParams });
      } else if (toolName === "wp_patch") {
        return await wpRequest({ site, method: "PATCH", endpoint, body, queryParams });
      } else if (toolName === "wp_delete") {
        const delBody = force ? { force: true } : undefined;
        return await wpRequest({ site, method: "DELETE", endpoint, body: delBody, queryParams });
      }
      return { error: "Unknown tool" };
    } catch (e) {
      return { error: String(e) };
    }
  }, [site]);

  async function sendMessage() {
    if (!input.trim() || isThinking) return;
    if (!openRouterApiKey) {
      toast({ type: "error", title: "No OpenRouter API key", description: "Please add your OpenRouter API key in Settings → AI Agent." });
      navigate("/settings/app");
      return;
    }
    if (!site) {
      toast({ type: "error", title: "No site selected", description: "Please select a site first." });
      return;
    }

    const userMsg: AgentMessage = {
      id: uuidv4(),
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };
    const loadingMsg: AgentMessage = {
      id: uuidv4(),
      role: "assistant",
      content: "",
      timestamp: Date.now(),
      isLoading: true,
    };

    setMessages((prev) => [...prev, userMsg, loadingMsg]);
    setInput("");
    setIsThinking(true);

    const conversationHistory: AgentMessage[] = [...messages, userMsg];
    const systemPrompt = buildSystemPrompt(site.url, site.name || site.url);

    try {
      let continueLoop = true;
      let currentMessages = conversationHistory;
      let loadingId = loadingMsg.id;

      while (continueLoop) {
        const openRouterMsgs: OpenRouterChatMessage[] = [
          { role: "system", content: systemPrompt },
          ...agentMessagesToOpenRouter(currentMessages),
        ];

        const response = await chatCompletion(openRouterApiKey, {
          model: openRouterModel,
          messages: openRouterMsgs,
          tools: WP_AGENT_TOOLS,
          tool_choice: "auto",
          max_tokens: agentMaxTokens,
          temperature: 0.3,
        });

        const choice = response.choices[0];
        const assistantMsg = choice.message;

        if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
          // Handle tool calls
          const toolCall = assistantMsg.tool_calls[0];
          let toolArgs: Record<string, unknown> = {};
          try {
            toolArgs = JSON.parse(toolCall.function.arguments);
          } catch { /* ignore */ }

          const callingMsg: AgentMessage = {
            id: loadingId,
            role: "assistant",
            content: assistantMsg.content ?? "",
            toolCall: {
              id: toolCall.id,
              name: toolCall.function.name,
              arguments: toolArgs,
            },
            timestamp: Date.now(),
          };

          setMessages((prev) => prev.map((m) => m.id === loadingId ? callingMsg : m));

          // Execute the tool
          const toolResult = await executeTool(toolCall.function.name, toolArgs);

          const toolResultMsg: AgentMessage = {
            id: uuidv4(),
            role: "tool",
            content: "",
            toolCall: { id: toolCall.id, name: toolCall.function.name, arguments: toolArgs },
            toolResult,
            timestamp: Date.now(),
          };

          const nextLoadingMsg: AgentMessage = {
            id: uuidv4(),
            role: "assistant",
            content: "",
            timestamp: Date.now(),
            isLoading: true,
          };

          setMessages((prev) => [...prev, toolResultMsg, nextLoadingMsg]);
          currentMessages = [...currentMessages, callingMsg, toolResultMsg];
          loadingId = nextLoadingMsg.id;

        } else {
          // Final text response
          const finalMsg: AgentMessage = {
            id: loadingId,
            role: "assistant",
            content: assistantMsg.content ?? "(no response)",
            timestamp: Date.now(),
          };
          setMessages((prev) => prev.map((m) => m.id === loadingId ? finalMsg : m));
          continueLoop = false;
        }
      }
    } catch (e) {
      const errMsg: AgentMessage = {
        id: loadingMsg.id,
        role: "assistant",
        content: `Error: ${String(e)}`,
        timestamp: Date.now(),
      };
      setMessages((prev) => prev.map((m) => m.id === loadingMsg.id ? errMsg : m));
    } finally {
      setIsThinking(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  if (!agentPanelOpen) return (
    <div className="h-screen shrink-0 overflow-hidden" style={{ width: 0 }} />
  );

  return (
    <div
      className="h-screen shrink-0 flex flex-col bg-[var(--bg-secondary)] border-l border-[var(--border-subtle)] shadow-2xl transition-all duration-200 overflow-hidden"
      style={{ width: 420 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: "linear-gradient(135deg, #1e3a5f 0%, #2d2d2d 100%)" }}
          >
            <span style={{
              background: "linear-gradient(135deg, #60a5fa 0%, #ffffff 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              fontSize: 14,
              fontWeight: 700,
              lineHeight: 1,
            }}>✦</span>
          </div>
          {/* Site switcher */}
          <div className="relative min-w-0">
            <button
              onClick={() => setSiteSwitcherOpen((v) => !v)}
              className="flex flex-col items-start min-w-0 hover:opacity-80 transition-opacity"
            >
              <p className="text-sm font-semibold text-[var(--text-primary)] leading-tight">SNN Agent</p>
              <p className="text-xs text-[var(--text-muted)] leading-tight flex items-center gap-1 max-w-[180px] truncate">
                <span className="truncate">{site?.name || site?.url || "No site selected"}</span>
                <ChevronDown size={10} className={`shrink-0 transition-transform ${siteSwitcherOpen ? "rotate-180" : ""}`} />
              </p>
            </button>
            {siteSwitcherOpen && sites.length > 0 && (
              <>
                {/* Backdrop */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setSiteSwitcherOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1 z-50 w-64 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl shadow-xl overflow-hidden">
                  {sites.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => { setActiveSite(s.id); setSiteSwitcherOpen(false); setMessages([]); }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--bg-hover)] transition-colors ${s.id === activeSiteId ? "bg-[var(--bg-active)]" : ""}`}
                    >
                      <div className="w-6 h-6 rounded-md bg-[var(--bg-tertiary)] flex items-center justify-center shrink-0">
                        <Globe size={12} className="text-[var(--text-muted)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">{s.name || s.url}</p>
                        <p className="text-xs text-[var(--text-muted)] truncate">{s.url}</p>
                      </div>
                      {s.id === activeSiteId && <span className="text-xs text-[var(--status-green)] shrink-0">✓</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => navigate("/settings/app")}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            title="Agent Settings"
          >
            <Settings size={14} />
          </button>
          <button
            onClick={() => setMessages([])}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            title="Clear conversation"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={() => setAgentPanelOpen(false)}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* No API key warning */}
      {!openRouterApiKey && (
        <div className="mx-4 mt-3 p-3 rounded-lg bg-[var(--status-amber-bg)] border border-[var(--status-amber)]/30 text-xs text-[var(--status-amber)] flex items-center gap-2">
          <span>⚠</span>
          <span>
            No OpenRouter API key set.{" "}
            <button
              onClick={() => navigate("/settings/app")}
              className="underline hover:no-underline"
            >
              Add in Settings
            </button>
          </span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 px-6 text-center">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: "linear-gradient(135deg, #1e3a5f 0%, #2d2d2d 100%)" }}
            >
              <span style={{
                background: "linear-gradient(135deg, #60a5fa 0%, #ffffff 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
                fontSize: 22,
                fontWeight: 700,
                lineHeight: 1,
              }}>✦</span>
            </div>
            <div>
              <p className="text-base font-semibold text-[var(--text-primary)]">SNN Agent</p>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Your AI WordPress management assistant. Ask me anything about your site.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 w-full mt-2">
              {[
                "Show me the last 5 published posts",
                "Check my site health status",
                "Create a draft post about...",
                "How many pending comments do I have?",
                "Show me active plugins",
                "What's my WooCommerce revenue this month?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="text-left text-xs px-3 py-2 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <MessageBubble key={msg.id} msg={msg} />
            ))}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Context indicator */}
      {site && (
        <div className="px-4 py-1.5 border-t border-[var(--border-subtle)]">
          <button
            onClick={() => setShowContext(!showContext)}
            className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors w-full"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-green)]" />
            Context: {site.name || site.url}
            <ChevronDown size={10} className={`ml-auto transition-transform ${showContext ? "rotate-180" : ""}`} />
          </button>
          {showContext && (
            <div className="mt-2 text-xs text-[var(--text-muted)] space-y-1 pb-1">
              <div className="flex justify-between">
                <span>Model</span>
                <span className="text-[var(--text-secondary)]">{openRouterModel}</span>
              </div>
              <div className="flex justify-between">
                <span>Max tokens</span>
                <span className="text-[var(--text-secondary)]">{agentMaxTokens.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Messages</span>
                <span className="text-[var(--text-secondary)]">{messages.filter((m) => m.role !== "tool").length}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Input */}
      <div className="px-4 py-4 border-t border-[var(--border-subtle)] shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask SNN Agent anything about your site..."
            rows={2}
            disabled={isThinking}
            className="flex-1 resize-none px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-tertiary)] border border-[var(--border-default)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors disabled:opacity-50"
            style={{ minHeight: 60, maxHeight: 120 }}
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || isThinking}
            className="p-2.5 rounded-xl transition-all disabled:opacity-40 shrink-0"
            style={{
              background: input.trim() && !isThinking
                ? "linear-gradient(135deg, #60a5fa 0%, #93c5fd 100%)"
                : "var(--bg-tertiary)",
              color: input.trim() && !isThinking ? "#0a0a0a" : "var(--text-muted)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {isThinking ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-1.5 text-center">
          Enter to send · Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
