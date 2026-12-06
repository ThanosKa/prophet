"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  CreditCard,
  CheckCircle2,
  Zap,
  Loader2,
  AlertCircle,
  Clock,
  XCircle,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { redirectToStripeSession } from "@/lib/billing-requests";
import { useUser } from "@/contexts/user-context";
import { SubscriptionAlerts } from "@/components/account/subscription-alerts";
import { formatDollars } from "@prophet/shared/utils/balance";
import { describeAccountBalance } from "@/lib/credit-balance";
import { PURCHASED_CREDITS } from "@/lib/pricing";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.2,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: "easeOut" },
  },
};

export default function BillingPage() {
  const { user, balance, isLoading } = useUser();

  const [isBuyingCredits, setIsBuyingCredits] = useState(false);
  const [isManagingSubscription, setIsManagingSubscription] = useState(false);

  const handleBuyCredits = async () => {
    setIsBuyingCredits(true);
    await redirectToStripeSession({
      request: () =>
        fetch("/api/stripe/checkout/credits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }),
      redirect: (url) => {
        window.location.href = url;
      },
      notifyError: () =>
        toast.error("Something went wrong", {
          description: "Please try again later.",
        }),
    });
    setIsBuyingCredits(false);
  };

  const handleManageSubscription = async () => {
    setIsManagingSubscription(true);
    await redirectToStripeSession({
      request: () => fetch("/api/stripe/portal", { method: "POST" }),
      redirect: (url) => {
        window.location.href = url;
      },
      notifyError: () =>
        toast.error("Something went wrong", {
          description: "Please try again later.",
        }),
    });
    setIsManagingSubscription(false);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-10 bg-muted animate-pulse rounded" />
      </div>
    );
  }

  if (!user || !balance) {
    return null;
  }

  const currentTier = user.tier;
  const status = user.subscriptionStatus || "none";
  const balanceDisplay = describeAccountBalance(balance);
  const isCanceled = status === "canceled";
  const isIncomplete = status === "incomplete";
  const isPastDue = status === "past_due";

  return (
    <motion.div
      className="space-y-6"
      initial="hidden"
      animate="visible"
      variants={containerVariants}
    >
      <motion.div className="flex flex-col gap-2" variants={itemVariants}>
        <h2 className="text-3xl font-bold tracking-tight">
          Billing & Subscription
        </h2>
        <p className="text-muted-foreground">
          Manage your subscription and payment method.
        </p>
      </motion.div>

      <motion.div variants={itemVariants}>
        <SubscriptionAlerts
          tier={currentTier}
          status={user.subscriptionStatus}
          billingPeriodEnd={user.billingPeriodEnd}
        />
      </motion.div>

      <motion.div className="grid gap-6" variants={containerVariants}>
        <motion.div variants={itemVariants}>
          <Card className="border">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Current Plan</CardTitle>
                {currentTier === "free" && (
                  <Badge variant="secondary">Free</Badge>
                )}
                {currentTier === "pro" && <Badge variant="default">Pro</Badge>}
                {currentTier === "premium" && (
                  <Badge variant="default">Premium</Badge>
                )}
                {currentTier === "ultra" && (
                  <Badge variant="default">Ultra</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <div className="text-sm font-medium">Current Balance</div>
                <motion.div
                  className="text-2xl font-bold"
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.3, duration: 0.3 }}
                >
                  {balanceDisplay.total}
                </motion.div>
                {balanceDisplay.neverExpiresNote && (
                  <div className="text-sm text-muted-foreground">
                    {balanceDisplay.neverExpiresNote}
                  </div>
                )}
                {currentTier !== "free" && user.creditsIncluded > 0 && (
                  <div className="text-sm text-muted-foreground">
                    {formatDollars(user.creditsIncluded)}/mo included
                  </div>
                )}
              </div>
              {status === "active" && user.billingPeriodEnd && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  {user.cancelAtPeriodEnd ? (
                    <>
                      <Clock className="h-4 w-4 text-amber-500" />
                      Cancels{" "}
                      {format(new Date(user.billingPeriodEnd), "MMMM d, yyyy")}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      Renews{" "}
                      {format(new Date(user.billingPeriodEnd), "MMMM d, yyyy")}
                    </>
                  )}
                </div>
              )}
              {isPastDue && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" />
                  Payment failed — update required
                </div>
              )}
              {isIncomplete && (
                <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
                  <Clock className="h-4 w-4" />
                  Payment pending
                </div>
              )}
              {isCanceled && user.billingPeriodEnd && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Access until{" "}
                  {format(new Date(user.billingPeriodEnd), "MMMM d, yyyy")}
                </div>
              )}
            </CardContent>
            <CardFooter className="border-t bg-muted/50 px-6 py-4">
              <Button
                onClick={() => void handleManageSubscription()}
                variant="outline"
                className="w-full"
                disabled={!user.stripeCustomerId || isManagingSubscription}
              >
                {isManagingSubscription ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-2 h-4 w-4" />
                    Manage Subscription & Payment
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>
        </motion.div>

        <motion.div variants={itemVariants}>
          <Card className="border-primary/50">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" />
                <CardTitle>Extra Credits</CardTitle>
              </div>
              <CardDescription>
                Need more credits? Buy a one-time top-up without changing your
                plan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">
                    {formatDollars(PURCHASED_CREDITS.price)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {PURCHASED_CREDITS.credits.toLocaleString("en-US")} Credits
                    for {formatDollars(PURCHASED_CREDITS.price)} that never
                    expire
                  </p>
                </div>
                <Button
                  onClick={() => void handleBuyCredits()}
                  disabled={isBuyingCredits}
                  variant="outline"
                >
                  {isBuyingCredits ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Zap className="mr-2 h-4 w-4" />
                      Buy Credits
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
