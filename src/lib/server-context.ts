import { ChallengeService } from "./challenge-service";
import { ChallengeStore } from "./challenge-store";
import { loadGallery } from "./gallery";
import { generateQwenImage } from "./qwen-image";

const store = new ChallengeStore();

export const challengeService = new ChallengeService({
  store,
  loadGallery,
  generateImage: (description) => generateQwenImage({
    description,
    apiKey: process.env.DASHSCOPE_API_KEY,
  }),
});
