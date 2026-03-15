import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {
  initBrowser,
  closeBrowser,
  checkLoginStatus,
  initiateLogin,
  logout,
  searchProviders,
  getProviderProfile,
  requestQuote,
  bookAppointment,
  getMessages,
  sendMessage,
  getProjects,
  getPaymentHistory,
  getBookingHistory,
} from "./browser.js";

// ─── Server ───────────────────────────────────────────────────────────────────

const server = new Server(
  { name: "angi", version: "0.1.0" },
  { capabilities: { tools: {} } }
);

// ─── Tool Definitions ─────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // Auth
    {
      name: "angi_status",
      description: "Check Angi login status and session information.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_login",
      description:
        "Open the Angi login page to authenticate. After logging in manually, call angi_status to confirm.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_logout",
      description: "Log out of Angi and clear saved session data.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Search
    {
      name: "angi_search_providers",
      description:
        "Search for home service providers (plumbers, electricians, HVAC, contractors, cleaners, etc.) by service type and location.",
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
            description: "Maximum number of providers to return (default 10)",
          },
        },
        required: ["service_type", "location"],
      },
    },

    // Provider profile
    {
      name: "angi_provider_profile",
      description:
        "Get detailed profile, ratings, and reviews for a specific provider using their Angi profile URL.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description:
              "Angi profile URL for the provider (e.g. /pro/company-name-123/)",
          },
        },
        required: ["provider_url"],
      },
    },

    // Quote
    {
      name: "angi_request_quote",
      description:
        "Request a quote or estimate from service providers for a home project.",
      inputSchema: {
        type: "object",
        properties: {
          service_type: {
            type: "string",
            description: 'Type of service, e.g. "roof repair", "pipe replacement"',
          },
          description: {
            type: "string",
            description: "Detailed description of the work needed",
          },
          zip_code: {
            type: "string",
            description: "Zip code for the service location",
          },
          name: {
            type: "string",
            description: "Your full name",
          },
          email: {
            type: "string",
            description: "Your email address",
          },
          phone: {
            type: "string",
            description: "Your phone number (optional)",
          },
        },
        required: ["service_type", "description", "zip_code", "name", "email"],
      },
    },

    // Appointment
    {
      name: "angi_book_appointment",
      description: "Book an appointment with a service provider.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description: "Angi profile URL for the provider",
          },
          service_type: {
            type: "string",
            description: "Type of service being booked",
          },
          preferred_date: {
            type: "string",
            description: "Preferred appointment date (e.g. 2025-04-15)",
          },
          preferred_time: {
            type: "string",
            description: 'Preferred time window (e.g. "morning", "afternoon", "9am-12pm")',
          },
          address: {
            type: "string",
            description: "Service address",
          },
          notes: {
            type: "string",
            description: "Additional notes for the provider",
          },
        },
        required: ["provider_url", "service_type", "address"],
      },
    },

    // Messages
    {
      name: "angi_get_messages",
      description: "Retrieve messages from your Angi inbox.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
    {
      name: "angi_send_message",
      description: "Send a message to a service provider.",
      inputSchema: {
        type: "object",
        properties: {
          provider_url: {
            type: "string",
            description: "Angi profile URL for the provider",
          },
          message: {
            type: "string",
            description: "Message text to send",
          },
        },
        required: ["provider_url", "message"],
      },
    },

    // Projects
    {
      name: "angi_get_projects",
      description:
        "View your active and completed home service projects tracked on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Payments
    {
      name: "angi_payment_history",
      description: "View your payment history and invoices on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },

    // Booking history
    {
      name: "angi_booking_history",
      description:
        "View your past and upcoming appointment bookings on Angi.",
      inputSchema: { type: "object", properties: {}, required: [] },
    },
  ],
}));

// ─── Tool Handlers ────────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  try {
    await initBrowser();

    switch (name) {
      // ── Auth ──────────────────────────────────────────────────────────────
      case "angi_status": {
        const status = await checkLoginStatus();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(status, null, 2),
            },
          ],
        };
      }

      case "angi_login": {
        const msg = await initiateLogin();
        return { content: [{ type: "text", text: msg }] };
      }

      case "angi_logout": {
        const msg = await logout();
        return { content: [{ type: "text", text: msg }] };
      }

      // ── Search ────────────────────────────────────────────────────────────
      case "angi_search_providers": {
        const providers = await searchProviders(
          args.service_type as string,
          args.location as string,
          (args.max_results as number | undefined) ?? 10
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(providers, null, 2),
            },
          ],
        };
      }

      // ── Provider Profile ──────────────────────────────────────────────────
      case "angi_provider_profile": {
        const profile = await getProviderProfile(args.provider_url as string);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(profile, null, 2),
            },
          ],
        };
      }

      // ── Quote ─────────────────────────────────────────────────────────────
      case "angi_request_quote": {
        const quote = await requestQuote({
          serviceType: args.service_type as string,
          description: args.description as string,
          zipCode: args.zip_code as string,
          name: args.name as string,
          email: args.email as string,
          phone: args.phone as string | undefined,
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(quote, null, 2),
            },
          ],
        };
      }

      // ── Appointment ───────────────────────────────────────────────────────
      case "angi_book_appointment": {
        const appt = await bookAppointment({
          providerUrl: args.provider_url as string,
          serviceType: args.service_type as string,
          preferredDate: args.preferred_date as string | undefined,
          preferredTime: args.preferred_time as string | undefined,
          address: args.address as string,
          notes: args.notes as string | undefined,
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(appt, null, 2),
            },
          ],
        };
      }

      // ── Messages ──────────────────────────────────────────────────────────
      case "angi_get_messages": {
        const messages = await getMessages();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(messages, null, 2),
            },
          ],
        };
      }

      case "angi_send_message": {
        const result = await sendMessage({
          providerUrl: args.provider_url as string,
          message: args.message as string,
        });
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      // ── Projects ──────────────────────────────────────────────────────────
      case "angi_get_projects": {
        const projects = await getProjects();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(projects, null, 2),
            },
          ],
        };
      }

      // ── Payments ──────────────────────────────────────────────────────────
      case "angi_payment_history": {
        const payments = await getPaymentHistory();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(payments, null, 2),
            },
          ],
        };
      }

      // ── Booking History ───────────────────────────────────────────────────
      case "angi_booking_history": {
        const bookings = await getBookingHistory();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(bookings, null, 2),
            },
          ],
        };
      }

      default:
        return {
          content: [
            {
              type: "text",
              text: `Unknown tool: ${name}. Available tools: angi_status, angi_login, angi_logout, angi_search_providers, angi_provider_profile, angi_request_quote, angi_book_appointment, angi_get_messages, angi_send_message, angi_get_projects, angi_payment_history, angi_booking_history`,
            },
          ],
          isError: true,
        };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const suggestions: Record<string, string> = {
      angi_status: "Try calling angi_login to open the login page.",
      angi_search_providers:
        "Make sure location is a valid US city/state or zip code.",
      angi_get_messages:
        "You may need to log in first. Try angi_login then angi_status.",
      angi_get_projects:
        "You may need to log in first. Try angi_login then angi_status.",
      angi_payment_history:
        "You may need to log in first. Try angi_login then angi_status.",
      angi_booking_history:
        "You may need to log in first. Try angi_login then angi_status.",
    };

    return {
      content: [
        {
          type: "text",
          text: `Error: ${msg}${suggestions[name] ? `\n\nTip: ${suggestions[name]}` : ""}`,
        },
      ],
      isError: true,
    };
  }
});

// ─── Run ──────────────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);

server.onclose = async () => {
  await closeBrowser();
};
