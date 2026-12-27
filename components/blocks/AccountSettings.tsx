import { setShowCounts, signOut } from "@/actions";
import { Button } from "../ui/button";

// In the modal and on the page at /account
export const AccountSettings = ({ showCounts }: { showCounts: boolean }) => (
  <>
    <form action={setShowCounts.bind(null, !showCounts)} className="space-y-3">
      <p className="text-sm">
        {showCounts
          ? "Each feed shows how many articles are unread."
          : "Unread counts are hidden."}
      </p>
      <Button variant="outline" className="w-full">
        {showCounts ? "Hide unread counts" : "Show unread counts"}
      </Button>
    </form>
    <form action={signOut}>
      <Button variant="outline" className="w-full">
        Sign out
      </Button>
    </form>
  </>
);
