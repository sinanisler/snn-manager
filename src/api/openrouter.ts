/**
 * OpenRouter API client for SNN Agent
 * Uses fetch() directly — not via Rust since this is an external AI API,
 * not a WordPress credential.
 */

import type { OpenRouterModel, AgentMessage } from "../types/wordpress";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

export interface OpenRouterChatMessage {
  role: "user" | "assistant" | "system" | "tool";
  content: string | OpenRouterContentPart[];
  tool_calls?: OpenRouterToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface OpenRouterContentPart {
  type: "text";
  text: string;
}

export interface OpenRouterToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface OpenRouterTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export interface OpenRouterRequest {
  model: string;
  messages: OpenRouterChatMessage[];
  tools?: OpenRouterTool[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  max_tokens?: number;
  temperature?: number;
  stream?: boolean;
}

export interface OpenRouterResponse {
  id: string;
  model: string;
  choices: Array<{
    message: {
      role: "assistant";
      content: string | null;
      tool_calls?: OpenRouterToolCall[];
    };
    finish_reason: "stop" | "tool_calls" | "length" | "content_filter";
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/** Fetch all available models from OpenRouter */
export async function fetchOpenRouterModels(apiKey: string): Promise<OpenRouterModel[]> {
  const res = await fetch(`${OPENROUTER_BASE}/models`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter models fetch failed: ${err}`);
  }
  const data = await res.json() as { data: OpenRouterModel[] };
  return data.data ?? [];
}

/** Send a chat completion request to OpenRouter */
export async function chatCompletion(
  apiKey: string,
  request: OpenRouterRequest
): Promise<OpenRouterResponse> {
  const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://snn-wp-manager.app",
      "X-Title": "SNN WordPress Manager",
    },
    body: JSON.stringify(request),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error: ${err}`);
  }
  return res.json() as Promise<OpenRouterResponse>;
}

/** Convert internal AgentMessage[] to OpenRouter format */
export function agentMessagesToOpenRouter(messages: AgentMessage[]): OpenRouterChatMessage[] {
  return messages
    .filter((m) => m.role !== "system")
    .map((m): OpenRouterChatMessage => {
      if (m.role === "tool") {
        return {
          role: "tool",
          tool_call_id: m.toolCall?.id ?? "call_0",
          content: typeof m.toolResult === "string"
            ? m.toolResult
            : JSON.stringify(m.toolResult),
        };
      }
      if (m.role === "assistant" && m.toolCall) {
        return {
          role: "assistant",
          content: m.content || null,
          tool_calls: [{
            id: m.toolCall.id,
            type: "function",
            function: {
              name: m.toolCall.name,
              arguments: JSON.stringify(m.toolCall.arguments),
            },
          }],
        } as OpenRouterChatMessage;
      }
      return { role: m.role as "user" | "assistant", content: m.content };
    });
}

/** WordPress REST API tools definition for the agent */
export const WP_AGENT_TOOLS: OpenRouterTool[] = [
  {
    type: "function",
    function: {
      name: "wp_get",
      description: "Make a GET request to a WordPress REST API endpoint. Use this to fetch posts, pages, users, comments, settings, plugins, themes, menus, templates, taxonomies, media, widgets, and any other WordPress content.",
      parameters: {
        type: "object",
        properties: {
          endpoint: {
            type: "string",
            description: "The REST endpoint path (e.g. 'wp-json/wp/v2/posts', 'wp-json/wp/v2/users', 'wp-json/wp-site-health/v1/tests/https-status')",
          },
          queryParams: {
            type: "object",
            description: "Optional query parameters as key-value pairs (e.g. {per_page: '10', status: 'publish'})",
          },
        },
        required: ["endpoint"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wp_post",
      description: "Make a POST request to create a new resource via the WordPress REST API (e.g. create post, create comment, create user, create taxonomy term).",
      parameters: {
        type: "object",
        properties: {
          endpoint: {
            type: "string",
            description: "The REST endpoint path",
          },
          body: {
            type: "object",
            description: "The request body as an object",
          },
        },
        required: ["endpoint", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wp_patch",
      description: "Make a PATCH/PUT request to update an existing resource via the WordPress REST API (e.g. update post, approve comment, change user role, activate plugin, switch theme).",
      parameters: {
        type: "object",
        properties: {
          endpoint: {
            type: "string",
            description: "The REST endpoint path including the resource ID",
          },
          body: {
            type: "object",
            description: "The fields to update",
          },
        },
        required: ["endpoint", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wp_delete",
      description: "Make a DELETE request to remove a resource via the WordPress REST API (e.g. delete post, delete comment, delete user, delete media).",
      parameters: {
        type: "object",
        properties: {
          endpoint: {
            type: "string",
            description: "The REST endpoint path including the resource ID",
          },
          force: {
            type: "boolean",
            description: "Whether to permanently delete (bypass trash). Default false.",
          },
        },
        required: ["endpoint"],
      },
    },
  },
];
