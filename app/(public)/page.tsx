import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getOperator } from "@/lib/operator";

const HomePage = async () => {
  const { name, email } = await getOperator();

  return (
    <>
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          A quiet RSS reader
        </h1>
        <p className="text-sm text-muted-foreground">
          Follow the websites you like and read their articles in one calm
          place. No ads and no recommendations. All you need is an email address.
        </p>
      </div>
      <Button asChild>
        <Link href="/channel">Start reading</Link>
      </Button>
      {(name || email) && (
        <p className="text-sm text-muted-foreground">
          {name && <>Run by {name}. </>}
          {email && (
            <>
              Questions or abuse reports:{" "}
              <a href={`mailto:${email}`} className="wrap-anywhere underline underline-offset-4">
                {email}
              </a>
            </>
          )}
        </p>
      )}
    </>
  );
};

export default HomePage;
