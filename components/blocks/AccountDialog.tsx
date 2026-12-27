"use client";

import type { Account } from "@/lib/types";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { AccountSettings } from "./AccountSettings";

export const AccountDialog = ({ email, showCounts }: Account) => (
  <Dialog>
    <DialogTrigger asChild>
      <Button variant="ghost" size="sm" title={email} className="min-w-0">
        <span className="sr-only">Account settings: </span>
        <bdi className="truncate">{email}</bdi>
      </Button>
    </DialogTrigger>
    <DialogContent className="max-w-sm gap-6">
      <DialogHeader>
        <DialogTitle>Account</DialogTitle>
        <DialogDescription>
          Signed in as{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>
        </DialogDescription>
      </DialogHeader>
      <AccountSettings showCounts={showCounts} />
    </DialogContent>
  </Dialog>
);
