import nodemailer from "nodemailer"

function getSmtpConfig() {
  const host = process.env.SMTP_HOST
  const portRaw = process.env.SMTP_PORT
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  const from = process.env.SMTP_FROM

  if (!host || !portRaw || !user || !pass || !from) {
    return null
  }

  const port = Number(portRaw)
  if (!Number.isFinite(port)) {
    return null
  }

  return {
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    from,
  }
}

export async function sendRawEmail(params: {
  to: string
  subject: string
  text: string
  html: string
}) {
  const smtpConfig = getSmtpConfig()

  if (!smtpConfig) {
    return false
  }

  const transporter = nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.secure,
    auth: smtpConfig.auth,
  })

  await transporter.sendMail({
    from: smtpConfig.from,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  })

  return true
}

export function isSmtpConfigured() {
  return Boolean(getSmtpConfig())
}

async function sendEmail(params: {
  to: string
  subject: string
  text: string
  html: string
}) {
  const smtpConfig = getSmtpConfig()

  if (!smtpConfig) {
    return process.env.NODE_ENV !== "production"
  }

  return sendRawEmail(params)
}

export async function sendLoginOtpEmail(email: string, otp: string) {
  const smtpConfig = getSmtpConfig()

  if (!smtpConfig) {
    console.info(`[auth/otp] SMTP not configured. OTP for ${email}: ${otp}`)
    return process.env.NODE_ENV !== "production"
  }

  return sendEmail({
    to: email,
    subject: "Your TailorHub login OTP",
    text: `Your OTP is ${otp}. It expires in 5 minutes.`,
    html: `<p>Your OTP is <strong>${otp}</strong>.</p><p>It expires in 5 minutes.</p>`,
  })
}

export async function sendPasswordResetOtpEmail(email: string, otp: string) {
  const smtpConfig = getSmtpConfig()

  if (!smtpConfig) {
    console.info(`[auth/forgot-password] SMTP not configured. Reset OTP for ${email}: ${otp}`)
    return process.env.NODE_ENV !== "production"
  }

  return sendEmail({
    to: email,
    subject: "Reset your TailorHub password",
    text: `Your TailorHub password reset OTP is ${otp}. It expires in 5 minutes. If you did not request this, please ignore this email.`,
    html: `<p>Your TailorHub password reset OTP is <strong>${otp}</strong>.</p><p>It expires in 5 minutes. If you did not request a password reset, you can safely ignore this email.</p>`,
  })
}

export async function sendBirthdayWishEmail(email: string, name: string) {
  return sendEmail({
    to: email,
    subject: "Happy Birthday from TailorHub!",
    text: `Happy Birthday ${name}! Wishing you a wonderful day from Team TailorHub.`,
    html: `<p>Happy Birthday <strong>${name}</strong>!</p><p>Wishing you a wonderful day from Team TailorHub.</p>`,
  })
}

export async function sendUserCredentialsEmail(params: {
  to: string
  name: string
  defaultPassword: string
  loginUrl: string
  embeddedLoginUrl: string
}) {
  const smtpConfig = getSmtpConfig()
  if (!smtpConfig) {
    console.info(`[auth/credentials] SMTP not configured for ${params.to}`)
    return false
  }

  const text = [
    `Hello ${params.name},`,
    ``,
    `Your TailorHub account has been created.`,
    `Quick Auto-Fill Login: ${params.embeddedLoginUrl}`,
    `Normal Login URL: ${params.loginUrl}`,
    `Username / Email: ${params.to}`,
    `Default Password: ${params.defaultPassword}`,
    ``,
    `You will be asked to change your default password on your first login (or you can skip for later).`,
  ].join("\n")

  const html = `
    <p>Hello <strong>${params.name}</strong>,</p>
    <p>Your TailorHub account has been created.</p>
    <ul>
      <li><strong>Quick Auto-Fill Login:</strong> <a href="${params.embeddedLoginUrl}">Click here to open login with email &amp; password filled</a></li>
      <li><strong>Normal Login URL:</strong> <a href="${params.loginUrl}">${params.loginUrl}</a></li>
      <li><strong>Username / Email:</strong> ${params.to}</li>
      <li><strong>Default Password:</strong> <code>${params.defaultPassword}</code></li>
    </ul>
    <p>You will be asked to change your default password on your first login (or you can skip for later).</p>
  `

  return sendEmail({
    to: params.to,
    subject: "Your TailorHub Login Credentials",
    text,
    html,
  })
}

export async function sendOrderUpdateEmail(params: {
  to: string
  name?: string | null
  subject: string
  title: string
  message: string
  orderUrl?: string
}) {
  const smtpConfig = getSmtpConfig()
  if (!smtpConfig) {
    console.info(`[order/email] SMTP not configured for ${params.to}: ${params.subject}`)
    return false
  }

  const greeting = params.name ? `Hello ${params.name},` : "Hello,"
  const text = [
    greeting,
    "",
    params.title,
    params.message,
    params.orderUrl ? `\nView Order: ${params.orderUrl}` : "",
    "",
    "- TailorHub",
  ]
    .filter(Boolean)
    .join("\n")

  const html = `
    <p>${greeting}</p>
    <h3>${params.title}</h3>
    <p>${params.message}</p>
    ${params.orderUrl ? `<p><a href="${params.orderUrl}">View Order Details</a></p>` : ""}
    <p>- TailorHub</p>
  `

  return sendEmail({
    to: params.to,
    subject: params.subject,
    text,
    html,
  })
}
