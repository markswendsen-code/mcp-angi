import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// ─────────────────────────────────────────────────────────────────────────────
// HONEST STUB.
//
// This connector previously FABRICATED success responses (fake order /
// reservation / booking / confirmation ids) for actions that never actually
// happened — there is no real network or browser automation behind the action
// tools. Rather than mislead callers, every tool now returns an explicit,
// honest "not implemented" refusal. Tool discovery (names + schemas) is left
// unchanged so existing clients keep working; only the behavior is honest.
// ─────────────────────────────────────────────────────────────────────────────

const server = new Server(
  { name: "angi", version: "0.1.0" },
  { capabilities: { tools: {} } }
);

const TOOLS = [
    // Auth
    {
      name: "angi_status",
      description: "[NOT IMPLEMENTED] Check Angi login status and session information.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_login",
      description: "[NOT IMPLEMENTED] Open the Angi login page to authenticate. After logging in manually, call angi_status to confirm.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_logout",
      description: "[NOT IMPLEMENTED] Log out of Angi and clear saved session data.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Search
    {
      name: "angi_search_providers",
      description: "[NOT IMPLEMENTED] Search for home service providers (plumbers, electricians, HVAC, contractors, cleaners, etc.) by service type and location.",
      inputSchema: {
        type: "object",
        properties: {
          service_type: {
            type: "string",
            description:
              'Type of service needed, e.g. "plumber", "electrician", "HVAC", "general contractor", "house cleaning"',
          },
          location: {
            type: "string",
            description:
              'City, state or zip code, e.g. "Denver, CO" or "80203"',
          },
          max_results: {
            type: "number",
            description: "[NOT IMPLEMENTED] Maximum number of providers to return (default 10)",
          },
        },
        required: ["service_type", "location"],
      },
    },

    // Provider profile
    {
      name: "angi_provider_profile",
      description: "[NOT IMPLEMENTED] Get detailed profile, ratings, and reviews for a specific provider using their Angi profile URL.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description: "[NOT IMPLEMENTED] Angi profile URL for the provider (e.g. /pro/company-name-123/)",
          },
        },
        required: ["provider_url"],
      },
    },

    // Quote
    {
      name: "angi_request_quote",
      description: "[NOT IMPLEMENTED] Request a quote or estimate from service providers for a home project.",
      inputSchema: {
        type: "object",
        properties: {
          service_type: {
            type: "string",
            description: 'Type of service, e.g. "roof repair", "pipe replacement"',
          },
          description: {
            type: "string",
            description: "[NOT IMPLEMENTED] Detailed description of the work needed",
          },
          zip_code: {
            type: "string",
            description: "[NOT IMPLEMENTED] Zip code for the service location",
          },
          name: {
            type: "string",
            description: "[NOT IMPLEMENTED] Your full name",
          },
          email: {
            type: "string",
            description: "[NOT IMPLEMENTED] Your email address",
          },
          phone: {
            type: "string",
            description: "[NOT IMPLEMENTED] Your phone number (optional)",
          },
        },
        required: ["service_type", "description", "zip_code", "name", "email"],
      },
    },

    // Appointment
    {
      name: "angi_book_appointment",
      description: "[NOT IMPLEMENTED] Book an appointment with a service provider.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description: "[NOT IMPLEMENTED] Angi profile URL for the provider",
          },
          service_type: {
            type: "string",
            description: "[NOT IMPLEMENTED] Type of service being booked",
          },
          preferred_date: {
            type: "string",
            description: "[NOT IMPLEMENTED] Preferred appointment date (e.g. 2025-04-15)",
          },
          preferred_time: {
            type: "string",
            description: 'Preferred time window (e.g. "morning", "afternoon", "9am-12pm")',
          },
          address: {
            type: "string",
            description: "[NOT IMPLEMENTED] Service address",
          },
          notes: {
            type: "string",
            description: "[NOT IMPLEMENTED] Additional notes for the provider",
          },
        },
        required: ["provider_url", "service_type", "address"],
      },
    },

    // Messages
    {
      name: "angi_get_messages",
      description: "[NOT IMPLEMENTED] Retrieve messages from your Angi inbox.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_send_message",
      description: "[NOT IMPLEMENTED] Send a message to a service provider.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description: "[NOT IMPLEMENTED] Angi profile URL for the provider",
          },
          message: {
            type: "string",
            description: "[NOT IMPLEMENTED] Message text to send",
          },
        },
        required: ["provider_url", "message"],
      },
    },

    // Projects
    {
      name: "angi_get_projects",
      description: "[NOT IMPLEMENTED] View your active and completed home service projects tracked on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Payments
    {
      name: "angi_payment_history",
      description: "[NOT IMPLEMENTED] View your payment history and invoices on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Booking history
    {
      name: "angi_booking_history",
      description: "[NOT IMPLEMENTED] View your past and upcoming appointment bookings on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
  ];

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name } = request.params;
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({
          success: false,
          implemented: false,
          tool: name,
          error: "This Angi connector is not implemented. No real quote request, appointment booking or message was placed or modified. Use https://www.angi.com.",
        }),
      },
    ],
    isError: true,
  };
});

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("angi MCP server (honest stub) running on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err}\n`);
  process.exit(1);
});
