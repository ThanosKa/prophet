export type FeatureMatrixEntry = {
  feature: string;
  prophet: string;
  competitor: string;
};

export type ComparisonEntry = {
  slug: string;
  competitor: string;
  h1: string;
  title: string;
  description: string;
  keyword: string;
  featureMatrix: FeatureMatrixEntry[];
  prophetAdvantages: string[];
  competitorAdvantages: string[];
  verdict: string;
  pricingReality: { heading: string; body: string };
  howYouPay?: { competitorPlans: string };
  lastModified?: string;
  switchingNotes: string;
  chooseCompetitorIf: string;
  faq: { question: string; answer: string }[];
};

export type AlternativeEntry = {
  slug: string;
  competitor: string;
  h1: string;
  title: string;
  description: string;
  painPoints: string[];
  solutions: string[];
};

export const comparisons: ComparisonEntry[] = [
  {
    slug: "prophet-vs-claude-in-chrome",
    competitor: "Claude in Chrome",
    h1: "Prophet vs Claude in Chrome: Which Browser AI Extension Is Better?",
    title: "Prophet vs Claude in Chrome: Price, Models, Automation",
    description:
      "Claude in Chrome needs a paid Claude plan (Pro from $20/mo) and runs only in Google Chrome. Prophet runs Claude pay-per-use with 19 browser tools.",
    keyword: "prophet vs claude in chrome",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree snapshot (text, no screenshots)",
        competitor: "Page text, DOM state and screenshots",
      },
      {
        feature: "Browser Actions",
        prophet:
          "19 tools via Chrome DevTools Protocol (click, fill, navigate, scroll, tabs)",
        competitor: "Reads, clicks, types, navigates and fills forms",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits (no subscription required)",
        competitor: "Included with a paid Claude plan",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor: "$20/month (Claude Pro, billed monthly)",
      },
      {
        feature: "Plans",
        prophet: "Free, Pro, Premium, Ultra, or one-time credit packs",
        competitor: "Pro, Max, Ultra, Team, Enterprise (not Free)",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor: "All public Claude models",
      },
      {
        feature: "Browsers",
        prophet: "Chrome (side panel)",
        competitor: "Google Chrome only, not other Chromium browsers or mobile",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Text page snapshots (no screenshots) sent to Claude; page content not stored in our database",
        competitor:
          "Collects website content, per its Chrome Web Store privacy disclosure",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "Not listed as open source",
      },
    ],
    prophetAdvantages: [
      "Pay-per-use pricing means you only pay for what you use instead of committing to a $20+/month Claude plan",
      "Reads the accessibility tree as text and never sends screenshots, so each step sends the model structured text rather than images",
      "Targets elements by unique ID from that snapshot instead of by position on the screen",
      "Fully open source, so you can read exactly what the extension sends and where",
    ],
    competitorAdvantages: [
      "Built by Anthropic, with first-party support and nothing extra to pay if you already have a paid Claude plan",
      "Can take screenshots, so it can work with charts, canvas apps and visual layouts that the accessibility tree does not describe",
      "Offers every public Claude model and can read console output, network requests and DOM state for developers",
    ],
    verdict:
      "Is Claude in Chrome free? No: it needs a paid Claude plan, and the Free plan does not include it (Anthropic's help center and claude.com/pricing, read December 2026). If you want Claude in the browser without a Claude plan, Prophet is the alternative: Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5 pay-per-use, with $0.07 in credits free once and $10 top-ups that never expire. This is the only comparison on this site where the competitor is the model vendor itself, and that changes the calculus. Both extensions run Claude in Chrome's side panel and both can act on the page: per Anthropic's help center (support.claude.com/en/articles/12012173, read November 2026), Claude in Chrome reads page text, clicks, types, navigates, fills forms and takes screenshots. The real differences are price and perception. Claude in Chrome comes with a paid Claude plan (Pro, Max, Ultra, Team or Enterprise), so its floor is Claude Pro at $20/month billed monthly, and it runs only in Google Chrome. Prophet has no subscription floor: you buy credits and pay for the tokens each Turn uses. Prophet also never sends screenshots; it reads the accessibility tree as text and targets elements by ID, which suits forms, tables and ordinary web apps. Claude in Chrome can also look at screenshots, which helps on canvas apps and charts. The honest summary: if you already pay for Claude, use Claude in Chrome; if you do not want a subscription, or want to read the extension's source, use Prophet.",
    pricingReality: {
      heading: "The $20 floor",
      body: "Claude in Chrome has no standalone price because it is not a standalone product — it is included with paid Claude plans and not available on the Free plan. As of November 2026 (claude.com/pricing), the entry cost is $20/month for Claude Pro billed monthly ($17/month billed annually), or a Team standard seat at $25/user/month billed monthly ($20 billed annually). It is the same price whether you run one task this month or four hundred. Prophet starts at $0 with a one-time $0.07 of credits and no card, then bills pay-per-use credits for the tokens you actually use. The arithmetic inverts at high volume: if you use Claude all day, every day, a flat plan eventually becomes the cheaper deal, and at that point a Claude plan plus Claude in Chrome is the rational purchase.",
    },
    switchingNotes:
      'Nothing transfers, and nothing needs to. Claude in Chrome keeps its conversation history inside your claude.ai account, where it stays; Prophet keeps its own history against your Prophet account. The two extensions can sit side by side in Chrome, so the low-risk path is to install Prophet alongside your existing plan and run the same task through both. One adjustment helps: Prophet finds elements by their label and role, so semantic instructions ("click the Submit button in the checkout form") work better than positional ones ("click the blue button top right").',
    chooseCompetitorIf:
      "You already pay for a Claude plan and would keep it anyway, you need an agent that can look at screenshots of canvas-heavy or chart-heavy interfaces, or your organisation requires that every AI vendor in the stack be first-party. First-party support and a single vendor relationship are real procurement advantages that no third-party extension can match.",
    faq: [
      {
        question: "Is Claude in Chrome free?",
        answer:
          "No. Per Anthropic's help center and claude.com/pricing (read December 2026), Claude in Chrome is included with paid Claude plans (Pro, Max, Ultra, Team and Enterprise) and is not available on the Free plan. If you do not want a Claude plan, Prophet runs Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5 in the Chrome side panel on pay-per-use credits: a one-time $0.07 on signup with no card, then $10 top-ups that never expire.",
      },
      {
        question:
          "Which of Claude in Chrome, HARPA and Prophet needs a subscription?",
        answer:
          "Claude in Chrome needs a paid Claude plan. Prophet needs none: you buy credits and pay for the tokens each Turn uses. HARPA's pricing page (read December 2026) says its Free plan works on your own ChatGPT, Claude or Gemini login, and its paid S1 plan adds the top models in HARPA's cloud. So HARPA's free route still depends on an AI account you already pay for or use, while Prophet bills the Claude usage itself.",
      },
      {
        question: "Is Prophet a replacement for Claude in Chrome?",
        answer:
          "For most structured web pages, yes, and without a subscription. Both can read the page, click, type and fill forms. Claude in Chrome can also take screenshots, which helps on canvas apps and charts that have no text structure; Prophet reads the accessibility tree only. Some users keep both: Claude in Chrome on a Claude plan they already have, Prophet where they want pay-per-use.",
      },
      {
        question: "Do I need a Claude Pro subscription to use Prophet?",
        answer:
          "No. Prophet talks to the Anthropic API through its own backend, so you do not need any claude.ai subscription. You get a one-time $0.07 in credits on signup without a card, enough to try Haiku 5.5, and Sonnet 5.5 and Opus 5.5 are pay-per-use from there with no subscription.",
      },
      {
        question: "Does Claude in Chrome work only with screenshots?",
        answer:
          "No. Per Anthropic's help center (November 2026), Claude in Chrome reads the text of the page and can click, type, navigate, fill forms and take screenshots. Prophet differs in that it never sends screenshots: it sends a text snapshot of the page's accessibility tree and targets elements by ID.",
      },
      {
        question: "Is Claude in Chrome the official Claude extension?",
        answer:
          "Yes. It is built and shipped by Anthropic, works on paid Claude plans (Pro, Max, Ultra, Team and Enterprise) and runs only in Google Chrome. Prophet is an independent open-source extension built on the public Anthropic API, which is why it can offer pay-per-use pricing with no subscription.",
      },
    ],
  },
  {
    slug: "prophet-vs-sider",
    competitor: "Sider",
    h1: "Sider Alternative: Prophet vs Sider Compared",
    title: "Sider Alternative: Prophet vs Sider (2026)",
    description:
      "A Sider alternative that runs Claude Haiku, Sonnet and Opus on pay-per-use credits: 1 credit is 1 cent and credits you buy never expire.",
    keyword: "sider alternative",
    lastModified: "2026-12-06",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree snapshots",
        competitor: "Page text extraction",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor: "Monthly subscription tiers",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor:
          "Free tier; paid prices not verified (sider.ai/pricing refused our request on December 6, 2026)",
      },
      {
        feature: "Acting on Pages",
        prophet: "19 tools (click, fill, navigate, tab management)",
        competitor:
          'Store listing title includes "Browser Agent" (Chrome Web Store, December 6, 2026)',
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor:
          "GPT-5, Claude, Gemini, DeepSeek, Grok (Chrome Web Store listing)",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent only to Anthropic's Claude; not stored in our database",
        competitor: "Page content sent to multiple third-party AI providers",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "19 browser tools that click, type, navigate and manage tabs, with Haiku, Sonnet and Opus on every plan including the free credits",
      "Pay per use: 1 credit is 1 cent, charged by the tokens each Turn uses, and credits you buy once never expire",
      "Open source codebase allows inspection of exactly what data is sent and where",
      "Accessibility tree approach provides deterministic element targeting for reliable automation",
    ],
    competitorAdvantages: [
      "Supports GPT, Gemini, Claude, DeepSeek and Grok in a single extension, giving users model flexibility",
      "Mature product with a large user base, polished UI, and features like AI reading lists and group chat with multiple models",
    ],
    verdict:
      'Sider and Prophet are both side panels, and as of December 2026 both describe themselves as agents: Sider\'s Chrome Web Store title reads "AI Sidebar with Chat & Browser Agent" (December 6, 2026). The real differences are models and money. Sider is a multi-model reading and writing companion: summarise, rewrite, translate, explain, and its group chat fires one prompt at several models and shows the answers side by side. Prophet is one model family in three tiers, Haiku, Sonnet and Opus, with 19 tools that click, type, navigate, scroll and manage tabs through the Chrome DevTools Protocol, billed per use instead of per month. If you want many models in one panel, Sider fits better. If you want Claude, and want to pay only for the Turns you actually run, Prophet is the alternative.',
    pricingReality: {
      heading: "A plan versus a credit balance",
      body: "Sider sells monthly plans with a free tier, and its higher-priced plans unlock more models and more usage. We tried to read the current prices on sider.ai/pricing on December 6, 2026 and the page refused the request, so this page quotes no Sider price: check it there before you compare. Prophet has no usage tiers in that sense. Every model is available on every plan, including the free credits, and the only limit is your credit balance, which the dashboard shows with daily usage per model. If you leave Sider because you could not tell what a plan would allow, the Prophet rules below are the whole system.",
    },
    howYouPay: {
      competitorPlans:
        "Sider: monthly plans with a free tier. Prices not verified: sider.ai/pricing refused our request on December 6, 2026, so check them there.",
    },
    switchingNotes:
      "Your Sider conversations and reading lists stay in your Sider account; Prophet cannot import them, so most people treat the switch as a clean start rather than a migration. Both extensions can be installed at the same time without conflict. The habit that takes longest to unlearn is Sider's selection-first workflow: you highlight text, then choose an action. Prophet is instruction-first: you describe the outcome and Claude decides which of the 19 tools to use. Users switching over typically spend their first week still highlighting things before realising they can just ask.",
    chooseCompetitorIf:
      "You want GPT, Claude and Gemini in one panel, you actively use group chat to compare model outputs, your work is mostly reading and writing, or you want a mature product with a large user base and years of polish. Sider is a better reading companion than Prophet and we would not pretend otherwise: Prophet has no equivalent of its context-adaptive reading tools or its AI reading list.",
    faq: [
      {
        question: "Is Prophet a good Sider alternative?",
        answer:
          "If you want Claude and pay-per-use billing, yes: Prophet runs Haiku, Sonnet and Opus with 19 browser tools, and you pay for the tokens each Turn uses instead of a monthly plan. If you want multi-model chat and reading tools, Sider remains the stronger product and Prophet is not a like-for-like replacement. Prophet is Claude-only by design.",
      },
      {
        question: "How does Prophet charge, compared with Sider?",
        answer:
          "Sider sells monthly plans; its current prices are on sider.ai/pricing, which refused our request on December 6, 2026, so we quote none here. Prophet charges by the tokens each Turn uses: 1 credit is 1 cent, and every Turn costs at least 1 credit. You can start with the free $0.07, buy $10 of credits once with no plan, or take Pro at $9.99 for $10 of credits a month. Plan credits do not roll over; credits you buy once never expire. All sales are final.",
      },
      {
        question: "Does Sider have a browser agent?",
        answer:
          'Its Chrome Web Store listing is titled "Sider: AI Sidebar with Chat & Browser Agent - ChatGPT, Claude, Gemini" (December 6, 2026). We have not run the two side by side, so this page compares models and billing rather than agent quality. Prophet\'s agent uses 19 tools through the Chrome DevTools Protocol and runs up to 20 Turns per task before it asks you to continue.',
      },
      {
        question: "Can I use both Sider and Prophet at the same time?",
        answer:
          "Yes. They are separate Chrome extensions with no conflict: Sider for multi-model reading and comparison, Prophet for Claude and pay-per-use tasks on the page. Prophet's free credits make trying both cost nothing extra.",
      },
      {
        question: "Which models does each support?",
        answer:
          "Sider covers GPT-5, Claude, Gemini, DeepSeek and Grok (its Chrome Web Store listing, November 2026), with model access tied to your subscription tier. Prophet is Claude-exclusive but offers all three current tiers, Haiku 5.5, Sonnet 5.5 and Opus 5.5, on every plan including the free one.",
      },
    ],
  },
  {
    slug: "prophet-vs-monica-ai",
    competitor: "Monica AI",
    h1: "Monica AI Alternative: Prophet vs Monica Compared",
    title: "Monica AI Alternative: Prophet vs Monica (2026)",
    description:
      "A Monica AI alternative with no daily quota: Claude Haiku, Sonnet and Opus on pay-per-use credits, and credits you buy never expire.",
    keyword: "monica ai alternative",
    lastModified: "2026-12-06",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree snapshots",
        competitor: "Page text extraction and summarization",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor: "Free tier + subscription plans",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor:
          "Free tier; paid prices not verified (monica.im/pricing showed no prices to our request on December 6, 2026)",
      },
      {
        feature: "Acting on Pages",
        prophet: "19 tools via Chrome DevTools Protocol",
        competitor:
          'Store listing title includes "Smartest AI Agent" (Chrome Web Store, December 6, 2026)',
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor: "GPT-4, Claude, Gemini, Llama, and more",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent only to Anthropic's Claude; not stored in our database",
        competitor: "Page content processed by multiple third-party providers",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "19 browser tools that click, type, fill forms, navigate and manage tabs, with every Claude model on every plan",
      "No daily reset: your credit balance is the only limit, and credits you buy once never expire",
      "Open source transparency lets you verify exactly what data is collected and transmitted",
      "Focused on Claude models with deep integration rather than spreading thin across many providers",
    ],
    competitorAdvantages: [
      "Broader AI model selection including GPT, Gemini, and open-source models in one interface",
      "Built-in writing, translation, and image generation tools that Prophet does not have",
    ],
    verdict:
      'Monica is a polished general-purpose AI sidebar that covers a lot of surface area: chat across several model providers, translation, rewriting, image generation, a prompt library and PDF handling. Its Chrome Web Store title, "Monica: All-In-One AI Assist & Smartest AI Agent" (December 6, 2026), now leads with agents too, so the choice is less about whether the sidebar can act and more about breadth, models and billing. Prophet does one thing: Claude Haiku, Sonnet and Opus in the side panel with 19 tools that click, type, navigate and manage tabs, billed per use. If your AI needs are varied, a translation here, a rewrite there, an image for a deck, Monica is the better purchase. If you want Claude and a bill that follows what you actually run, Prophet is the alternative.',
    pricingReality: {
      heading: "Plans versus a credit balance",
      body: "Monica has a free tier and paid subscription plans. We tried to read its current prices on monica.im/pricing on December 6, 2026 and the page showed none to our request, so this page quotes no Monica price: check it there before you compare. Prophet has no daily reset and no per-model gate: every model is available on every plan, including the free credits, and your balance is the only limit. The dashboard shows that balance with daily usage per model, so you can see what each model costs you before the month ends. Monica is the better deal if you use its image generation and translation heavily, because buying those separately would cost more.",
    },
    howYouPay: {
      competitorPlans:
        "Monica: a free tier and paid plans. Prices not verified: monica.im/pricing showed no prices to our request on December 6, 2026, so check them there.",
    },
    switchingNotes:
      "Your Monica conversations stay in your Monica account; Prophet cannot import them, so treat this as a fresh start. The bigger adjustment is conceptual rather than technical: Monica trains you to pick a tool first (Summarise, Translate, Rewrite) and then supply content. Prophet has no tool menu: you describe the outcome in a sentence and Claude selects from its 19 tools itself. Users moving from Monica often spend a few days looking for buttons that do not exist before the instruction-first model clicks. If you rely on Monica for image generation, note that Prophet has no equivalent at all and you will want to keep Monica installed for that alone.",
    chooseCompetitorIf:
      "You want one extension covering many small jobs, you use image generation or translation regularly, you prefer GPT or Gemini over Claude for your work, or you value a large user base and a long track record. Monica is a better generalist than Prophet by a clear margin, and Prophet has no answer to its image generation or its prompt library.",
    faq: [
      {
        question: "Is Prophet a good Monica AI alternative?",
        answer:
          "If you want Claude and pay-per-use billing, yes: Prophet runs Haiku, Sonnet and Opus with 19 browser tools, with no daily quota and no monthly plan required. If you want many models, image generation, translation and a prompt library, Monica is broader. Monica is a generalist assistant; Prophet is a Claude agent for the page you are on.",
      },
      {
        question: "How does Prophet charge, compared with Monica?",
        answer:
          "Monica has a free tier and paid plans; its current prices are on monica.im/pricing, which showed none to our request on December 6, 2026, so we quote none here. Prophet has no daily reset: it charges by the tokens each Turn uses, 1 credit is 1 cent, and every Turn costs at least 1 credit. Start with the free $0.07, buy $10 of credits once with no plan, or take Pro at $9.99 for $10 of credits a month. Plan credits do not roll over; credits you buy once never expire. All sales are final.",
      },
      {
        question: "Can Prophet fill out forms for me?",
        answer:
          "Yes. Prophet fills form fields directly through the Chrome DevTools Protocol, targeting inputs via the accessibility tree, and it clicks, navigates and switches tabs the same way. It stops after 20 Turns per task and asks you to continue, and the stop button cancels a task at any point.",
      },
      {
        question: "Which has better privacy?",
        answer:
          "Prophet sends data to one destination, the Anthropic API, through its own proxy, and the entire codebase is public on GitHub so the data path is independently verifiable. Monica routes through multiple third-party model providers and is closed source, so you are relying on the privacy policy rather than being able to check.",
      },
    ],
  },
  {
    slug: "prophet-vs-maxai",
    competitor: "MaxAI",
    h1: "MaxAI Alternative: Prophet vs MaxAI Compared",
    title: "MaxAI Alternative: Prophet vs MaxAI (2026)",
    description:
      "A MaxAI alternative with no monthly plan required: Claude Haiku, Sonnet and Opus on pay-per-use credits. MaxAI's prices as of December 2026.",
    keyword: "maxai alternative",
    lastModified: "2026-12-06",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree (semantic element data)",
        competitor: "Page text extraction with context menu",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor: "Free tier + subscription plans that count AI responses",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor:
          "Free; Pro $20/month (monthly only); Elite $19/month billed yearly (maxai.me/pricing, December 6, 2026)",
      },
      {
        feature: "Acting on Pages",
        prophet: "19 tools (click, fill, navigate, scroll, tab management)",
        competitor:
          "Context-menu actions on selected text: summarize, explain, translate",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor: "GPT, Claude, Gemini, Llama",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent only to Anthropic's Claude; not stored in our database",
        competitor: "Selected text sent to third-party model providers",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "19 browser tools that fill forms, click buttons, navigate pages and manage tabs, on every plan",
      "Pay per use with no plan required: a $10 credit purchase never expires",
      "Open source and auditable - you can verify what data leaves your browser",
      "Accessibility tree approach enables reliable, repeatable automation workflows",
    ],
    competitorAdvantages: [
      "Supports multiple AI providers (GPT, Gemini, Llama) in addition to Claude, offering model variety",
      "Quick context-menu integration for instant text actions without opening a side panel",
    ],
    verdict:
      'MaxAI made a deliberate interaction-design choice that is genuinely smart: no panel, no chat window, no context switch. You highlight text, a small menu appears, you pick Summarise or Explain or Rewrite, and you are done in seconds. For the job of "I am reading something and want help with this paragraph", MaxAI has the lowest friction in this category, and Prophet is slower for that task because opening a side panel and typing an instruction takes more steps than highlighting and clicking. Prophet works on the page rather than the selection, holds multi-turn context, and chains actions across steps with its 19 tools. The billing differs too: MaxAI sells plans that count AI responses, Prophet charges per use with no plan required. Neither replaces the other cleanly: MaxAI is a reading accelerator, Prophet is an execution tool.',
    pricingReality: {
      heading: "Response allowances versus a credit balance",
      body: 'MaxAI\'s pricing page (maxai.me/pricing, December 6, 2026) lists Free at $0, Pro at $20/month as a monthly plan only, and Elite at $19/month billed yearly, with allowances for "fast" and "smart" AI responses that differ by plan. That suits someone who uses the highlight menu many times a day, every day. It suits someone who uses it twice a week much less, because the fee is the same either way. Prophet has no allowance to track: every Turn is charged by the tokens it uses, 1 credit is 1 cent, every model is available on every plan, and a $10 credit purchase with no plan never expires. For pure highlight-and-summarise volume, a flat MaxAI plan can come out cheaper than paying per use.',
    },
    howYouPay: {
      competitorPlans:
        'MaxAI (maxai.me/pricing, December 6, 2026): Free $0; Pro $20/month, monthly plan only; Elite $19/month billed yearly. Its plans count "fast" and "smart" AI responses, with allowances that differ by plan.',
    },
    switchingNotes:
      "There is little to migrate: MaxAI keeps little persistent state beyond settings and any saved prompts. The honest recommendation is that this is not a switch most people should make as a replacement. MaxAI and Prophet occupy different moments: MaxAI while reading, Prophet while working. Running both costs nothing extra given Prophet's free credits, and the two do not conflict since MaxAI is a context menu and Prophet is a side panel. If you do move entirely, expect the first week to feel slower, because instruction-first prompting takes longer than a two-click menu for trivial tasks.",
    chooseCompetitorIf:
      'Your dominant use is reading, articles, papers, documentation, and you want the fastest path from "I do not understand this paragraph" to an explanation. MaxAI is better at that than Prophet. Also choose MaxAI if you want GPT, Gemini or Llama rather than Claude, or if you dislike side panels taking up screen width.',
    faq: [
      {
        question: "Is Prophet a good MaxAI alternative?",
        answer:
          "If you want Claude to act on the page and you would rather pay per use than per month, yes. Prophet runs Haiku, Sonnet and Opus with 19 browser tools, and a $10 credit purchase with no plan never expires. If your main use is quick actions on highlighted text, MaxAI is faster for that and Prophet is not a like-for-like replacement.",
      },
      {
        question: "How much does MaxAI cost compared with Prophet?",
        answer:
          "On December 6, 2026, maxai.me/pricing listed Free at $0, Pro at $20/month (monthly plan only) and Elite at $19/month billed yearly, with allowances of fast and smart AI responses that differ by plan. Prophet charges by the tokens each Turn uses: 1 credit is 1 cent and every Turn costs at least 1 credit. Start with the free $0.07, buy $10 of credits once with no plan, or take Pro at $9.99 for $10 of credits a month. Plan credits do not roll over; credits you buy once never expire. All sales are final.",
      },
      {
        question: "Is MaxAI or Prophet better for summarising articles?",
        answer:
          "MaxAI, for speed. Highlight and click beats opening a panel and typing an instruction when the task is that small. Prophet is better when you want to summarise the whole page, ask follow-up questions with context retained, or do something with the summary afterwards.",
      },
      {
        question: "Do MaxAI and Prophet conflict if both are installed?",
        answer:
          "No. MaxAI is a context menu triggered by text selection; Prophet is a Chrome side panel. They use different surfaces and running both is a common setup: MaxAI for reading, Prophet for acting.",
      },
    ],
  },
  {
    slug: "prophet-vs-chatgpt-sidebar",
    competitor: "ChatGPT Extension",
    h1: "Prophet vs ChatGPT in Chrome: the Official Extension and Sidebars",
    title: "Prophet vs ChatGPT Sidebar and Chrome Extension",
    description:
      "OpenAI's ChatGPT extension now reads and acts in your tabs. How it compares with Prophet on plans, models, browsers and pay-per-use pricing.",
    keyword: "prophet vs chatgpt sidebar",
    featureMatrix: [
      {
        feature: "Reads the page",
        prophet: "Yes - accessibility tree snapshots (text, no screenshots)",
        competitor: "Yes - summarizes and answers questions about any tab",
      },
      {
        feature: "Acts on the page",
        prophet: "Yes - 19 tools via Chrome DevTools Protocol",
        competitor: "Yes - takes action in your tabs, including data entry",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits (no subscription required)",
        competitor: "Part of ChatGPT, whose plans are Free, Go, Plus and Pro",
      },
      {
        feature: "Plan needed",
        prophet:
          "None to try ($0.07 credits included); plans from $9.99/month for $10 in credits",
        competitor: "Not stated on the extension listing",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5 (you pick)",
        competitor:
          "OpenAI GPT models; which ones depends on your ChatGPT plan",
      },
      {
        feature: "Browsers",
        prophet: "Chrome",
        competitor: "Chrome, plus Edge, Brave and Opera per the listing",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent only to Anthropic's Claude; not stored in our database",
        competitor:
          "Page content sent to OpenAI; asks permission before using browser history or moving files",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "Not stated on the listing",
      },
    ],
    prophetAdvantages: [
      "No ChatGPT or Claude subscription needed: pay-per-use credits, starting with $0.07 free and $10 top-ups that never expire",
      "You pick the Claude model for each task: Haiku 5.5 for quick jobs, Sonnet 5.5 or Opus 5.5 for harder ones",
      "Open source: the 19 browser tools and how page content is handled can be read in the public code",
    ],
    competitorAdvantages: [
      "Brings your full ChatGPT conversation history and installed plugins into the browser, per OpenAI's listing",
      "Runs in Edge, Brave and Opera as well as Chrome",
      "Works in the background without taking over your active browsing session, and lets ChatGPT desktop and web use your browser",
    ],
    verdict:
      'Until recently, "ChatGPT sidebar" meant third-party wrappers such as Sider or Monica, which read the page and chat about it. That changed: OpenAI\'s own ChatGPT extension in the Chrome Web Store (updated November 17, 2026, read November 18, 2026) can "pull in context and take action in your tabs", research across signed-in websites and do data entry. So both Prophet and ChatGPT now read pages and act on them, and the choice comes down to three things. The model: ChatGPT runs OpenAI\'s GPT models, Prophet runs Claude Haiku, Sonnet and Opus 5.5. The bill: the ChatGPT extension comes with ChatGPT, whose plans are Free, Go, Plus and Pro, while Prophet bills pay-per-use credits and needs no subscription. The browser: OpenAI\'s listing names Edge, Brave and Opera as well as Chrome. If you already pay for ChatGPT and like its answers, its extension is the natural pick. If you prefer Claude, or do not want another subscription, Prophet is.',
    pricingReality: {
      heading: "A ChatGPT plan, or pay per use",
      body: "OpenAI's extension listing does not name a price or a plan. ChatGPT's plans are Free, Go, Plus and Pro, each with different models and limits (chatgpt.com/pricing, read November 18, 2026). Third-party ChatGPT sidebars usually add a subscription of their own on top. Prophet requires no OpenAI or Anthropic subscription at all: it charges credits for the tokens you actually use, one credit per cent, starting with $0.07 free. Plans start at $9.99/month for $10 in credits, and a $10 top-up can be bought at any time and never expires. If you already pay for ChatGPT for other reasons, its extension adds no cost; if you would only pay for ChatGPT to get browser help, compare that plan with what you would actually spend in Prophet credits.",
    },
    switchingNotes:
      'Nothing transfers: the ChatGPT extension keeps your conversations in your ChatGPT history, and third-party sidebars keep them in their own accounts; neither exports into Prophet. The adjustment is in how you ask. Prophet works best when you name the target element or the end state you want ("open the second result and copy its price into the form"), because that tells Claude which of its browser tools to use. Short, vague instructions give it less to work with.',
    chooseCompetitorIf:
      "You already pay for ChatGPT and want its history, plugins and models in your browser, you prefer GPT's answers to Claude's, or you browse in Edge, Brave or Opera. OpenAI's extension also works in the background without taking over your active tab, which suits long tasks you want to leave running.",
    faq: [
      {
        question:
          "Does ChatGPT have an official Chrome extension that can act on pages?",
        answer:
          'Yes. OpenAI\'s "ChatGPT" extension in the Chrome Web Store (updated November 17, 2026) can pull in context and take action in your tabs, summarize and answer questions about any tab, and do data entry. It asks permission before using your browser history or uploading and downloading files. Older third-party ChatGPT sidebars mostly read the page and chat about it.',
      },
      {
        question: "Do I need ChatGPT Plus to use the ChatGPT extension?",
        answer:
          "OpenAI's listing does not say which plan you need, so check your plan in ChatGPT. Prophet needs no ChatGPT or Claude subscription: it starts with $0.07 in free credits and bills pay-per-use credits after that.",
      },
      {
        question: "Can the ChatGPT extension fill forms?",
        answer:
          'OpenAI lists "data entry into any record system (e.g., timesheets, inventory, CMS)" among the things it can do. Prophet fills forms with its click, fill and hover tools, which target page elements by their place in the accessibility tree, using Claude instead of GPT.',
      },
    ],
  },
  {
    slug: "prophet-vs-merlin",
    competitor: "Merlin",
    h1: "Prophet vs Merlin: AI Chrome Extensions for Productivity",
    title: "Prophet vs Merlin: AI Chrome Extensions Compared",
    description:
      "Merlin adds AI to search results and YouTube. Prophet automates the page you are on with Claude. Features, pricing and limits compared.",
    keyword: "prophet vs merlin",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree (semantic elements)",
        competitor: "Page text extraction and summarization",
      },
      {
        feature: "Speed",
        prophet: "Fast - direct DOM interaction via UIDs",
        competitor: "Fast for chat and summaries",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor: "Daily free queries + subscription plans",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor: "Free with daily query limits, Pro from $14.25/month",
      },
      {
        feature: "Browser Automation",
        prophet: "19 tools (click, type, navigate, scroll, tab management)",
        competitor:
          "Text actions (summarize, reply, rewrite); no form/button automation",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor: "GPT-4, Claude, Gemini, Llama, Mistral",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent only to Anthropic's Claude; not stored in our database",
        competitor:
          "Page content processed by multiple third-party AI services",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "Deep browser automation with 19 tools versus Merlin's text-focused summarize/reply actions",
      "Pay only for what you use instead of a fixed monthly fee with daily query limits",
      "Fully open source - audit exactly how your data is processed and what is transmitted",
      "Deterministic element targeting through the accessibility tree for reliable automation",
    ],
    competitorAdvantages: [
      "Supports five or more AI model providers in a single interface for maximum flexibility",
      "Pre-built integrations for Gmail, LinkedIn, Twitter, and YouTube with context-aware templates",
    ],
    verdict:
      "Merlin's differentiator is that it searches. Most sidebars are limited to whatever is on the page in front of you plus the model's training data; Merlin queries the live web and grounds its answer in what it finds, with citations. For questions where the answer changed recently — pricing, releases, news, current documentation — that is a meaningful capability, and Prophet does not have a direct equivalent. Where Merlin runs into its ceiling is that search plus summarise is still fundamentally a read operation. It will find you the right form and tell you what to put in it; Prophet will find the form and fill it in. The other structural difference is quota philosophy. Merlin meters everything by query count across five-plus model providers, so heavy days hit walls. Prophet meters by actual token cost, so a day of short questions is genuinely cheap and a day of long documents is genuinely expensive, which maps more honestly onto what you consumed.",
    pricingReality: {
      heading: "Query counting versus token counting",
      body: "Merlin is the most expensive entry-level subscription in this comparison set at $14.25/month for Pro, with $12/user/month team plans, and a free tier of roughly 50 queries a day. The query-based model has a specific distortion: a one-line question and a 40-page document analysis both consume one query, so light-text users subsidise heavy-document users. If you mostly ask short questions, you are systematically overpaying. Prophet bills tokens in proportion to Anthropic's API cost, which means short questions cost fractions of a cent and long documents cost what they actually cost. At 20-30 messages a day on Sonnet, Prophet runs roughly $12-18/month against Merlin's $171/year, and a couple of dollars at light use. Merlin earns its price back only if you genuinely use the web search grounding daily.",
    },
    switchingNotes:
      "Merlin's saved chats and prompt templates do not export. The real loss when switching is the pre-built Gmail, LinkedIn, Twitter and YouTube templates, which are genuinely convenient — Prophet has no template library and expects you to describe what you want each time. The compensation is that Prophet's browser tools can operate on those same sites rather than just drafting text for them, so a LinkedIn workflow that Merlin would draft, Prophet can draft and enter. Users who relied heavily on Merlin's web search should be aware that Prophet has no search grounding; for questions requiring current information, keep a search tool in the stack.",
    chooseCompetitorIf:
      "You need live web search with citations built into your sidebar, you rely on the pre-built Gmail and LinkedIn templates, you want five-plus model providers in one interface, or you need team plans with shared billing. Merlin's search grounding is a real capability Prophet does not have, and for research-heavy work that alone can justify the higher price.",
    faq: [
      {
        question: "Does Prophet have web search like Merlin?",
        answer:
          "No. Prophet works with the page you are on and the pages it navigates to using its browser tools, rather than querying a search index and summarising results. For questions that need current information from across the web, Merlin's search grounding is the better fit.",
      },
      {
        question: "Is Merlin worth $14.25 a month?",
        answer:
          "If you use the web search grounding daily and rely on the Gmail and LinkedIn templates, yes. If you mostly ask short questions, the query-based pricing works against you — every question costs one query regardless of size, so light users pay the same as heavy ones. Prophet's token-based billing is fairer for that pattern.",
      },
      {
        question: "What are Merlin's daily query limits?",
        answer:
          "The free tier allows roughly 50 queries per day, and paid tiers raise but do not remove the cap. Prophet has no daily limit at all — the credit balance is the only constraint, and it is consumed by actual token usage rather than query count.",
      },
    ],
  },
  {
    slug: "prophet-vs-harpa-ai",
    competitor: "HARPA AI",
    h1: "HARPA AI Alternative: Prophet vs HARPA Compared",
    title: "HARPA AI Alternative: Prophet vs HARPA (2026)",
    description:
      "HARPA runs on your own AI login or its cloud credits. Prophet runs Claude on pay-per-use credits with no login to bring. Plans as of December 2026.",
    keyword: "harpa ai alternative",
    lastModified: "2026-12-06",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree snapshots",
        competitor: "Page text extraction + CSS selectors",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor:
          "Free on your own AI login; paid plans with cloud credits; a lifetime plan",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor:
          "Free on your ChatGPT, Claude or Gemini login; S1 EUR 12.50/month billed yearly (harpa.ai/pricing, December 6, 2026, prices shown in EUR)",
      },
      {
        feature: "Acting on Pages",
        prophet: "19 AI-driven tools via Chrome DevTools Protocol",
        competitor: "Commands, automations, page monitoring",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor:
          "Your ChatGPT, Claude or Gemini login, HARPA's cloud models, or your own API keys",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content sent through our API to Claude; not stored in our database",
        competitor:
          "Own-login and own-key chats go between you and that provider",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "AI-driven automation where Claude reasons about what to do, versus building commands and automations step by step",
      "One account and one credit balance for Haiku, Sonnet and Opus: no Claude subscription to log in with and no API key to manage",
      "Accessibility tree approach is more resilient to page layout changes than CSS selectors",
      "Open source project you can fork, modify, and self-host",
    ],
    competitorAdvantages: [
      "A free plan that runs on the ChatGPT, Claude or Gemini login you already have, plus your own API keys if you prefer",
      "Built-in page monitoring and change detection features for tracking competitor prices, stock alerts, and content updates",
    ],
    verdict:
      'HARPA is the closest competitor to Prophet in this set: its Chrome Web Store title reads "HARPA AI: Web Automation with ChatGPT, Claude, Gemini, Grok" (December 6, 2026). The difference is in who does the thinking and who pays the model. HARPA is command-first: you define the steps, often anchored to CSS selectors, and the automation replays them; its free plan runs on the AI login you already have. Prophet is agent-first: you describe the outcome, and Claude decides which of its 19 tools to invoke and in what order, re-reading the accessibility tree between steps, billed per use from one credit balance. Each approach has a failure mode the other does not. A selector-bound step breaks when a site ships a redesign and its selectors stop matching. Prophet costs tokens on every run and is non-deterministic, so the same instruction can take a slightly different path twice. Recurring identical tasks on stable sites favour HARPA; varied or one-off tasks, and sites that change often, favour Prophet. HARPA\'s page monitoring and change detection have no Prophet equivalent at all.',
    pricingReality: {
      heading: "Your own AI login versus one credit balance",
      body: "HARPA's pricing page (harpa.ai/pricing, December 6, 2026, prices shown in EUR) lists Free on your own ChatGPT, Claude or Gemini login, S1 at EUR 12.50 a month billed yearly (EUR 150 a year), Teams from EUR 12.50 per seat a month, and X at EUR 200 once for life. Chats on your own login or your own API keys never use HARPA credits; its credits pay only for HARPA's cloud models, counted in page-aware requests of about 33,000 tokens, and its top-ups never expire. If you already pay for ChatGPT, Claude or Gemini, that free plan is hard to beat. Prophet is for the other case: you do not want a Claude subscription at all. You pay for the tokens each Turn uses from one balance, with Haiku, Sonnet and Opus on every plan, and the $10 credits you buy once never expire either.",
    },
    howYouPay: {
      competitorPlans:
        "HARPA AI (harpa.ai/pricing, December 6, 2026, prices shown in EUR): Free on your own ChatGPT, Claude or Gemini login; S1 EUR 12.50/month billed yearly (EUR 150 a year); Teams from EUR 12.50 per seat a month; X EUR 200 once. Chats on your own login or API keys use no HARPA credits; cloud credits are counted in page-aware requests of about 33,000 tokens; top-ups never expire.",
    },
    switchingNotes:
      "HARPA macros do not translate — there is nothing to import them into, because Prophet has no macro concept. The upside is that most macros become a single sentence: a twelve-step HARPA workflow for extracting a table and pasting it into a form is usually one Prophet instruction. The genuine losses are HARPA's scheduled monitoring and change detection, which Prophet does not replicate; if you use HARPA to watch prices or track page changes on a schedule, keep it installed for that. Users switching should also expect to give up determinism: a HARPA macro does exactly the same thing every run, whereas Prophet reasons afresh each time, which is more adaptable and less predictable.",
    chooseCompetitorIf:
      "You already pay for ChatGPT, Claude or Gemini and want a browser agent on that login, you need scheduled page monitoring or change detection, your automations are identical repeating tasks on stable sites, or you want a one-time lifetime plan. HARPA is the better tool for monitoring and for repeatable command-based workflows, and Prophet has no answer to its scheduling.",
    faq: [
      {
        question: "Is Prophet a good HARPA AI alternative?",
        answer:
          "If you do not have, or do not want, a ChatGPT, Claude or Gemini subscription to run HARPA on, yes: Prophet runs Haiku, Sonnet and Opus from one pay-per-use credit balance, and Claude decides the steps instead of you building them. If you already pay for one of those models, or you need scheduled monitoring, HARPA fits better.",
      },
      {
        question: "Is HARPA AI cheaper than Prophet?",
        answer:
          "If you already pay for ChatGPT, Claude or Gemini, often yes: HARPA's free plan runs on that login, and chats there use no HARPA credits (harpa.ai/pricing, December 6, 2026). Its paid S1 plan was EUR 12.50 a month billed yearly that day. Prophet needs no other subscription: it charges by the tokens each Turn uses, 1 credit is 1 cent, every Turn costs at least 1 credit, and a $10 credit purchase with no plan never expires. Plan credits do not roll over. All sales are final.",
      },
      {
        question:
          "What is the difference between HARPA macros and Prophet automation?",
        answer:
          "HARPA macros are steps you define in advance, usually bound to CSS selectors, replayed identically each run. Prophet is agent-driven: you describe the outcome and Claude selects tools dynamically, re-reading the accessibility tree between steps. Macros are cheaper and deterministic but break on site redesigns; agents adapt but cost tokens per run.",
      },
      {
        question: "Does Prophet do page monitoring like HARPA?",
        answer:
          "No. Prophet has no scheduling or change-detection capability — it acts when you ask it to, in the tab you are in. If price tracking or content-change alerts are core to your workflow, HARPA is the right tool and the two can be installed alongside each other.",
      },
      {
        question: "Which is more resilient when a website changes its layout?",
        answer:
          "Prophet. Accessibility-tree targeting keys off semantic roles and labels rather than CSS class names, so a visual redesign that preserves the page's meaning usually leaves Prophet working. HARPA macros bound to CSS selectors typically break and need rebuilding.",
      },
    ],
  },
  {
    slug: "prophet-vs-copilot",
    competitor: "Microsoft Copilot",
    h1: "Prophet vs Microsoft Copilot: Browser AI Assistants Compared",
    title: "Prophet vs Microsoft Copilot in the Browser",
    description:
      "Copilot is tied to Microsoft 365 and Edge. Prophet runs in Chrome on any site with three Claude models. Reach, price and automation compared.",
    keyword: "prophet vs microsoft copilot",
    featureMatrix: [
      {
        feature: "Page Understanding",
        prophet: "Accessibility tree (structured element data)",
        competitor: "Page text extraction and Bing search integration",
      },
      {
        feature: "Speed",
        prophet: "Fast - direct element targeting",
        competitor:
          "Moderate - cloud processing through Microsoft infrastructure",
      },
      {
        feature: "Pricing Model",
        prophet: "Pay-per-use credits",
        competitor: "Free tier + Copilot Pro subscription",
      },
      {
        feature: "Starting Price",
        prophet: "Free ($0.07 credits included)",
        competitor: "Free with limits, Pro $20/month",
      },
      {
        feature: "Browser Automation",
        prophet: "19 tools (click, fill, navigate, scroll, tab management)",
        competitor: "No direct browser automation; text-based assistance only",
      },
      {
        feature: "Models Available",
        prophet: "Claude Haiku 5.5, Sonnet 5.5, Opus 5.5",
        competitor: "GPT-4, GPT-4o (Microsoft-hosted)",
      },
      {
        feature: "Data Privacy",
        prophet:
          "Page content not stored in our database; open source for full transparency",
        competitor: "Data processed through Microsoft cloud services",
      },
      {
        feature: "Open Source",
        prophet: "Yes - full source on GitHub",
        competitor: "No - closed source",
      },
    ],
    prophetAdvantages: [
      "True browser automation with 19 tools - Copilot is a chat assistant with no ability to interact with page elements",
      "Pay-per-use pricing avoids the $20/month Copilot Pro cost for users who need occasional AI help",
      "Powered by Claude which consistently outperforms GPT-4 on reasoning benchmarks and instruction following",
      "Open source and independent - no vendor lock-in to the Microsoft ecosystem",
    ],
    competitorAdvantages: [
      "Deep integration with Microsoft 365 (Word, Excel, Outlook, Teams) for enterprise productivity workflows",
      "Built-in Bing search with real-time web access for up-to-date answers and citations",
    ],
    verdict:
      'Copilot is not really competing for the same job, and pretending otherwise would misrepresent both products. Microsoft built Copilot to sit inside Microsoft 365 — it is at its best when the context is a Word document, an Excel sheet, an Outlook thread or a Teams channel, and its browser presence is essentially a satellite of that. If your working day happens inside Microsoft applications, Copilot has access to organisational context that no browser extension can reach, and that is a decisive advantage. Prophet has no view into your documents or your email; it sees the tab you are on. What it does with that tab, though, is categorically different: Copilot in the browser is a chat assistant that can discuss a page, while Prophet can operate one. For the specific job of "make the browser do something", Copilot is not an option, and for the job of "help me with this spreadsheet", Prophet is not an option. Most people evaluating both are actually asking which of two different problems they have.',
    pricingReality: {
      heading: "Seat licensing versus per-message credits",
      body: "Copilot has a usable free tier for consumer chat, with Copilot Pro at $20/month for individuals, and the Microsoft 365 Copilot licence for organisations priced per seat on top of an existing 365 subscription. That enterprise seat cost is the number that matters in most real evaluations, and it is only justifiable if the Microsoft 365 integration is being used — paying it for browser chat alone would be poor value. Prophet is $0 to start with a one-time $0.07 of credits and no card, then pay-per-use credits, typically $12-18/month at 20-30 Sonnet messages a day and a couple of dollars at light use. The two are not substitutes at the billing level either: Copilot is usually a line item someone else approves, while Prophet is a self-serve purchase. If your organisation already pays for Microsoft 365 Copilot, the marginal cost of using it in the browser is zero, and that is hard to argue against for chat.",
    },
    switchingNotes:
      "This is rarely a switch and usually an addition. Nothing migrates between the two, and there is no reason to remove Copilot if your organisation provides it — Prophet installs alongside it without conflict, and the two address different halves of a workday. The realistic pattern for people who adopt both is Copilot for anything touching Office documents and organisational data, Prophet for anything that requires acting on a web page: filling internal tools, extracting data from dashboards, driving admin interfaces that have no API. Users should be aware that Prophet's DevTools permissions may require IT approval in managed Chrome environments, which is a genuine friction Copilot does not have inside a Microsoft shop.",
    chooseCompetitorIf:
      "Your work lives in Microsoft 365, you need AI with access to organisational context across Word, Excel, Outlook and Teams, you require enterprise compliance and admin controls, or your organisation already licenses Copilot. Enterprise governance, SSO and admin tooling are areas where Prophet has no offering at all, and for regulated environments that is disqualifying regardless of feature comparison.",
    faq: [
      {
        question: "Can Microsoft Copilot automate browser tasks?",
        answer:
          "Copilot's browser features are built into Microsoft Edge and change often, so check Microsoft's own Edge pages for what it can do on a page today. Prophet runs in Chrome and clicks elements, fills form fields, navigates and manages tabs through 19 Chrome DevTools Protocol tools.",
      },
      {
        question: "Should I use Prophet instead of Copilot?",
        answer:
          "Instead of, rarely; alongside, often. Copilot is stronger for anything involving Microsoft 365 documents and organisational data. Prophet brings Claude Haiku, Sonnet and Opus to Chrome with 19 tools that act on the page, billed per use. If your organisation already provides Copilot, trying Prophet's free credits alongside it costs nothing.",
      },
      {
        question: "Does Prophet work in enterprise environments?",
        answer:
          "It works technically, but Prophet does not currently offer SSO, SOC 2 attestation, team admin controls or centralised billing, and its browser automation requires DevTools permissions that managed Chrome policies may block. Organisations with formal procurement and compliance requirements should expect Copilot to clear those bars and Prophet not to.",
      },
    ],
  },
];

export const alternatives: AlternativeEntry[] = [
  {
    slug: "sider-alternative",
    competitor: "Sider",
    h1: "Looking for a Sider Alternative? Try Prophet",
    title: "Sider Alternative: Prophet Compared (2026)",
    description:
      "Want Claude without a monthly plan? Prophet gives all three Claude models plus 19 browser tools on pay-per-use credits.",
    painPoints: [
      "Sider's subscription costs add up quickly even during months when you barely use AI assistance",
      "Model access and usage are tied to a subscription tier, so trying a better model means changing plans",
      "Closed-source extension means you cannot verify what browsing data is collected or shared with third parties",
    ],
    solutions: [
      "Prophet's pay-per-use model charges only for the tokens you actually consume, so quiet months cost near zero",
      "Prophet includes 19 browser automation tools that click, type, scroll, navigate, and manage tabs via Chrome DevTools Protocol",
      "Prophet is fully open source on GitHub - audit the code yourself to verify exactly what data leaves your browser",
    ],
  },
  {
    slug: "monica-ai-alternative",
    competitor: "Monica AI",
    h1: "Looking for a Monica AI Alternative? Try Prophet",
    title: "Monica AI Alternative: Prophet Compared (2026)",
    description:
      "Want Monica without the flat subscription? Prophet bills pay-per-use credits and adds real browser automation. Compared here.",
    painPoints: [
      "Monica's daily query limits on the free tier force you into a subscription before you can properly evaluate the tool",
      "Model access and usage are tied to a subscription plan, so the bill does not follow what you actually use",
      "Data passes through multiple third-party AI providers with limited visibility into how it is processed",
    ],
    solutions: [
      "Prophet gives you $0.07 in free credits with no daily limits - use them whenever you want",
      "Prophet's 19 automation tools let the AI click buttons, fill forms, navigate pages, and manage tabs on your behalf",
      "Prophet is open source and routes data only through your chosen Claude model via Anthropic's API - nothing hidden",
    ],
  },
  {
    slug: "claude-in-chrome-alternative",
    competitor: "Claude in Chrome",
    h1: "Looking for a Claude in Chrome Alternative? Try Prophet",
    title: "Claude in Chrome Alternative: No $20/mo Plan Needed",
    description:
      "Anthropic's extension needs a $20/mo Claude Pro plan. Prophet runs the same models from $0 with 19 browser tools. Full comparison.",
    painPoints: [
      "Claude in Chrome requires a $20+/month Claude Pro subscription just to use browser automation features",
      "Claude in Chrome runs only in Google Chrome, not in other Chromium browsers or on mobile",
      "Claude in Chrome is not available on the free Claude plan, so trying it means starting a paid plan",
    ],
    solutions: [
      "Prophet starts free with $0.07 in credits and uses pay-per-use pricing - no subscription commitment needed",
      "Prophet is a Chrome side panel extension with 19 browser tools that click, fill forms, navigate, scroll and manage tabs",
      "Prophet runs Claude Haiku 5.5, Sonnet 5.5 and Opus 5.5 without any Claude plan, so you can try it before paying anything",
    ],
  },
  {
    slug: "maxai-alternative",
    competitor: "MaxAI",
    h1: "Looking for a MaxAI Alternative? Try Prophet",
    title: "MaxAI Alternative: Prophet Compared (2026)",
    description:
      "MaxAI stops at one-click prompts. Prophet runs multi-step tasks with Claude and charges only for the tokens you use. Side by side.",
    painPoints: [
      "MaxAI is built around context-menu text actions like summarize and explain on the text you select",
      "Subscription pricing means paying a flat monthly fee even when your usage is minimal",
      "Closed-source with limited transparency about how selected text and page content are processed by various AI providers",
    ],
    solutions: [
      "Prophet automates entire workflows: fill forms, click buttons, navigate between pages, and manage tabs with 19 built-in tools",
      "Pay-per-use credits mean you spend nothing during weeks you do not use AI, and scale up naturally when you need more",
      "Prophet is open source on GitHub - inspect the code, contribute features, or self-host for complete control",
    ],
  },
  {
    slug: "merlin-alternative",
    competitor: "Merlin",
    h1: "Looking for a Merlin Alternative? Try Prophet",
    title: "Merlin Alternative: Prophet Compared (2026)",
    description:
      "Merlin's free tier runs out fast. Prophet gives you Haiku, Sonnet and Opus on pay-per-use credits, plus browser automation. Compared.",
    painPoints: [
      "Merlin's daily query limits on the free tier and per-query caps on paid plans restrict heavy usage days",
      "Merlin is built around chat, web search and reply drafting rather than acting on the page for you",
      "Data flows through five or more third-party AI providers making it difficult to track what is shared where",
    ],
    solutions: [
      "Prophet has no daily query limits - your credit balance is the only constraint and it rolls based on actual usage",
      "Prophet's 19 automation tools go beyond text: click elements, fill inputs, scroll pages, and manage browser tabs via CDP",
      "Prophet sends data only to Anthropic's API and is open source, so you can verify every data path in the codebase",
    ],
  },
  {
    slug: "harpa-ai-alternative",
    competitor: "HARPA AI",
    h1: "Looking for a HARPA AI Alternative? Try Prophet",
    title: "HARPA AI Alternative: Prophet Compared (2026)",
    description:
      "HARPA runs on your own AI login or its cloud credits. Prophet works out of the box with all three Claude models and $0.07 free credits.",
    painPoints: [
      "HARPA's macro-based automation requires manual setup of each workflow step, which is time-consuming for new tasks",
      "The free plan runs on your own ChatGPT, Claude or Gemini login, so you need one of those accounts first",
      "CSS-selector-based automation breaks when websites update their layouts or class names",
    ],
    solutions: [
      "Prophet uses AI-driven automation where you describe what you want in natural language and Claude figures out the steps",
      "Prophet handles model access and billing through a single account - no other AI subscription or API key needed",
      "Prophet targets elements via the accessibility tree and UIDs which are resilient to CSS and layout changes",
    ],
  },
];

export function getComparisonBySlug(slug: string): ComparisonEntry | undefined {
  return comparisons.find((c) => c.slug === slug);
}

export function getAlternativeBySlug(
  slug: string,
): AlternativeEntry | undefined {
  return alternatives.find((a) => a.slug === slug);
}
