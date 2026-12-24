"use client";

import { useState } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { AddChannelForm } from "./AddChannelForm";

export const AddChannel = () => {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add feed</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add feed</DialogTitle>
          <DialogDescription>
            Paste the address of an RSS feed to subscribe to it.
          </DialogDescription>
        </DialogHeader>
        {/* Unmounts on close, so the form is fresh every time. */}
        <AddChannelForm onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
};
