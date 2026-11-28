import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { RelatedLinks } from "@/components/RelatedLinks";
import { breadcrumbJsonLd } from "@/lib/structured-data";
import { professions, getProfession } from "@/lib/seo/professions";
import { CHROME_STORE_URL } from "@/lib/seo/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return professions.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const profession = getProfession(slug);
  if (!profession) return {};
  return {
    title: { absolute: profession.title },
    description: profession.description,
    alternates: { canonical: `/for/${profession.slug}` },
  };
}

const modelLabels: Record<string, string> = {
  haiku: "Haiku 5.5",
  sonnet: "Sonnet 5.5",
  opus: "Opus 5.5",
};

const modelDescriptions: Record<string, string> = {
  haiku:
    "Claude Haiku 5.5 is the fastest and most affordable model. It handles straightforward tasks like drafting emails, answering questions, and summarizing content with low latency and minimal cost. Ideal when speed and budget matter more than deep reasoning.",
  sonnet:
    "Claude Sonnet 5.5 balances capability and cost. It handles complex tasks like code review, detailed analysis, and nuanced writing while keeping token costs reasonable. The best default choice for most professional workflows.",
  opus: "Claude Opus 5.5 is the most capable model, designed for tasks that require deep reasoning, multi-step analysis, and expert-level output. Best for research synthesis, complex problem-solving, and situations where quality justifies the higher token cost.",
};

export default async function ProfessionPage({ params }: PageProps) {
  const { slug } = await params;
  const profession = getProfession(slug);
  if (!profession) notFound();

  const role = profession.h1.replace("Prophet for ", "").toLowerCase();

  return (
    <main className="flex flex-col min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", url: "https://prophetchrome.com" },
              {
                name: "For Your Profession",
                url: "https://prophetchrome.com/for",
              },
              {
                name: profession.h1.replace("Prophet for ", ""),
                url: `https://prophetchrome.com/for/${profession.slug}`,
              },
            ]),
          ),
        }}
      />
      <Header />

      <section className="py-20 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold mb-4">
            {profession.h1}
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            {profession.description}
          </p>
        </div>
      </section>

      <section className="py-16 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-3">
            A day in the life of {role}
          </h2>
          <p className="text-muted-foreground mb-8">
            Real scenarios where Prophet saves you time and keeps you in flow.
            Each of these tasks can be started from any browser tab — just open
            the side panel and ask.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {profession.scenarios.map((scenario) => (
              <Card key={scenario.title}>
                <CardHeader>
                  <CardTitle className="text-base">{scenario.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  {scenario.description}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-3">
            What {role} use Prophet for most
          </h2>
          <p className="text-muted-foreground mb-8">
            These are the most common ways{" "}
            {profession.h1.replace("Prophet for ", "").toLowerCase()} use
            Prophet in their daily workflow.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {profession.relatedUseCases.map((useCase) => (
              <li key={useCase} className="flex items-center gap-2 text-sm">
                <div className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                <Link
                  href={`/use-cases/${useCase}`}
                  className="text-primary hover:underline capitalize"
                >
                  {useCase.replace(/-/g, " ")}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="py-16 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-3">Recommended Model</h2>
          <p className="text-muted-foreground mb-8">
            Prophet gives you access to three Claude models. Based on typical{" "}
            {profession.h1.replace("Prophet for ", "").toLowerCase()} workflows,
            we recommend starting with:
          </p>
          <Card className="bg-muted/30">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3 mb-3">
                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-medium">
                  {modelLabels[profession.recommendedModel]}
                </span>
                <span className="text-sm text-muted-foreground">
                  Recommended
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {modelDescriptions[profession.recommendedModel]}
              </p>
            </CardContent>
          </Card>
          <p className="text-sm text-muted-foreground mt-4">
            You can switch models at any time from the chat interface. All three
            models — Haiku 5.5, Sonnet 5.5, and Opus 5.5 — are available on
            every plan.
          </p>
        </div>
      </section>

      <section className="py-16 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-3">Typical Cost</h2>
          <p className="text-muted-foreground mb-8">
            Prophet uses pay-per-use pricing based on actual AI token
            consumption. There are no per-message fees — you pay only for the
            processing power each conversation uses.
          </p>
          <Card className="bg-muted/30">
            <CardContent className="pt-6">
              <div className="flex items-baseline gap-2 mb-3">
                <span className="text-2xl font-bold">
                  {profession.typicalSessionCost}
                </span>
                <span className="text-sm text-muted-foreground">
                  per session
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                This range reflects typical sessions for{" "}
                {profession.h1.replace("Prophet for ", "").toLowerCase()} using
                the {modelLabels[profession.recommendedModel]} model. Shorter
                questions cost less; longer multi-turn conversations cost more.
                You can track your exact usage in your{" "}
                <Link
                  href="/account/usage"
                  className="text-primary hover:underline"
                >
                  account dashboard
                </Link>
                .
              </p>
            </CardContent>
          </Card>
          <p className="text-sm text-muted-foreground mt-4">
            The Free plan includes a one-time $0.07 in credits to try Haiku — no
            credit card required.{" "}
            <Link href="/pricing" className="text-primary hover:underline">
              View all plans
            </Link>
            , or price your own workload with the{" "}
            <Link
              href="/tools/ai-api-cost-calculator"
              className="text-primary hover:underline"
            >
              AI API cost calculator
            </Link>
            .
          </p>
        </div>
      </section>

      <section className="py-16 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <RelatedLinks
            title="Before you install"
            intro="The questions people in this role usually want answered before adding another extension to Chrome."
            links={[
              {
                href: "/best-claude-chrome-extensions",
                anchor: "Best Chrome extensions for Claude AI",
                context:
                  "the five production-quality Claude extensions compared on models, automation and price.",
              },
              {
                href: "/best-ai-sidebar-extensions",
                anchor: "Best AI sidebar extensions for Chrome",
                context:
                  "the wider side panel category if you are not committed to Claude.",
              },
              {
                href: "/free-claude-ai",
                anchor: "Free Claude AI: every free tier and limit",
                context:
                  "what you can get done at $0, and where the caps actually bite.",
              },
              {
                href: "/how-it-works",
                anchor: "How Prophet works",
                context:
                  "the accessibility-tree approach behind the browser automation, step by step.",
              },
              {
                href: "/blog/are-ai-chrome-extensions-safe",
                anchor: "Are AI Chrome extensions safe?",
                context:
                  "which permissions are normal and which should give you pause.",
              },
              {
                href: "/for",
                anchor: "Prophet for other professions",
                context: "the same breakdown for eleven other roles.",
              },
            ]}
          />
        </div>
      </section>

      <section className="py-16 text-center">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold mb-4">Start Using Prophet Today</h2>
          <p className="text-muted-foreground mb-6">
            Install the extension and bring Claude AI into your browser. Free
            plan available — no credit card required.
          </p>
          <Button asChild>
            <Link href={CHROME_STORE_URL}>Add to Chrome</Link>
          </Button>
        </div>
      </section>

      <Footer />
    </main>
  );
}
