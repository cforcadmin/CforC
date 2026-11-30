/**
 * ΤΟ APPS SCRIPT ΤΩΝ ΟΙΚΟΝΟΜΙΚΩΝ — μία κλήση, ένα αντίγραφο.
 *
 * Ζούσε πανομοιότυπο σε δύο διαδρομές (income-records, expense-intake) και
 * ετοιμαζόταν να γίνει τρίτο. Το μυστικό ΔΕΝ το αγγίζει ο καλών: μπαίνει
 * εδώ, από το περιβάλλον, και δεν περνά ποτέ από χέρια που θα μπορούσαν να
 * το τυπώσουν σε σφάλμα.
 *
 * Ποτέ δεν ρίχνει: γυρίζει πάντα `{ ok, error? }`, ώστε η αποτυχία να μη
 * μοιάζει με κανονικό αποτέλεσμα και να μπορεί να αναφερθεί.
 */
const WEBAPP_URL = process.env.FINANCE_SHEET_WEBAPP_URL
const WEBAPP_SECRET = process.env.FINANCE_SHEET_WEBAPP_SECRET

export function financeWebAppConfigured(): boolean {
  return !!WEBAPP_URL && !!WEBAPP_SECRET
}

export async function financeWebApp(
  action: string,
  payload: Record<string, any> = {},
): Promise<{ ok: boolean; error?: string; [k: string]: any }> {
  if (!WEBAPP_URL || !WEBAPP_SECRET) {
    return { ok: false, error: 'Λείπει η ρύθμιση FINANCE_SHEET_WEBAPP_URL/SECRET' }
  }
  try {
    const res = await fetch(WEBAPP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: WEBAPP_SECRET, action, ...payload }),
      redirect: 'follow',
      cache: 'no-store',
    })
    const text = await res.text()
    try { return JSON.parse(text) } catch { return { ok: false, error: text.slice(0, 120) } }
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 120) }
  }
}
