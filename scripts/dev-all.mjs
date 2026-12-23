#!/usr/bin/env node
import { spawn, execSync } from "node:child_process"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"

const require = createRequire(import.meta.url)

function detectLanIp() {
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const familyV4 = net.family === "IPv4" || net.family === 4
      if (!familyV4 || net.internal) continue
      if (net.address.startsWith("192.168.") || net.address.startsWith("10.") || net.address.startsWith("172.")) {
        return net.address
      }
    }
  }
  return "localhost"
}

const rootDir = process.cwd()
const webDir = path.join(rootDir, "apps", "web")
const mobileDir = path.join(rootDir, "apps", "mobile")
const nextBin = require.resolve("next/dist/bin/next", { paths: [webDir, rootDir] })
const expoBin = require.resolve("expo/bin/cli", { paths: [mobileDir, rootDir] })
const lanIp = detectLanIp()
const localApiUrl = process.env.EXPO_PUBLIC_API_URL || `http://${lanIp}:3000`

console.log("")
console.log("====================================================")
console.log(" TailorHub Dev Environment (Web + Android/Expo App) ")
console.log("====================================================")
console.log(" Web Storefront & Admin : http://localhost:3000")
console.log(` Mobile API Endpoint    : ${localApiUrl}`)
console.log(" Local Logins File      : LOCAL_CREDENTIALS.md")
console.log("====================================================")
console.log("")

function prefixStream(stream, label, colorCode, target) {
  let buffer = ""
  stream.on("data", (chunk) => {
    buffer += chunk.toString()
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      target.write(`\x1b[${colorCode}m[${label}]\x1b[0m ${line}\n`)
    }
  })
  stream.on("end", () => {
    if (buffer) {
      target.write(`\x1b[${colorCode}m[${label}]\x1b[0m ${buffer}\n`)
    }
  })
}

const children = []

function startNodeProcess(label, colorCode, cwd, scriptPath, args, extraEnv = {}) {
  const child = spawn(process.execPath, [scriptPath, ...args], {
    cwd,
    env: { ...process.env, ...extraEnv },
    shell: false,
    stdio: ["pipe", "pipe", "pipe"],
  })
  prefixStream(child.stdout, label, colorCode, process.stdout)
  prefixStream(child.stderr, label, colorCode, process.stderr)
  children.push(child)
  return child
}

const webProc = startNodeProcess("web", "36", webDir, nextBin, ["dev", "-H", "0.0.0.0"])
const appProc = startNodeProcess("app", "35", mobileDir, expoBin, ["start"], {
  EXPO_PUBLIC_API_URL: localApiUrl,
})

if (process.stdin.isTTY) {
  process.stdin.resume()
  process.stdin.on("data", (data) => {
    if (appProc.stdin && !appProc.stdin.destroyed) {
      appProc.stdin.write(data)
    }
  })
}

let shuttingDown = false
function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (!child.pid) continue
    try {
      if (process.platform === "win32") {
        execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: "ignore" })
      } else {
        child.kill("SIGTERM")
      }
    } catch {
      // ignore already exited
    }
  }
  process.exit(exitCode)
}

process.on("SIGINT", () => shutdown(0))
process.on("SIGTERM", () => shutdown(0))

webProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[web] exited with code ${code ?? 0}`)
    shutdown(code ?? 0)
  }
})

appProc.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`[app] exited with code ${code ?? 0}`)
    shutdown(code ?? 0)
  }
})
