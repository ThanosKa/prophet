import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { RelatedLinks } from "@/components/related-links";
import {
  breadcrumbNode,
  graphJsonLd,
  softwareApplicationNode,
} from "@/lib/structured-data";
import { faqNode } from "@/lib/faqs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { comparisons, getComparisonBySlug } from "@/lib/seo/comparisons";
import { PURCHASED_CREDITS, TIER_CONFIG } from "@/lib/pricing";
import { formatDollars } from "@prophet/shared/utils/balance";

const PROPHET_CREDIT_RULES = [
  "1 credit is 1 cent. Every Turn (one call to Claude) is charged by the tokens it uses, and costs at least 1 credit.",
  `New accounts get a one-time ${formatDollars(TIER_CONFIG.free.credits)} to try Haiku. No card needed.`,
  `${formatDollars(PURCHASED_CREDITS.credits)} of credits can be bought once, with no plan. Credits you buy once never expire.`,
  `Plans: Pro ${formatDollars(TIER_CONFIG.pro.price)}, Premium ${formatDollars(TIER_CONFIG.premium.price)} and Ultra ${formatDollars(TIER_CONFIG.ultra.price)} a month, each giving credits equal to its price. Plan credits renew monthly, do not roll over, and are spent first.`,
  "Haiku, Sonnet and Opus are available on every plan, including the free credits. All sales are final.",
];

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  return comparisons.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = getComparisonBySlug(slug);
  if (!data) return {};
  return {
    title: { absolute: data.title },
    description: data.description,
    alternates: { canonical: `/compare/${data.slug}` },
  };
}

export default async function ComparisonPage({ params }: Props) {
  const { slug } = await params;
  const data = getComparisonBySlug(slug);
  if (!data) notFound();
  const firstClause = (data.chooseCompetitorIf.split(/\.\s/)[0] ?? "").replace(
    /\.$/,
    "",
  );

  const otherComparisons = comparisons
    .filter((c) => c.slug !== data.slug)
    .slice(0, 3);

  return (
    <main className="flex flex-col min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            graphJsonLd([
              softwareApplicationNode,
              ...(data.faq.length > 0 ? [faqNode(data.faq)] : []),
              breadcrumbNode([
                { name: "Home", url: "https://prophetchrome.com" },
                { name: "Compare", url: "https://prophetchrome.com/compare" },
                {
                  name: `Prophet vs ${data.competitor}`,
                  url: `https://prophetchrome.com/compare/${data.slug}`,
                },
              ]),
            ]),
          ),
        }}
      />
      <Header />

      <div className="py-20 flex-1">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h1 className="text-3xl sm:text-4xl font-bold mb-4">{data.h1}</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              {data.description}
            </p>
            {data.lastModified && (
              <p className="text-xs text-muted-foreground mt-2">
                Last updated:{" "}
                {new Date(data.lastModified).toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </p>
            )}
          </div>

          <Card className="mb-12 border-primary/30">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 mb-3">
                <Badge>Quick Verdict</Badge>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                {data.verdict}
              </p>
            </CardContent>
          </Card>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6">
              Feature Comparison: Prophet vs {data.competitor}
            </h2>
            <p className="text-muted-foreground mb-6">
              A side-by-side breakdown of how Prophet and {data.competitor}{" "}
              handle the key capabilities you need from a browser AI extension.
              This comparison covers page understanding, automation depth,
              pricing, model selection, and data privacy.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[180px] font-semibold">
                    Feature
                  </TableHead>
                  <TableHead className="font-semibold">Prophet</TableHead>
                  <TableHead className="font-semibold">
                    {data.competitor}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.featureMatrix.map((row) => (
                  <TableRow key={row.feature}>
                    <TableCell className="font-medium">{row.feature}</TableCell>
                    <TableCell>{row.prophet}</TableCell>
                    <TableCell>{row.competitor}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">Where Prophet Wins</h2>
            <p className="text-muted-foreground mb-4">
              Prophet&apos;s core advantages come from its architectural
              decisions: the accessibility tree for page understanding, Chrome
              DevTools Protocol for automation, and a usage-based billing model
              that aligns cost with value.
            </p>
            <div className="space-y-3">
              {data.prophetAdvantages.map((adv, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="h-1.5 w-1.5 rounded-full bg-primary mt-2 shrink-0" />
                  <p className="text-muted-foreground">{adv}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">
              Where {data.competitor} Wins
            </h2>
            <p className="text-muted-foreground mb-4">
              {data.competitor} has legitimate advantages that matter depending
              on your use case. Here is where it pulls ahead:
            </p>
            <div className="space-y-3">
              {data.competitorAdvantages.map((adv, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground mt-2 shrink-0" />
                  <p className="text-muted-foreground">{adv}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">
              Which Should You Choose?
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                <strong className="text-foreground">Choose Prophet if</strong>{" "}
                you need an AI that can actually interact with web pages --
                clicking buttons, filling forms, navigating between pages, and
                managing tabs with its 19 browser tools. Its pay-per-use pricing
                also makes it the better choice for users whose AI usage varies
                month to month. If you value open source transparency and want
                to verify exactly what data your browser extension collects,
                Prophet&apos;s public GitHub repository gives you that
                assurance.
              </p>
              <p>
                <strong className="text-foreground">
                  Choose {data.competitor} if
                </strong>{" "}
                {firstClause.charAt(0).toLowerCase() + firstClause.slice(1)}.
                The full list is in &ldquo;When {data.competitor} is the better
                choice&rdquo; below.
              </p>
              <p>
                Both tools can be installed side by side in Chrome, so you can
                test each on your actual workflow before committing.
                Prophet&apos;s free tier includes a one-time $0.07 in credits --
                enough to try it on Haiku and see whether it meets your needs.
              </p>
            </div>
          </section>

          {data.howYouPay && (
            <section className="mb-12">
              <h2 className="text-2xl font-bold mb-4">
                How you pay: Prophet vs {data.competitor}
              </h2>
              <h3 className="font-semibold mb-2">Prophet</h3>
              <ul className="space-y-2 text-muted-foreground mb-4">
                {PROPHET_CREDIT_RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-3">
                    <div className="h-1.5 w-1.5 rounded-full bg-primary mt-2 shrink-0" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              <h3 className="font-semibold mb-2">{data.competitor}</h3>
              <p className="text-muted-foreground leading-relaxed">
                {data.howYouPay.competitorPlans}
              </p>
            </section>
          )}

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">
              Pricing: Prophet vs {data.competitor} in practice
            </h2>
            <h3 className="font-semibold mb-2">
              {data.pricingReality.heading}
            </h3>
            <p className="text-muted-foreground leading-relaxed mb-4">
              {data.pricingReality.body}
            </p>
            <p className="text-muted-foreground leading-relaxed">
              To price your own usage rather than ours, the{" "}
              <Link
                href="/tools/ai-api-cost-calculator"
                className="text-primary hover:underline"
              >
                AI API cost calculator
              </Link>{" "}
              works from your real message volume, and{" "}
              <Link
                href="/blog/pay-per-use-ai-vs-subscription"
                className="text-primary hover:underline"
              >
                pay-per-use AI vs subscription pricing
              </Link>{" "}
              explains where the break-even sits. Full tier details are on the{" "}
              <Link href="/pricing" className="text-primary hover:underline">
                Prophet pricing page
              </Link>
              .
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">
              Switching between Prophet and {data.competitor}
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              {data.switchingNotes}
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4">
              When {data.competitor} is the better choice
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              {data.chooseCompetitorIf}
            </p>
          </section>

          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6">
              Prophet vs {data.competitor}: common questions
            </h2>
            <div className="space-y-6">
              {data.faq.map((item) => (
                <div key={item.question}>
                  <h3 className="font-semibold mb-2">{item.question}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <RelatedLinks
            title="Other comparisons and next steps"
            intro="If you are still narrowing the field, these cover the neighbouring options and the wider category."
            links={[
              ...otherComparisons.map((c) => ({
                href: `/compare/${c.slug}`,
                anchor: `Prophet vs ${c.competitor}`,
                context: c.description,
              })),
              {
                href: "/best-ai-chrome-extensions",
                anchor: "Best AI Chrome extensions in 2026",
                context:
                  "nine extensions ranked, including this one, with free tiers and real prices.",
              },
              {
                href: "/best-claude-chrome-extensions",
                anchor: "Best Chrome extensions for Claude AI",
                context:
                  "the Claude-specific ranking if you have already settled on the model.",
              },
              {
                href: "/free-claude-ai",
                anchor: "Free Claude AI: every free tier and limit",
                context:
                  "what you can do without paying either product a cent.",
              },
            ]}
          />
        </div>
      </div>

      <section className="py-16 text-center border-t">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-4">Try Prophet Free</h2>
          <p className="text-muted-foreground mb-6">
            Install the extension, get $0.07 in free credits, and see how
            accessibility-tree automation compares to {data.competitor}. No
            credit card required.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild>
              <Link href="https://chromewebstore.google.com/detail/prophet/febgdmgcdimmjfkfblbpjmkjfepmfkif">
                Add to Chrome
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/pricing">View Pricing</Link>
            </Button>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
