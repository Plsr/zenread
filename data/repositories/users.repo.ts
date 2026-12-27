import { db, isDeadlock } from "@/lib/db";

export const hasAccount = (email: string) => db.users.exists(email);

// With everything that belongs to the user
export const deleteUser = async (id: string) => {
  for (let attempt = 1; ; attempt++) {
    try {
      await db.users.remove(id);
      return;
    } catch (error) {
      // Saving an article or moving a feed at the same time can deadlock with
      // this: they lock subscriptions or articles before the user.
      if (!isDeadlock(error) || attempt === 3) throw error;
      // Lets the other one finish, or this would lock the user first again.
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
};

// Keeps addresses and old sign-ins no longer than needed, as /privacy promises.
export const purgeExpired = async () => {
  await db.rateLimits.removeExpired();
  await db.otpCooldown.removeExpired();
  await db.users.removeExpiredSessions();
};
