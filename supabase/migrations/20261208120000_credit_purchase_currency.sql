-- International (USD) credit purchases through Razorpay International.
-- inr_amount stays the pack's rupee price for reports; a USD row also records what was really charged.
ALTER TABLE public.credit_purchases
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS amount_minor integer;

ALTER TABLE public.credit_purchases
  DROP CONSTRAINT IF EXISTS credit_purchases_currency_check;
ALTER TABLE public.credit_purchases
  ADD CONSTRAINT credit_purchases_currency_check CHECK (currency IN ('INR', 'USD'));

COMMENT ON COLUMN public.credit_purchases.currency IS 'Checkout currency: INR, or USD for Razorpay International.';
COMMENT ON COLUMN public.credit_purchases.amount_minor IS 'Amount charged in the smallest unit of currency (paise or cents). Empty on older INR rows: use inr_amount * 100.';
