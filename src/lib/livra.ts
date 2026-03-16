const PAYMENT_BASE = "https://function-bun-production-ac72.up.railway.app/api";

/** Convert local phone format (07xxx) to international (+256xxx) */
export function formatPhoneToInternational(phone: string): string {
  let cleaned = phone.replace(/\s+/g, "").replace(/-/g, "");
  if (cleaned.startsWith("0")) {
    cleaned = "+256" + cleaned.slice(1);
  }
  if (cleaned.startsWith("256") && !cleaned.startsWith("+")) {
    cleaned = "+" + cleaned;
  }
  return cleaned;
}

export interface LivraResponse {
  success: boolean;
  status: string;
  message: string;
  internal_reference?: string;
  request_status?: string;
  amount?: number;
  [key: string]: any;
}

export async function livraDeposit(phone: string, amount: number, description = "Deposit"): Promise<LivraResponse> {
  const msisdn = formatPhoneToInternational(phone);
  const res = await fetch(`${PAYMENT_BASE}/deposit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ msisdn, amount, description }),
  });
  return res.json();
}

export async function livraWithdraw(phone: string, amount: number, description = "Withdrawal"): Promise<LivraResponse> {
  const msisdn = formatPhoneToInternational(phone);
  const res = await fetch(`${PAYMENT_BASE}/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ msisdn, amount, description }),
  });
  return res.json();
}

export async function livraCheckStatus(internalReference: string): Promise<LivraResponse> {
  const res = await fetch(`${PAYMENT_BASE}/request-status?internal_reference=${encodeURIComponent(internalReference)}`);
  return res.json();
}

export async function livraValidatePhone(phone: string): Promise<LivraResponse> {
  const msisdn = formatPhoneToInternational(phone);
  const res = await fetch(`${PAYMENT_BASE}/validate-phone`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ msisdn }),
  });
  return res.json();
}

export async function livraGetWalletBalance(): Promise<LivraResponse> {
  const res = await fetch(`${PAYMENT_BASE}/wallet/balance`);
  return res.json();
}

export async function livraGetTransactions(): Promise<LivraResponse> {
  const res = await fetch(`${PAYMENT_BASE}/transactions`);
  return res.json();
}

export async function livraCardPayment(payload: {
  card_number: string;
  expiry: string;
  cvv: string;
  amount: number;
  description?: string;
}): Promise<LivraResponse> {
  const res = await fetch(`${PAYMENT_BASE}/card/payment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

/**
 * Poll status until success/failed or maxAttempts reached.
 * Calls onStatus on each poll. Returns final response.
 */
export function pollLivraStatus(
  internalReference: string,
  onStatus: (res: LivraResponse) => void,
  intervalMs = 5000,
  maxAttempts = 60
): { stop: () => void; promise: Promise<LivraResponse> } {
  let stopped = false;
  let attempts = 0;

  const stop = () => { stopped = true; };

  const promise = new Promise<LivraResponse>((resolve, reject) => {
    const check = async () => {
      if (stopped) return resolve({ success: false, status: "cancelled", message: "Polling stopped" });
      attempts++;
      try {
        const res = await livraCheckStatus(internalReference);
        onStatus(res);
        if (res.request_status === "success" || res.status === "success") {
          return resolve(res);
        }
        if (res.request_status === "failed" || res.status === "failed") {
          return resolve(res);
        }
        if (attempts >= maxAttempts) {
          return resolve({ success: false, status: "timeout", message: "Payment status check timed out" });
        }
        setTimeout(check, intervalMs);
      } catch (err) {
        if (attempts >= maxAttempts) reject(err);
        else setTimeout(check, intervalMs);
      }
    };
    check();
  });

  return { stop, promise };
}
