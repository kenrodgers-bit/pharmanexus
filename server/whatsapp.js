const normalizeKenyanNumber = (value) => {
  const cleaned = String(value || '').replace(/\s+/g, '');
  if (/^0[17]\d{8}$/.test(cleaned)) return `+254${cleaned.slice(1)}`;
  if (/^254[17]\d{8}$/.test(cleaned)) return `+${cleaned}`;
  if (/^\+254[17]\d{8}$/.test(cleaned)) return cleaned;
  throw new Error('Invalid Kenyan WhatsApp number');
};

export async function sendWhatsAppMessage({ to, message }) {
  const normalizedTo = normalizeKenyanNumber(to);

  if (process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return sendViaCloudApi(normalizedTo, message);
  }

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM) {
    return sendViaTwilio(normalizedTo, message);
  }

  return {
    provider: 'none',
    status: 'skipped',
    to: normalizedTo,
    detail: 'No WhatsApp provider credentials configured',
  };
}

async function sendViaCloudApi(to, message) {
  const response = await fetch(
    `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: to.replace('+', ''),
        type: 'text',
        text: { preview_url: false, body: message },
      }),
    }
  );

  const body = await response.json();
  if (!response.ok) {
    throw new Error(body?.error?.message || 'WhatsApp Cloud API send failed');
  }
  return { provider: 'whatsapp-cloud-api', status: 'sent', to, body };
}

async function sendViaTwilio(to, message) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;

  const params = new URLSearchParams({
    From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
    To: `whatsapp:${to}`,
    Body: message,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    }
  );

  const body = await response.json();
  if (!response.ok) {
    throw new Error(body?.message || 'Twilio WhatsApp send failed');
  }
  return { provider: 'twilio-whatsapp', status: 'sent', to, body };
}

export async function sendWithRetry(payload, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await sendWhatsAppMessage(payload);
      return { ...result, attempts: attempt };
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw lastError;
}
