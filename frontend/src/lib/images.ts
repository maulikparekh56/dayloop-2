import type { GoalImage } from "@/lib/planner";

export const MAX_GOAL_IMAGES = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const readDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error("The image could not be read."));
  reader.readAsDataURL(file);
});

const loadImage = (source: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error("The image format is not supported."));
  image.src = source;
});

export async function compressGoalImage(file: File): Promise<GoalImage> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`${file.name} is larger than 5 MB.`);
  const source = await readDataUrl(file);
  const image = await loadImage(source);
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image compression is unavailable in this browser.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { id: crypto.randomUUID(), name: file.name.slice(0, 120), type: "image/jpeg", dataUrl: canvas.toDataURL("image/jpeg", 0.82) };
}