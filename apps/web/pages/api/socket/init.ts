import type { NextApiRequest } from "next"
import type { NextApiResponseServerIO } from "@/types/socket"
import { ensureIoServer } from "@/lib/socket-bootstrap"

export default function handler(_req: NextApiRequest, res: NextApiResponseServerIO) {
  ensureIoServer(res)
  res.status(200).json({ ok: true })
}
