import fs from "fs"
import path from "path"
import { config } from "dotenv"
config({ path: process.env.SEED_ENV_FILE || ".env.local", override: true })
config()

const PRODUCTS_FILES = [
  "shirt.jpg",
  "kurta.jpg",
  "blazer.jpg",
  "trousers.jpg",
  "dress.jpg",
  "lehenga.jpg",
  "saree.jpg",
  "jacket.jpg",
  "jeans.jpg",
  "blouse.jpg",
]

const BANNER_FILES = [
  "offer-atelier.jpg",
  "custom-studio.jpg",
  "signature-collection.jpg",
]

async function main() {
  const { uploadFileToImageKit } = await import("../lib/imagekit")

  const manifestPath = path.join(process.cwd(), "lib", "seed-media-urls.json")
  const existing = fs.existsSync(manifestPath)
    ? (JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
        products?: Record<string, string>
        banners?: Record<string, string>
      })
    : {}

  const productsMap: Record<string, string> = { ...(existing.products || {}) }
  const bannersMap: Record<string, string> = { ...(existing.banners || {}) }

  for (const fileName of PRODUCTS_FILES) {
    const key = fileName.replace(/\.jpg$/i, "")
    if (productsMap[key] && productsMap[key].includes("ik.imagekit.io/fofqaymw9")) {
      continue
    }
    const filePath = path.join(process.cwd(), "public", "products", fileName)
    const fileBytes = new Uint8Array(fs.readFileSync(filePath))
    const uploaded = await uploadFileToImageKit({
      fileBytes,
      fileName,
      folder: "/tailorhub/products",
    })
    productsMap[key] = uploaded.url
    console.log(`Uploaded product studio ${key} -> ${uploaded.url}`)
  }

  for (const fileName of BANNER_FILES) {
    const key = fileName.replace(/\.jpg$/i, "")
    if (bannersMap[key] && bannersMap[key].includes("ik.imagekit.io/fofqaymw9")) {
      continue
    }
    const filePath = path.join(process.cwd(), "public", "banners", fileName)
    const fileBytes = new Uint8Array(fs.readFileSync(filePath))
    const uploaded = await uploadFileToImageKit({
      fileBytes,
      fileName,
      folder: "/tailorhub/banners",
    })
    bannersMap[key] = uploaded.url
    console.log(`Uploaded banner ${key} -> ${uploaded.url}`)
  }

  const out = { products: productsMap, banners: bannersMap }
  fs.writeFileSync(manifestPath, JSON.stringify(out, null, 2) + "\n", "utf8")
  console.log("Saved manifest -> lib/seed-media-urls.json")
}

main().catch((error) => {
  console.error("ImageKit upload failed:", error)
  process.exit(1)
})
