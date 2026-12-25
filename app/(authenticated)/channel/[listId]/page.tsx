import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth";

const Page = async () => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  return (
    <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
      Select an article
    </div>
  );
};

export default Page;
