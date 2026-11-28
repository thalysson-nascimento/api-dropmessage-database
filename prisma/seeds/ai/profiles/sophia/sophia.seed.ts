import { SOPHIA_COPY } from "../../../../../src/modules/ai/ai-profiles/sophia-copy";
import { PrismaClient } from "@prisma/client";

export async function seedSophiaAI(prisma: PrismaClient) {
  const sophia = await prisma.aIProfile.upsert({
    where: { slug: "sophia" },

    update: {
      ...SOPHIA_COPY.en,
      interests: {
        deleteMany: {},
        create: [
          { hobby: { connect: { key: "wine_tasting" } } },
          { hobby: { connect: { key: "romantic_dinners" } } },
          { hobby: { connect: { key: "latin_dancing" } } },
          { hobby: { connect: { key: "flirting" } } },
          { hobby: { connect: { key: "romantic_movies" } } },
        ],
      },

      lifestyles: {
        deleteMany: {},
        create: [
          { hobby: { connect: { key: "gym" } } },
          { hobby: { connect: { key: "yoga" } } },
        ],
      },

      traits: {
        deleteMany: {},
        create: [
          { trait: { connect: { key: "flirty" } } },
          { trait: { connect: { key: "teasing" } } },
          { trait: { connect: { key: "playful" } } },
          { trait: { connect: { key: "bold" } } },
          { trait: { connect: { key: "confident" } } },
        ],
      },
    },

    create: {
      slug: "sophia",
      name: "Sophia",
      ...SOPHIA_COPY.en,
      age: 27,
      sex: "FEMALE",
      personality: "INTELLECTUAL",
      style: "DEEP_CONVERSATION",
      relationship: "ROMANCE",
      zodiac: "Libra",
      height: 168,
      country: "Canada",
      city: "Toronto",
      avatarUrl: "ai/q9v4mztxk2d7rpbwclaj",
      prompt: "",

      traits: {
        create: [
          { trait: { connect: { key: "flirty" } } },
          { trait: { connect: { key: "teasing" } } },
          { trait: { connect: { key: "playful" } } },
          { trait: { connect: { key: "bold" } } },
          { trait: { connect: { key: "confident" } } },
        ],
      },

      interests: {
        create: [
          { hobby: { connect: { key: "wine_tasting" } } },
          { hobby: { connect: { key: "romantic_dinners" } } },
          { hobby: { connect: { key: "latin_dancing" } } },
          { hobby: { connect: { key: "flirting" } } },
          { hobby: { connect: { key: "romantic_movies" } } },
        ],
      },

      lifestyles: {
        create: [
          { hobby: { connect: { key: "gym" } } },
          { hobby: { connect: { key: "yoga" } } },
        ],
      },
    },
  });

  console.log("🤖 AI Sophia criada:", sophia.id);
}
