import {
  describeBalance,
  type BalanceDisplay,
} from "@prophet/shared/utils/balance";
import type { User } from "@/lib/db/schema";

type BalanceColumns = Pick<User, "creditsRemaining" | "purchasedCredits">;

export function totalCredits(user: BalanceColumns): number {
  return user.creditsRemaining + user.purchasedCredits;
}

export type Balance = {
  subscription: number;
  purchased: number;
  total: number;
};

export function balanceOf(user: BalanceColumns): Balance {
  return {
    subscription: user.creditsRemaining,
    purchased: user.purchasedCredits,
    total: totalCredits(user),
  };
}

export function withTotalBalance<T extends BalanceColumns>(user: T): T {
  return { ...user, creditsRemaining: totalCredits(user) };
}

export function describeAccountBalance(balance: Balance): BalanceDisplay {
  return describeBalance({
    creditsRemaining: balance.total,
    purchasedCredits: balance.purchased,
  });
}
