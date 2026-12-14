import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';
const reasons = ['Nội dung không phù hợp','Bắt nạt hoặc công kích','Tiết lộ thông tin cá nhân','Spam hoặc quảng cáo','Nội dung khác'];
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  try {
    const { confession_id, reason } = await req.json();
    if (typeof confession_id !== 'string' || !reasons.includes(reason)) return Response.json({ error: 'Báo cáo không hợp lệ.' }, { status: 400, headers: corsHeaders });
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { error } = await supabase.from('reports').insert({ confession_id, reason });
    if (error) throw error;
    return Response.json({ ok: true }, { headers: corsHeaders });
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'Không thể gửi báo cáo.' }, { status: 500, headers: corsHeaders });
  }
});
