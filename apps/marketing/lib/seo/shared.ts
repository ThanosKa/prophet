import type { UseCaseSlug } from "./use-cases";

export type SEOPageData = {
  slug: string;
  title: string;
  keyword: string;
  h1: string;
  description: string;
};

export type ProfessionData = {
  scenarios: Array<{ title: string; description: string }>;
  relatedUseCases: UseCaseSlug[];
  recommendedModel: "haiku" | "sonnet" | "opus";
  typicalSessionCost: string;
} & SEOPageData;

export type GuideData = {
  difficulty: "beginner" | "intermediate" | "advanced";
  estimatedTime: string;
  steps: Array<{ title: string; description: string }>;
  proTips: string[];
  examplePrompts: string[];
  relatedSlugs: string[];
} & SEOPageData;

export type IntegrationData = {
  platform: string;
  tasks: string[];
  examplePrompts: string[];
} & SEOPageData;

export type IndustryData = {
  challenges: string[];
  workflows: Array<{ title: string; description: string }>;
  relatedProfessions: string[];
  relatedUseCases: string[];
} & SEOPageData;

export { BASE_URL, CHROME_STORE_URL } from "@/lib/constants";
