/**
 * Real SMS OTP delivery for Ethiopian (+251) phone numbers.
 * Supports:
 * 1. AfroMessage (https://afromessage.com) — set AFROMESSAGE_API_KEY (+ optional AFROMESSAGE_SENDER_ID)
 * 2. Twilio — set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
 */
export async function sendSmsOtp(phone: string, code: string): Promise<void> {
  const message = `Your DELPHI verification code is ${code}. It expires in 5 minutes.`;

  const afroKey = process.env.AFROMESSAGE_API_KEY?.trim();
  if (afroKey) {
    const sender = process.env.AFROMESSAGE_SENDER_ID?.trim();
    const res = await fetch("https://api.afromessage.com/api/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${afroKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...(sender ? { from: sender } : {}),
        to: phone,
        message,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.acknowledge === "error") {
      throw new Error(
        data?.response?.errors?.[0] || `AfroMessage SMS failed (${res.status})`
      );
    }
    return;
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_PHONE_NUMBER?.trim();
  if (twilioSid && twilioToken && twilioFrom) {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`;
    const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
    const body = new URLSearchParams({
      To: phone,
      From: twilioFrom,
      Body: message,
    });

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Twilio SMS failed (${res.status}): ${errText}`);
    }
    return;
  }

  throw new Error(
    "SMS_NOT_CONFIGURED: Set AFROMESSAGE_API_KEY (or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER) in .env.local to send real OTP SMS."
  );
}
