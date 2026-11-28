import { SOPHIA_COPY } from "../../../../sophia-copy";
import { getImageAvatarAI } from "../../../../../../../service/cloudinary.service";
import { ListIAProfileRepository } from "./listIAProfileRepository";

export class ListIAProfileUseCase {
  private repository: ListIAProfileRepository;

  constructor() {
    this.repository = new ListIAProfileRepository();
  }

  async execute(userId: string, language?: 'pt' | 'en') {
    const user = await this.repository.userLanguage(userId);
    const profiles = await this.repository.list(language ?? user.language, user.interests);

    const sophiaCopy = SOPHIA_COPY[(language ?? user.language)?.startsWith('pt') ? 'pt' : 'en'];
    const formatted = profiles.map((profile) => ({
      slug: profile.slug,
      name: profile.name,
      description: profile.slug === 'sophia' ? sophiaCopy.description : profile.description,
      age: profile.age,
      height: profile.height,
      zodiac: profile.zodiac,
      bio: profile.slug === 'sophia' ? sophiaCopy.bio : profile.bio,
      country: profile.country,
      city: profile.city,
      avatarUrl: getImageAvatarAI(profile.avatarUrl),
      personality: profile.personality,
      style: profile.style,

      traits: profile.traits.map((t) => ({
        key: t.trait.key,
        name: t.trait.translations[0]?.name,
      })),

      interests: profile.interests.map((i) => ({
        key: i.hobby.key,
        icon: i.hobby.icon,
        name: i.hobby.translations[0]?.name,
      })),

      lifestyles: profile.lifestyles.map((l) => ({
        key: l.hobby.key,
        icon: l.hobby.icon,
        name: l.hobby.translations[0]?.name,
      })),
    }));

    return formatted;
  }
}
