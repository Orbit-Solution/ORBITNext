/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

export type PlatformId =
  | "claude"
  | "cursor"
  | "vscode"
  | "antigravity"
  | "chatgpt"
  | "inspector";

export type OsType = "macos" | "windows";

export interface PlatformGuide {
  id: PlatformId;
  name: string;
  tagline: string;
  badge: string;
  transport: string;
  configPath: Record<OsType, string>;
  downloadFilename: string;
  steps: Record<OsType, string[]>;
  verifySteps: string[];
  starterPrompt: string;
  buildConfig: (endpoint: string, authHeader: string) => string;
}

export const PLATFORM_GUIDES: PlatformGuide[] = [
  {
    id: "claude",
    name: "Claude Desktop",
    tagline: "Best for founders managing ERP operations & custom dashboards in natural language",
    badge: "Most Popular",
    transport: "Stdio Bridge (mcp-remote → Streamable HTTP)",
    configPath: {
      macos: "~/Library/Application Support/Claude/claude_desktop_config.json",
      windows: "%APPDATA%\\Claude\\claude_desktop_config.json",
    },
    downloadFilename: "claude_desktop_config.json",
    steps: {
      macos: [
        "Open Claude Desktop and click Claude → Settings (⌘ + ,) in the top macOS menu bar.",
        "Select Developer in the left sidebar, then click Edit Config to open claude_desktop_config.json.",
        "Paste the JSON configuration below into the file (merge inside mcpServers if you already have other servers) and save.",
        "Completely quit Claude Desktop (⌘ + Q) and reopen it so it loads the OrbitNext MCP server.",
      ],
      windows: [
        "Open Claude Desktop and click the top-left menu → File → Settings.",
        "Select Developer in the left sidebar, then click Edit Config to open claude_desktop_config.json.",
        "Paste the JSON configuration below into the file and save.",
        "Fully close Claude Desktop (including the system tray icon) and reopen it.",
      ],
    },
    verifySteps: [
      "Start a new chat and click the Search & Tools icon below the message box.",
      "Confirm 'orbitnext' is listed with 27 available ERP tools.",
      "Paste the Starter Test Prompt below and watch Claude query your live OrbitNext ERP.",
    ],
    starterPrompt:
      "Show me a quick summary of my company's revenue this month and list any products running low in stock.",
    buildConfig: (endpoint, authHeader) =>
      JSON.stringify(
        {
          mcpServers: {
            orbitnext: {
              command: "npx",
              args: ["-y", "mcp-remote", endpoint, "--header", `Authorization: ${authHeader}`],
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "cursor",
    name: "Cursor",
    tagline: "Ideal for technical founders & developers customizing ERP forms and workflows",
    badge: "Native HTTP",
    transport: "Streamable HTTP (Direct)",
    configPath: {
      macos: "~/.cursor/mcp.json  (or .cursor/mcp.json inside your project)",
      windows: "%USERPROFILE%\\.cursor\\mcp.json  (or .cursor\\mcp.json)",
    },
    downloadFilename: "mcp.json",
    steps: {
      macos: [
        "Open Cursor → Settings (⌘ + Shift + J) → Features → MCP.",
        "Click '+ Add new global MCP server' (this opens ~/.cursor/mcp.json).",
        "Paste the JSON configuration below and save the file.",
        "Click the Refresh icon next to 'orbitnext' until the status dot turns green.",
      ],
      windows: [
        "Open Cursor → Settings (Ctrl + Shift + J) → Features → MCP.",
        "Click '+ Add new global MCP server' (opens %USERPROFILE%\\.cursor\\mcp.json).",
        "Paste the JSON configuration below and save.",
        "Click Refresh next to 'orbitnext' until the status indicator turns green.",
      ],
    },
    verifySteps: [
      "Open Cursor Agent chat (⌘ + L / Ctrl + L) and switch to Agent mode.",
      "Confirm 'orbitnext' shows a green dot with 27 tools enabled.",
      "Paste the Starter Test Prompt below to inspect your live Sales Invoice schema.",
    ],
    starterPrompt:
      "Show me a safe preview of adding a Vehicle Plate Number field to my Sales Invoice before saving anything.",
    buildConfig: (endpoint, authHeader) =>
      JSON.stringify(
        {
          mcpServers: {
            orbitnext: {
              url: endpoint,
              headers: {
                Authorization: authHeader,
              },
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "vscode",
    name: "VS Code",
    tagline: "Native GitHub Copilot Agent Mode & MCP server integration",
    badge: "Native HTTP",
    transport: "Streamable HTTP (Direct)",
    configPath: {
      macos: ".vscode/mcp.json  (workspace) or User Settings → mcp.json",
      windows: ".vscode\\mcp.json  (workspace) or User Settings → mcp.json",
    },
    downloadFilename: "mcp.json",
    steps: {
      macos: [
        "Open VS Code and press ⌘ + Shift + P to open the Command Palette.",
        "Run 'MCP: Open User Configuration' (or create .vscode/mcp.json in your workspace).",
        "Paste the JSON configuration below and save.",
        "Click the 'Start' CodeLens button that appears right above 'orbitnext' inside mcp.json.",
      ],
      windows: [
        "Open VS Code and press Ctrl + Shift + P to open the Command Palette.",
        "Run 'MCP: Open User Configuration' (or create .vscode\\mcp.json in your workspace).",
        "Paste the JSON configuration below and save.",
        "Click the 'Start' CodeLens button above 'orbitnext' inside mcp.json.",
      ],
    },
    verifySteps: [
      "Open Copilot Chat and switch the mode dropdown to Agent.",
      "Click the Tools (wrench) icon and confirm OrbitNext tools are checked.",
      "Run the Starter Test Prompt below.",
    ],
    starterPrompt:
      "List all overdue customer invoices and summarize how much money is currently unpaid.",
    buildConfig: (endpoint, authHeader) =>
      JSON.stringify(
        {
          servers: {
            orbitnext: {
              type: "http",
              url: endpoint,
              headers: {
                Authorization: authHeader,
              },
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "antigravity",
    name: "Antigravity & Gemini CLI",
    tagline: "Google Antigravity IDE & Gemini CLI native MCP integration",
    badge: "Native HTTP",
    transport: "Streamable HTTP (Direct)",
    configPath: {
      macos: "~/.gemini/config/mcp_config.json  (Gemini CLI: ~/.gemini/settings.json)",
      windows: "%USERPROFILE%\\.gemini\\config\\mcp_config.json",
    },
    downloadFilename: "mcp_config.json",
    steps: {
      macos: [
        "Open (or create) ~/.gemini/config/mcp_config.json (or ~/.gemini/settings.json for Gemini CLI).",
        "Paste the JSON configuration below and save the file.",
        "In Antigravity, click Additional Options (...) → MCP Servers and click Refresh.",
        "Start a new chat — all 27 OrbitNext tools and 8 prompt templates are automatically injected.",
      ],
      windows: [
        "Open (or create) %USERPROFILE%\\.gemini\\config\\mcp_config.json.",
        "Paste the JSON configuration below and save.",
        "In Antigravity, open Additional Options (...) → MCP Servers → Refresh.",
        "Start a new chat to use all 27 OrbitNext MCP tools.",
      ],
    },
    verifySteps: [
      "Open Additional Options (...) → MCP Servers and verify 'orbitnext' is Connected.",
      "In Gemini CLI, run /mcp to confirm all 27 tools appear.",
      "Paste the Starter Test Prompt below.",
    ],
    starterPrompt:
      "Give me a quick summary of my business KPIs and preview setting up a Purchase Order approval workflow.",
    buildConfig: (endpoint, authHeader) =>
      JSON.stringify(
        {
          mcpServers: {
            orbitnext: {
              url: endpoint,
              headers: {
                Authorization: authHeader,
              },
            },
          },
        },
        null,
        2,
      ),
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    tagline: "Connect OrbitNext MCP as a custom MCP Connector in ChatGPT",
    badge: "Web UI",
    transport: "Streamable HTTP (Connector)",
    configPath: {
      macos: "ChatGPT Web → Settings → Connectors / Apps → Create Connector",
      windows: "ChatGPT Web → Settings → Connectors / Apps → Create Connector",
    },
    downloadFilename: "orbitnext-chatgpt-connector.json",
    steps: {
      macos: [
        "Open ChatGPT on the web and go to Settings → Connectors (or Apps & Connectors).",
        "Enable Developer Mode if prompted, then click Create Custom MCP Connector.",
        "Set Name = 'OrbitNext ERP' and MCP Server URL = your endpoint shown below.",
        "Choose Bearer / Custom Header authentication, paste your Authorization token, and click Create.",
      ],
      windows: [
        "Open ChatGPT on the web and go to Settings → Connectors (or Apps & Connectors).",
        "Enable Developer Mode if prompted, then click Create Custom MCP Connector.",
        "Set Name = 'OrbitNext ERP' and MCP Server URL = your endpoint shown below.",
        "Add your Authorization header token and click Create.",
      ],
    },
    verifySteps: [
      "Start a new ChatGPT conversation and enable the OrbitNext ERP connector.",
      "Ask ChatGPT the Starter Test Prompt below.",
    ],
    starterPrompt:
      "Give me a quick briefing on my monthly revenue, low-stock items, and overdue customer invoices.",
    buildConfig: (endpoint, authHeader) =>
      JSON.stringify(
        {
          connectorName: "OrbitNext ERP",
          mcpServerUrl: endpoint,
          transport: "Streamable HTTP",
          headers: {
            Authorization: authHeader,
          },
        },
        null,
        2,
      ),
  },
  {
    id: "inspector",
    name: "MCP Inspector",
    tagline: "Official visual browser debugger — test all 27 tools & 8 prompts in 30 seconds",
    badge: "No AI Client Needed",
    transport: "Streamable HTTP (Direct)",
    configPath: {
      macos: "Terminal: npx @modelcontextprotocol/inspector",
      windows: "PowerShell: npx @modelcontextprotocol/inspector",
    },
    downloadFilename: "orbitnext-inspector.json",
    steps: {
      macos: [
        "Run 'npx @modelcontextprotocol/inspector' in your macOS Terminal and open the local URL it prints.",
        "Click the blue 'Add Servers' button in the top-right (or Edit the Streamable HTTP example card).",
        "Set Transport = Streamable HTTP, URL = your OrbitNext MCP endpoint, and add Header 'Authorization'.",
        "Flip the toggle to Connected — browse both Tools (27) and Prompts (8) visually!",
      ],
      windows: [
        "Run 'npx @modelcontextprotocol/inspector' in PowerShell and open the local URL.",
        "Click 'Add Servers' in the top-right.",
        "Set Transport = Streamable HTTP, URL = your OrbitNext MCP endpoint, and add Header 'Authorization'.",
        "Flip the toggle to Connected to explore all 27 Tools and 8 Prompts.",
      ],
    },
    verifySteps: [
      "Confirm the server status turns green (Connected).",
      "Open the Tools tab and run 'get_company_kpis' or 'get_doctype_schema'.",
      "Open the Prompts tab to see all 8 built-in OrbitNext business prompt templates.",
    ],
    starterPrompt:
      "Open the Tools tab and click any read-only tool (like Company KPIs or Overdue Invoices) to test your live ERP connection.",
    buildConfig: (endpoint, authHeader) =>
      `npx @modelcontextprotocol/inspector\n\n# In the Inspector UI:\n# Transport: Streamable HTTP\n# URL:       ${endpoint}\n# Header:    Authorization: ${authHeader}`,
  },
];
