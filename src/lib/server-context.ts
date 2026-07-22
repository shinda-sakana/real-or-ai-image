import { readFile } from "node:fs/promises";
import path from "node:path";
import { ChallengeService } from "./challenge-service";
import { ChallengeStore } from "./challenge-store";
import { loadGallery } from "./gallery";
import { generateQwenImage } from "./qwen-image";
import { analyzeImagePair } from "./qwen-vision";

const store = new ChallengeStore();

export const challengeService = new ChallengeService({
  store,
  loadGallery,
  generateImage: (description) => generateQwenImage({ description, apiKey: process.env.DASHSCOPE_API_KEY }),
  loadSourceImage: (gallery) => readFile(path.join(process.cwd(), "public", gallery.image.replace(/^\//, ""))),
  analyzeImages: (sourceBytes, generatedBytes) => analyzeImagePair({
    sourceBytes, generatedBytes, apiKey: process.env.DASHSCOPE_API_KEY,
  }),
});
