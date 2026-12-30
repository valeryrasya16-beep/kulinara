// Provider-neutral QRIS webhook contract for Supabase Edge Functions.
// Deploy only after adding gateway secrets with `supabase secrets set`.
// This function deliberately does not trust browser screenshots or client status.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-signature' };

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return new Response(JSON.stringify({ error: 'POST only' }), { status: 405, headers: { ...cors, 'Content-Type': 'application/json' } });

  const rawBody = await request.text();
  const signature = request.headers.get('x-webhook-signature') || '';
  const expected = Deno.env.get('QRIS_WEBHOOK_SECRET') || '';
  if (!expected || signature !== expected) return new Response(JSON.stringify({ error: 'invalid webhook signature' }), { status: 401, headers: { ...cors, 'Content-Type': 'application/json' } });

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(rawBody); } catch { return new Response(JSON.stringify({ error: 'invalid json' }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } }); }

  // Map these fields to the selected gateway (Midtrans/Xendit) in production.
  const eventId = String(payload.id || payload.event_id || '');
  const orderNumber = String(payload.order_id || payload.external_id || '');
  const status = String(payload.transaction_status || payload.status || '').toUpperCase();
  const amount = Number(payload.gross_amount || payload.amount || 0);
  const providerTransactionId = String(payload.transaction_id || payload.payment_id || eventId);
  const isPaid = ['PAID', 'SETTLED', 'CAPTURE', 'SUCCESS', 'COMPLETED'].includes(status);
  if (!eventId || !orderNumber || !amount || !isPaid) return new Response(JSON.stringify({ ok: true, ignored: true }), { headers: { ...cors, 'Content-Type': 'application/json' } });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('record_verified_payment', {
    p_provider: String(payload.provider || 'QRIS'),
    p_event_id: eventId,
    p_provider_transaction_id: providerTransactionId,
    p_order_number: orderNumber,
    p_amount: amount,
    p_payload: payload
  });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } });
  return new Response(JSON.stringify(data), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
