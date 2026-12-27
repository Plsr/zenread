import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpForm } from "@/components/blocks/OtpForm";
import { getVerifyOtpPage } from "@/data/services/app/(public)/verify-otp/page.service";
import { COOKIE_NAME } from "@/lib/util/constants";

export const metadata: Metadata = { title: "Enter code" };

const VerifyOtpPage = async () => {
  const cookieStore = await cookies();
  const email = cookieStore.get(COOKIE_NAME)?.value;

  if (!email) {
    // Also reached when verifyOtp deletes the cookie and this page re-renders.
    // cookies() has the new session cookie then, headers() does not.
    const { signedIn } = await getVerifyOtpPage(cookieStore.toString());
    redirect(signedIn ? "/channel" : "/login");
  }

  return (
    <>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Check your email
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the code we sent to{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>.
        </p>
      </div>
      <OtpForm email={email} />
      <Link
        href="/login"
        className="self-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Use a different email
      </Link>
    </>
  );
};

export default VerifyOtpPage;
