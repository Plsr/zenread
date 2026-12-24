"use server";

import { XMLParser } from "fast-xml-parser";
import { decode } from "he";
import { addChannel as addChannelDb } from "./lib/database";
import { auth, getUserId, sendOtpEmail } from "./lib/auth";
import { pool } from "./lib/db";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_NAME } from "./lib/util/constants";

export const addChannel = async (_prevState: unknown, formData: FormData) => {
  const feedUrl = String(formData.get("feedUrl") ?? "").trim();
  // The URL goes back with every error so the form can keep it.
  const fail = (message: string) => ({ status: "error", message, feedUrl });

  if (!(await getUserId())) {
    return fail("Please sign in first");
  }

  const url = URL.parse(feedUrl);
  if (!url || !["http:", "https:"].includes(url.protocol)) {
    return fail("Enter a full URL starting with http:// or https://");
  }

  let feed;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      return fail(`The server responded with an error (${res.status})`);
    }

    // TODO: This might be too restrictive, adapt once more feeds are tried
    // This might even be documented somewhere, so check that
    const contentType = res.headers.get("content-type")?.split(";")[0];
    if (
      !contentType ||
      !["application/rss+xml", "text/xml", "application/xml"].includes(
        contentType
      )
    ) {
      return fail("This URL is not an RSS feed");
    }

    const jsonData = new XMLParser({}).parse(await res.text());
    feed = jsonData.rss?.channel ?? jsonData.feed;
  } catch (error) {
    console.error("Failed to load feed", error);
    return fail("Could not load a feed from this URL");
  }

  if (!feed) {
    return fail("No feed found at this URL");
  }

  const title = ["string", "number"].includes(typeof feed.title)
    ? decode(String(feed.title)).trim()
    : "";

  try {
    await addChannelDb(url.href, title || url.host);
  } catch (error) {
    console.error("Failed to save feed", error);
    return fail("Could not save the feed");
  }

  return { status: "success", message: "", feedUrl: "" };
};

export const signOut = async () => {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
};

// auth.api calls skip better-auth's rate limiter, hence the cooldown here.
export const sendOtp = async (email: string) => {
  const address = email.toLowerCase();
  const tooSoon = {
    status: "error",
    message: "Please wait a minute before requesting another code",
  };

  // One plain address only: nodemailer would mail every entry of a list, and
  // reads "a(1)@x.com" as a@x.com, which would get around the cooldown.
  if (!/^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/.test(address)) {
    return { status: "error", message: "Invalid email address" };
  }

  // Unset means anyone may sign up. Checking here is enough: this is the only
  // place a sign-in code is created.
  const allowed = process.env.ALLOWED_EMAILS;
  if (allowed && !allowed.toLowerCase().split(",").map((a) => a.trim()).includes(address)) {
    return { status: "error", message: "This email address is not allowed to sign in" };
  }

  try {
    // Not derived from better-auth's verification row: that one is deleted
    // after too many wrong codes. A single statement, so parallel sends lose.
    const claimed = await pool.query(
      `INSERT INTO otp_cooldown (email) VALUES ($1)
       ON CONFLICT (email) DO UPDATE SET sent_at = now()
       WHERE otp_cooldown.sent_at < now() - interval '60 seconds'`,
      [address]
    );

    if (!claimed.rowCount) {
      return tooSoon;
    }

    // Created and sent separately: sendVerificationOTP swallows SMTP errors.
    const otp = await auth.api.createVerificationOTP({
      body: { email: address, type: "sign-in" },
    });

    try {
      await sendOtpEmail(address, otp);
    } catch (error) {
      await pool.query("DELETE FROM otp_cooldown WHERE email = $1", [address]);
      throw error;
    }
  } catch (error) {
    console.error("Failed to send OTP", error);
    return {
      status: "error",
      message: "Could not send the code",
    };
  }

  (await cookies()).set(COOKIE_NAME, address, {
    httpOnly: true,
  });

  return {
    status: "success",
  };
};

export const verifyOtp = async (email: string, otp: string) => {
  try {
    await auth.api.signInEmailOTP({ body: { email, otp } });
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Sign-in failed",
    };
  }

  (await cookies()).delete(COOKIE_NAME);

  return {
    status: "success",
  };
};

// This feels a little weird to do, but is what the next.js docs suggest
// https://nextjs.org/docs/app/api-reference/functions/redirect#client-component
export const navigate = async (path: string) => {
  redirect(path);
};
