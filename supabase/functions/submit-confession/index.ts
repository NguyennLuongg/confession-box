import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/cors.ts';

const allowedCategories = ['Tình yêu', 'Học tập', 'Gia đình', 'Bạn bè', 'Cuộc sống', 'Khác'];
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  try {
    const { content, category } = await req.json();
    if (typeof content !== 'string' || content.trim().length < 10 || content.trim().length > 1200 || !allowedCategories.includes(category)) {
      return Response.json({ error: 'Nội dung hoặc chủ đề không hợp lệ.' }, { status: 400, headers: corsHeaders });
    }
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const bucket = Math.floor(Date.now() / (60 * 60 * 1000));
    const limitKey = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}:${bucket}`)).then(b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join(''));
    const { data: limit } = await supabase.from('request_limits').select('request_count').eq('id', limitKey).maybeSingle();
    if ((limit?.request_count || 0) >= 5) return Response.json({ error: 'Bạn đã gửi khá nhiều confession. Hãy thử lại sau nhé.' }, { status: 429, headers: corsHeaders });
    await supabase.from('request_limits').upsert({ id: limitKey, window_started_at: new Date().toISOString(), request_count: (limit?.request_count || 0) + 1 });
    const { error } = await supabase.from('confessions').insert({ content: content.trim(), category, status: 'pending' });
    if (error) throw error;
    return Response.json({ ok: true, message: 'Đã gửi! Confession đang chờ kiểm duyệt.' }, { headers: corsHeaders });
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'Không thể gửi confession lúc này.' }, { status: 500, headers: corsHeaders });
  }
});
