import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.service.upsert({
    where: { slug: "local-seo-aeo-geo" },
    update: {},
    create: {
      name: "Local SEO, AEO & GEO",
      slug: "local-seo-aeo-geo",
      description: "60-day sprint to rank local businesses in Google Top 3 + AI Answer Engines.",
      defaultBillingType: "HYBRID",
      isActive: true,
      onboardingSteps: [
        "Kickoff call booked on Google Calendar",
        "Google Business Profile (GBP) Manager access granted",
        "Website CMS & Analytics access granted",
        "Target keywords & service areas locked",
        "Baseline rank snapshot recorded (Day 1 of 60)",
      ],
    },
  });

  await prisma.service.upsert({
    where: { slug: "ai-receptionist" },
    update: {},
    create: {
      name: "AI Automation — AI Receptionist",
      slug: "ai-receptionist",
      description: "24/7 AI voice & call handling receptionist upsold once client hits Top 3.",
      defaultBillingType: "MONTHLY",
      isActive: true,
      onboardingSteps: [
        "Call forwarding & dedicated number configured",
        "Business hours, FAQs & pricing rules loaded",
        "Google Calendar booking rules connected",
        "Test call QA passed & live handoff",
      ],
    },
  });

  console.log("Seeded ATA Consulting core services.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
