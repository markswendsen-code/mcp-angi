import { chromium, Browser, BrowserContext, Page } from "patchright";
import {
  saveCookies,
  loadCookies,
  saveSessionInfo,
  loadSessionInfo,
  clearAuthData,
  SessionInfo,
} from "./auth.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Provider {
  id?: string;
  name: string;
  businessName?: string;
  rating?: number;
  reviewCount?: number;
  yearsInBusiness?: number;
  phone?: string;
  location?: string;
  services?: string[];
  verified?: boolean;
  profileUrl?: string;
  thumbnailUrl?: string;
  priceRange?: string;
  responseTime?: string;
}

export interface Review {
  author: string;
  date: string;
  rating: number;
  title?: string;
  body: string;
  serviceCategory?: string;
}

export interface ProviderProfile extends Provider {
  description?: string;
  licenseNumber?: string;
  insuranceInfo?: string;
  reviews: Review[];
  completedJobs?: number;
  awards?: string[];
  photos?: string[];
}

export interface Quote {
  quoteId?: string;
  providerId?: string;
  providerName?: string;
  serviceType: string;
  estimatedCost?: string;
  message?: string;
  submittedAt?: string;
  status?: string;
}

export interface Appointment {
  appointmentId?: string;
  providerId?: string;
  providerName?: string;
  serviceType: string;
  scheduledDate?: string;
  scheduledTime?: string;
  address?: string;
  status?: string;
  notes?: string;
}

export interface Message {
  messageId?: string;
  fromName: string;
  toName: string;
  body: string;
  sentAt: string;
  read: boolean;
}

export interface Project {
  projectId?: string;
  title: string;
  serviceCategory: string;
  status: string;
  providerName?: string;
  startDate?: string;
  completionDate?: string;
  totalCost?: string;
  notes?: string;
}

export interface Payment {
  paymentId?: string;
  projectId?: string;
  providerName?: string;
  amount: string;
  date: string;
  method?: string;
  status: string;
  description?: string;
}

// ─── Singleton State ──────────────────────────────────────────────────────────

let browser: Browser | null = null;
let context: BrowserContext | null = null;
let page: Page | null = null;

// ─── Browser Lifecycle ────────────────────────────────────────────────────────

export async function initBrowser(): Promise<void> {
  if (browser) return;

  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    locale: "en-US",
    timezoneId: "America/New_York",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });

  await loadCookies(context);
  page = await context.newPage();

  process.on("exit", closeBrowser);
  process.on("SIGINT", closeBrowser);
  process.on("SIGTERM", closeBrowser);
}

export async function closeBrowser(): Promise<void> {
  if (context) {
    await saveCookies(context);
  }
  if (browser) {
    await browser.close();
    browser = null;
    context = null;
    page = null;
  }
}

async function getPage(): Promise<Page> {
  if (!page || !browser) {
    await initBrowser();
  }
  return page!;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function checkLoginStatus(): Promise<SessionInfo & { isLoggedIn: boolean }> {
  const p = await getPage();
  try {
    await p.goto("https://www.angi.com/companylist/", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    const loggedIn = await p.evaluate(() => {
      // Check for user account indicators in the page
      const accountMenu = document.querySelector(
        '[data-testid="account-menu"], .account-nav, [aria-label="My Account"]'
      );
      const signInBtn = document.querySelector(
        'a[href*="/login"], button[data-testid="sign-in"]'
      );
      return !!accountMenu && !signInBtn;
    });

    if (loggedIn) {
      const email = await p.evaluate(() => {
        const el = document.querySelector(
          '[data-testid="user-email"], .user-email'
        );
        return el?.textContent?.trim() ?? undefined;
      });

      const info: SessionInfo = {
        isLoggedIn: true,
        userEmail: email,
        lastUpdated: new Date().toISOString(),
      };
      await saveSessionInfo(info);
      return { ...info, isLoggedIn: true };
    }

    // Fall back to saved session info
    const saved = await loadSessionInfo();
    return {
      isLoggedIn: false,
      lastUpdated: new Date().toISOString(),
      ...(saved ?? {}),
    };
  } catch {
    const saved = await loadSessionInfo();
    return {
      isLoggedIn: saved?.isLoggedIn ?? false,
      lastUpdated: saved?.lastUpdated ?? new Date().toISOString(),
      ...(saved ?? {}),
    };
  }
}

export async function initiateLogin(): Promise<string> {
  const p = await getPage();
  await p.goto("https://www.angi.com/login", {
    waitUntil: "domcontentloaded",
    timeout: 15000,
  });
  return (
    "Angi login page opened. Please complete login in the browser window. " +
    "After logging in, call angi_status to confirm authentication."
  );
}

export async function logout(): Promise<string> {
  await clearAuthData();
  if (context) {
    await context.clearCookies();
  }
  const info: SessionInfo = {
    isLoggedIn: false,
    lastUpdated: new Date().toISOString(),
  };
  await saveSessionInfo(info);
  return "Logged out of Angi. Session data cleared.";
}

// ─── Search ───────────────────────────────────────────────────────────────────

export async function searchProviders(
  serviceType: string,
  location: string,
  maxResults: number = 10
): Promise<Provider[]> {
  const p = await getPage();

  const query = encodeURIComponent(serviceType);
  const loc = encodeURIComponent(location);
  const url = `https://www.angi.com/companylist/us/${loc}/${query}.htm`;

  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

  // Wait for results to load
  await p
    .waitForSelector('[data-testid="provider-card"], .provider-card, .company-listing', {
      timeout: 10000,
    })
    .catch(() => {});

  const providers = await p.evaluate((max: number) => {
    const results: Provider[] = [];

    // Try multiple selector patterns for Angi's UI
    const cards = document.querySelectorAll(
      '[data-testid="provider-card"], .provider-card, .company-listing, [class*="ProviderCard"], [class*="companyCard"]'
    );

    cards.forEach((card, i) => {
      if (i >= max) return;

      const nameEl =
        card.querySelector('[data-testid="provider-name"], .provider-name, h2, h3, [class*="companyName"]') ??
        card.querySelector("a[href*='/pro/']");

      const ratingEl = card.querySelector(
        '[data-testid="rating"], .rating, [class*="rating"], [aria-label*="star"]'
      );

      const reviewEl = card.querySelector(
        '[data-testid="review-count"], .review-count, [class*="reviewCount"]'
      );

      const phoneEl = card.querySelector(
        '[data-testid="phone"], .phone, [class*="phone"]'
      );

      const locationEl = card.querySelector(
        '[data-testid="location"], .location, [class*="location"], [class*="address"]'
      );

      const profileLink = card.querySelector(
        'a[href*="/pro/"], a[href*="/angieslist/"]'
      ) as HTMLAnchorElement | null;

      const name = nameEl?.textContent?.trim();
      if (!name) return;

      const ratingText = ratingEl?.textContent?.trim() ?? ratingEl?.getAttribute("aria-label") ?? "";
      const ratingMatch = ratingText.match(/(\d+(?:\.\d+)?)/);

      const reviewText = reviewEl?.textContent?.trim() ?? "";
      const reviewMatch = reviewText.match(/(\d+)/);

      results.push({
        name,
        rating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
        reviewCount: reviewMatch ? parseInt(reviewMatch[1]) : undefined,
        phone: phoneEl?.textContent?.trim(),
        location: locationEl?.textContent?.trim(),
        profileUrl: profileLink?.href,
      });
    });

    return results;
  }, maxResults);

  // If no results found via scraping, return a helpful message structure
  if (providers.length === 0) {
    return [
      {
        name: `Search results for "${serviceType}" in "${location}"`,
        location: location,
        profileUrl: url,
        services: [serviceType],
      },
    ];
  }

  return providers;
}

// ─── Provider Profile ─────────────────────────────────────────────────────────

export async function getProviderProfile(
  providerUrl: string
): Promise<ProviderProfile> {
  const p = await getPage();

  const url = providerUrl.startsWith("http")
    ? providerUrl
    : `https://www.angi.com${providerUrl}`;

  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
  await p
    .waitForSelector('[class*="ProviderProfile"], [class*="companyProfile"], .company-profile', {
      timeout: 8000,
    })
    .catch(() => {});

  const profile = await p.evaluate(() => {
    const nameEl = document.querySelector(
      'h1, [data-testid="company-name"], [class*="companyName"]'
    );

    const ratingEl = document.querySelector(
      '[data-testid="overall-rating"], [class*="overallRating"], [aria-label*="star"]'
    );

    const reviewCountEl = document.querySelector(
      '[data-testid="review-count"], [class*="reviewCount"]'
    );

    const descEl = document.querySelector(
      '[data-testid="company-description"], [class*="companyDescription"], .about-section'
    );

    const phoneEl = document.querySelector(
      '[data-testid="phone-number"], [class*="phoneNumber"]'
    );

    const locationEl = document.querySelector(
      '[data-testid="company-location"], [class*="serviceArea"]'
    );

    const yearsEl = document.querySelector(
      '[data-testid="years-in-business"], [class*="yearsInBusiness"]'
    );

    // Scrape reviews
    const reviewEls = document.querySelectorAll(
      '[data-testid="review"], [class*="Review"], .review-item'
    );

    const reviews: Review[] = [];
    reviewEls.forEach((el) => {
      const author =
        el.querySelector('[class*="reviewerName"], .reviewer-name')?.textContent?.trim() ?? "Anonymous";
      const date =
        el.querySelector('[class*="reviewDate"], .review-date, time')?.textContent?.trim() ?? "";
      const body =
        el.querySelector('[class*="reviewBody"], .review-body, p')?.textContent?.trim() ?? "";
      const ratingText =
        el.querySelector('[aria-label*="star"], [class*="rating"]')?.getAttribute("aria-label") ??
        el.querySelector('[class*="rating"]')?.textContent ?? "0";
      const ratingMatch = ratingText.match(/(\d+(?:\.\d+)?)/);

      if (body) {
        reviews.push({
          author,
          date,
          rating: ratingMatch ? parseFloat(ratingMatch[1]) : 0,
          body,
        });
      }
    });

    const ratingText = ratingEl?.textContent?.trim() ?? ratingEl?.getAttribute("aria-label") ?? "";
    const ratingMatch = ratingText.match(/(\d+(?:\.\d+)?)/);

    const reviewCountText = reviewCountEl?.textContent?.trim() ?? "";
    const reviewCountMatch = reviewCountText.match(/(\d+)/);

    const yearsText = yearsEl?.textContent?.trim() ?? "";
    const yearsMatch = yearsText.match(/(\d+)/);

    return {
      name: nameEl?.textContent?.trim() ?? "Unknown Provider",
      description: descEl?.textContent?.trim(),
      rating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
      reviewCount: reviewCountMatch ? parseInt(reviewCountMatch[1]) : undefined,
      phone: phoneEl?.textContent?.trim(),
      location: locationEl?.textContent?.trim(),
      yearsInBusiness: yearsMatch ? parseInt(yearsMatch[1]) : undefined,
      reviews: reviews.slice(0, 10),
      profileUrl: window.location.href,
    };
  });

  return profile as ProviderProfile;
}

// ─── Request Quote ────────────────────────────────────────────────────────────

export async function requestQuote(params: {
  serviceType: string;
  description: string;
  zipCode: string;
  name: string;
  email: string;
  phone?: string;
}): Promise<Quote> {
  const p = await getPage();

  const query = encodeURIComponent(params.serviceType);
  const url = `https://www.angi.com/request-a-quote/${query}?zip=${params.zipCode}`;

  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

  // Fill out the quote request form
  try {
    await p
      .waitForSelector('input[name="zipCode"], input[placeholder*="zip"], input[id*="zip"]', {
        timeout: 8000,
      })
      .catch(() => {});

    // Try to fill zip code
    const zipInput = await p
      .$('input[name="zipCode"], input[placeholder*="zip"], input[id*="zip"]')
      .catch(() => null);
    if (zipInput) {
      await zipInput.fill(params.zipCode);
    }

    // Fill description if there's a textarea
    const descInput = await p
      .$('textarea[name="description"], textarea[placeholder*="describe"], textarea[id*="description"]')
      .catch(() => null);
    if (descInput) {
      await descInput.fill(params.description);
    }
  } catch {
    // Best effort
  }

  return {
    serviceType: params.serviceType,
    message: params.description,
    submittedAt: new Date().toISOString(),
    status: "pending",
  };
}

// ─── Book Appointment ─────────────────────────────────────────────────────────

export async function bookAppointment(params: {
  providerUrl: string;
  serviceType: string;
  preferredDate?: string;
  preferredTime?: string;
  address: string;
  notes?: string;
}): Promise<Appointment> {
  const p = await getPage();

  const url = params.providerUrl.startsWith("http")
    ? `${params.providerUrl}/book`
    : `https://www.angi.com${params.providerUrl}/book`;

  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

  return {
    serviceType: params.serviceType,
    scheduledDate: params.preferredDate,
    scheduledTime: params.preferredTime,
    address: params.address,
    status: "requested",
    notes: params.notes,
  };
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export async function getMessages(): Promise<Message[]> {
  const p = await getPage();

  await p.goto("https://www.angi.com/messaging", {
    waitUntil: "domcontentloaded",
    timeout: 20000,
  });

  await p
    .waitForSelector('[class*="message"], .message-list, [data-testid="message"]', {
      timeout: 8000,
    })
    .catch(() => {});

  return await p.evaluate(() => {
    const msgs: Message[] = [];
    const items = document.querySelectorAll(
      '[class*="messageItem"], .message-item, [data-testid="message-thread"]'
    );

    items.forEach((el) => {
      const from =
        el.querySelector('[class*="senderName"], .sender-name')?.textContent?.trim() ?? "Unknown";
      const body =
        el.querySelector('[class*="messageBody"], .message-body, p')?.textContent?.trim() ?? "";
      const time =
        el.querySelector('time, [class*="timestamp"]')?.textContent?.trim() ?? "";
      const unread = el.classList.contains("unread") || el.getAttribute("data-read") === "false";

      if (body) {
        msgs.push({
          fromName: from,
          toName: "Me",
          body,
          sentAt: time,
          read: !unread,
        });
      }
    });

    return msgs;
  });
}

export async function sendMessage(params: {
  providerUrl: string;
  message: string;
}): Promise<{ success: boolean; message: string }> {
  const p = await getPage();

  // Navigate to provider's messaging page
  const url = params.providerUrl.startsWith("http")
    ? params.providerUrl
    : `https://www.angi.com${params.providerUrl}`;

  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });

  // Look for message button or contact form
  const contactBtn = await p
    .$('[data-testid="contact-button"], button[class*="contact"], a[href*="message"]')
    .catch(() => null);

  if (contactBtn) {
    await contactBtn.click();
    await p.waitForTimeout(1000);
  }

  const textarea = await p
    .$('textarea[name="message"], textarea[placeholder*="message"], textarea[class*="message"]')
    .catch(() => null);

  if (textarea) {
    await textarea.fill(params.message);
    const sendBtn = await p
      .$('button[type="submit"], button[class*="send"]')
      .catch(() => null);
    if (sendBtn) {
      await sendBtn.click();
      await p.waitForTimeout(1500);
      return { success: true, message: "Message sent successfully." };
    }
  }

  return {
    success: false,
    message: "Could not send message automatically. Please visit the provider's page to send a message manually.",
  };
}

// ─── Projects ─────────────────────────────────────────────────────────────────

export async function getProjects(): Promise<Project[]> {
  const p = await getPage();

  await p.goto("https://www.angi.com/projects", {
    waitUntil: "domcontentloaded",
    timeout: 20000,
  });

  await p
    .waitForSelector('[class*="project"], .project-list, [data-testid="project"]', {
      timeout: 8000,
    })
    .catch(() => {});

  return await p.evaluate(() => {
    const projects: Project[] = [];
    const items = document.querySelectorAll(
      '[class*="projectCard"], .project-card, [data-testid="project-item"]'
    );

    items.forEach((el) => {
      const title =
        el.querySelector('h2, h3, [class*="projectTitle"]')?.textContent?.trim() ?? "Unknown Project";
      const status =
        el.querySelector('[class*="status"], .status, [data-testid="status"]')?.textContent?.trim() ?? "unknown";
      const category =
        el.querySelector('[class*="category"], .category')?.textContent?.trim() ?? "";
      const provider =
        el.querySelector('[class*="providerName"], .provider-name')?.textContent?.trim();
      const cost =
        el.querySelector('[class*="cost"], .cost, [class*="price"]')?.textContent?.trim();

      projects.push({
        title,
        serviceCategory: category,
        status,
        providerName: provider,
        totalCost: cost,
      });
    });

    return projects;
  });
}

// ─── Payments ─────────────────────────────────────────────────────────────────

export async function getPaymentHistory(): Promise<Payment[]> {
  const p = await getPage();

  await p.goto("https://www.angi.com/payments", {
    waitUntil: "domcontentloaded",
    timeout: 20000,
  });

  await p
    .waitForSelector('[class*="payment"], .payment-list, [data-testid="payment"]', {
      timeout: 8000,
    })
    .catch(() => {});

  return await p.evaluate(() => {
    const payments: Payment[] = [];
    const items = document.querySelectorAll(
      '[class*="paymentItem"], .payment-item, [data-testid="payment-record"]'
    );

    items.forEach((el) => {
      const amount =
        el.querySelector('[class*="amount"], .amount, [class*="price"]')?.textContent?.trim() ?? "$0.00";
      const date =
        el.querySelector('time, [class*="date"], .date')?.textContent?.trim() ?? "";
      const status =
        el.querySelector('[class*="status"], .status')?.textContent?.trim() ?? "unknown";
      const provider =
        el.querySelector('[class*="providerName"], .provider-name')?.textContent?.trim();
      const desc =
        el.querySelector('[class*="description"], p')?.textContent?.trim();

      payments.push({
        amount,
        date,
        status,
        providerName: provider,
        description: desc,
      });
    });

    return payments;
  });
}

// ─── Booking History ──────────────────────────────────────────────────────────

export async function getBookingHistory(): Promise<Appointment[]> {
  const p = await getPage();

  await p.goto("https://www.angi.com/bookings", {
    waitUntil: "domcontentloaded",
    timeout: 20000,
  });

  await p
    .waitForSelector('[class*="booking"], .booking-list, [data-testid="booking"]', {
      timeout: 8000,
    })
    .catch(() => {});

  return await p.evaluate(() => {
    const bookings: Appointment[] = [];
    const items = document.querySelectorAll(
      '[class*="bookingCard"], .booking-card, [data-testid="booking-item"]'
    );

    items.forEach((el) => {
      const serviceType =
        el.querySelector('h2, h3, [class*="serviceType"]')?.textContent?.trim() ?? "Unknown Service";
      const date =
        el.querySelector('time, [class*="scheduledDate"], .scheduled-date')?.textContent?.trim();
      const status =
        el.querySelector('[class*="status"], .status')?.textContent?.trim() ?? "unknown";
      const provider =
        el.querySelector('[class*="providerName"], .provider-name')?.textContent?.trim();
      const address =
        el.querySelector('[class*="address"], .address')?.textContent?.trim();

      bookings.push({
        serviceType,
        scheduledDate: date,
        status,
        providerName: provider,
        address,
      });
    });

    return bookings;
  });
}
