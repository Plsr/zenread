import { db } from "@/lib/db";

export const isDatabaseFull = () => db.storage.isFull();
