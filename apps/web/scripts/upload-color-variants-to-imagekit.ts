import { config } from "dotenv"
config({ path: ".env.local", override: true })
config()

import fs from "node:fs/promises"
import path from "node:path"
import { STUDIO_COLORS, type GarmentKey } from "./generate-color-variants"

const GARMENTS: GarmentKey[] = [
  "shirt",
  "kurta",
  "blazer",
  "trousers",
  "dress",
  "lehenga",
  "saree",
  "jacket",
  "jeans",
  "blouse",
]

const VARIANT_DIR = "C:/Users/bhavi/.gemini/antigravity/brain/f080639e-6506-445a-9b13-f0197192eee2/scratch/color-variants"
const MANIFEST_PATH = path.join(process.cwd(), "lib", "seed-media-urls.json")

async function main() {
  const { uploadFileToImageKit } = await import("@/lib/imagekit")

  const rawManifest = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8")) as {
    products: Record<string, string>
    banners: Record<string, string>
    colorVariants?: Record<string, Record<string, string>>
  }

  const colorVariants: Record<string, Record<string, string>> = rawManifest.colorVariants || {}

  // Build upload queue (skip already-uploaded keys unless --force is passed)
  const force = process.argv.includes("--force")
  const jobs: Array<{ garment: GarmentKey; color: string; filePath: string }> = []

  for (const garment of GARMENTS) {
    if (!colorVariants[garment]) colorVariants[garment] = {}
    for (const color of STUDIO_COLORS) {
      const existing = colorVariants[garment][color]
      if (!force && typeof existing === "string" && existing.includes("ik.imagekit.io/fofqaymw9")) {
        continue
      }
      jobs.push({
        garment,
        color,
        filePath: path.join(VARIANT_DIR, `${garment}-${color.toLowerCase()}.jpg`),
      })
    }
  }

  console.log(`Uploading ${jobs.length} color variant images to ImageKit...`)
  let completed = 0
  let cursor = 0
  const CONCURRENCY = 6

  async function worker() {
    while (cursor < jobs.length) {
      const idx = cursor++
      const job = jobs[idx]
      const fileBytes = await fs.readFile(job.filePath)
      const uploaded = await uploadFileToImageKit({
        fileBytes,
        fileName: `${job.garment}-${job.color.toLowerCase()}.jpg`,
        folder: "/tailorhub/products/colors",
      })
      colorVariants[job.garment][job.color] = uploaded.url
      completed++
      if (completed % 12 === 0 || completed === jobs.length) {
        console.log(`Uploaded ${completed}/${jobs.length} -> last: ${job.garment}/${job.color} = ${uploaded.url}`)
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))

  // Update clean single-pair trousers default image if present
  if (colorVariants.trousers?.Grey) {
    rawManifest.products.trousers = colorVariants.trousers.Grey
  }

  rawManifest.colorVariants = colorVariants
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(rawManifest, null, 2), "utf8")
  console.log("Updated manifest:", MANIFEST_PATH)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
