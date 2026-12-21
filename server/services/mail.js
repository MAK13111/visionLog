async function sendMail(to, subject, text, idempotencyKey) {
  const { RESEND_API_KEY, MAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !MAIL_FROM) {
    throw new Error('Email delivery requires RESEND_API_KEY and MAIL_FROM.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + RESEND_API_KEY,
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error('Email provider rejected the message (' + response.status + ').');
}

function staffEmails() {
  return [...new Set((process.env.STAFF_EMAILS || '').split(',')
    .map(email => email.trim().toLowerCase()).filter(Boolean))];
}

module.exports = { sendMail, staffEmails };
