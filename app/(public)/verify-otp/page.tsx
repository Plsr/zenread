import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpForm } from "@/components/blocks/OtpForm";
import { getVerifyOtpPage } from "@/data/services/pages/verifyOtpPage.service";
import { COOKIE_NAME } from "@/lib/util/constants";

export const metadata: Metadata = { title: "Enter code" };

const VerifyOtpPage = async () => {
  const cookieStore = await cookies();
  const email = cookieStore.get(COOKIE_NAME)?.value;

  if (!email) {
    // Also reached when verifyOtp deletes the cookie and this page re-renders.
    // cookies() has the new session cookie then, headers() does not.
    const { data } = await getVerifyOtpPage(cookieStore.toString());
    redirect(data.signedIn ? "/channel" : "/login");
  }

  return (
    <>
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Check your email
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the code we sent to{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>.
        </p>
      </div>
      <OtpForm email={email} />
      <p className="text-sm text-muted-foreground">
        No email after a few minutes? Check your spam folder. We also limit new
        accounts per day, so you may have to try again tomorrow.
      </p>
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
