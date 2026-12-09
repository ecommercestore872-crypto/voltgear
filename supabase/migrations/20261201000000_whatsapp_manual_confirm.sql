-- Manual WhatsApp confirmation from admin. Additive only.

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS wa_manual_status text
        CHECK (wa_manual_status IN ('message_sent', 'confirmed', 'cancelled')),
    ADD COLUMN IF NOT EXISTS wa_manual_at timestamptz;

-- Message templates. product_slug = '__default__' is the default template.
CREATE TABLE IF NOT EXISTS public.wa_templates (
    product_slug text PRIMARY KEY,
    template text,
    delivery_time text,
    product_note text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.wa_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wa_templates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wa_templates TO service_role;
