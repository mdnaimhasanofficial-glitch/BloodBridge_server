import nodemailer from "nodemailer";

const DEFAULT_CONTACT_EMAIL_TO = "mdnaimhasan.official@gmail.com";

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
};

const getMailConfig = () => {
  const port = Number(readEnv("SMTP_PORT") || 465);
  const secureEnv = readEnv("SMTP_SECURE").toLowerCase();
  return {
    host: readEnv("SMTP_HOST") || "smtp.gmail.com",
    port: Number.isInteger(port) && port > 0 ? port : 465,
    secure: secureEnv ? secureEnv === "true" : port === 465,
    user: readEnv("SMTP_USER"),
    pass: readEnv("SMTP_PASS"),
    to: readEnv("CONTACT_EMAIL_TO") || DEFAULT_CONTACT_EMAIL_TO,
  };
};

let transporter = null;
let transporterKey = "";
let warnedMissingConfig = false;

const getTransporter = (config) => {
  const key = `${config.host}:${config.port}:${config.secure}:${config.user}`;
  if (!transporter || transporterKey !== key) {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    transporterKey = key;
  }
  return transporter;
};

/**
 * Email a homepage contact message to the site owner.
 * Returns false when SMTP credentials are not configured (the message is still
 * stored in MongoDB by the contact service).
 */
export const sendContactNotification = async ({ name, email, message }) => {
  const config = getMailConfig();
  if (!config.user || !config.pass) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn(
        "[contact] Email notification skipped: set SMTP_USER and SMTP_PASS in the backend .env"
      );
    }
    return false;
  }

  const safeName = String(name).replace(/[\r\n]+/g, " ").trim();
  await getTransporter(config).sendMail({
    from: `"BloodBridge Contact" <${config.user}>`,
    to: config.to,
    replyTo: email,
    subject: `New BloodBridge contact message from ${safeName}`,
    text: [
      "New message submitted through the BloodBridge homepage contact form.",
      "",
      `Name: ${name}`,
      `Email: ${email}`,
      "",
      "Message:",
      message,
    ].join("\n"),
  });
  return true;
};
