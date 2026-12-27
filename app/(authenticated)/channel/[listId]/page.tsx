import { redirect } from "next/navigation";
import { getListPage } from "@/data/services/pages/listPage.service";

const Page = async () => {
  const { error } = await getListPage();
  if (error) {
    redirect("/login");
  }

  return (
    <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
      Select an article
    </div>
  );
};

export default Page;
