import React from 'react';
import { useEffect, useState } from 'react';
import { supabase, isConfigured } from './supabase';
import { ShieldCheck, LogIn, LogOut, RefreshCw, Check, X, Flag, MessageSquare } from 'lucide-react';

export default function Admin() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [items, setItems] = useState([]);
  const [reports, setReports] = useState([]);
  const [comments, setComments] = useState([]);
  const [tab, setTab] = useState('confessions');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    if (!supabase || !session) return;
    const [a,b,c] = await Promise.all([
      supabase.from('confessions').select('*').in('status',['pending','approved','rejected','hidden']).order('created_at',{ascending:false}).limit(100),
      supabase.from('reports').select('*, confessions(content, category)').eq('status','open').order('created_at',{ascending:false}).limit(100),
      supabase.from('comments').select('*, confessions(content)').eq('status','pending').order('created_at',{ascending:false}).limit(100)
    ]);
    if (a.error || b.error || c.error) setMessage('Không tải được dữ liệu. Kiểm tra tài khoản đã được thêm vào admin_users chưa.');
    setItems(a.data || []); setReports(b.data || []); setComments(c.data || []);
  }
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { refresh(); }, [session]);

  async function login(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    const {error} = await supabase.auth.signInWithPassword({email,password});
    setBusy(false); if (error) setMessage(error.message);
  }
  async function updateStatus(table, id, status) {
    setBusy(true); const {error} = await supabase.from(table).update({status}).eq('id',id); setBusy(false);
    setMessage(error ? 'Không cập nhật được. Hãy kiểm tra quyền quản trị.' : 'Đã cập nhật.'); refresh();
  }
  async function closeReport(id, status) {
    const {error} = await supabase.from('reports').update({status}).eq('id',id);
    setMessage(error ? 'Không cập nhật được báo cáo.' : 'Đã xử lý báo cáo.'); refresh();
  }

  if (!isConfigured) return <div className="admin-page"><div className="admin-panel"><ShieldCheck/><h1>Quản trị Confession Box</h1><p>Hãy cấu hình Supabase trong file .env trước.</p><a href="/">← Về trang chủ</a></div></div>;
  if (!session) return <div className="admin-page"><form className="admin-panel" onSubmit={login}><div className="admin-logo"><ShieldCheck/></div><div className="eyebrow">KHU VỰC QUẢN TRỊ</div><h1>Đăng nhập</h1><p>Chỉ tài khoản được cấp quyền quản trị mới có thể truy cập.</p><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Mật khẩu<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{message && <div className="admin-message">{message}</div>}<button className="button button-primary" disabled={busy}><LogIn size={16}/> Đăng nhập</button><a href="/">← Về trang chủ</a></form></div>;
  return <div className="admin-page"><div className="admin-wrap"><header className="admin-header"><div><div className="eyebrow">CONFESSION BOX / ADMIN</div><h1>Bảng điều khiển</h1></div><button className="button button-secondary" onClick={()=>supabase.auth.signOut()}><LogOut size={15}/> Đăng xuất</button></header>{message && <div className="admin-message">{message}</div>}<div className="admin-tabs"><button className={tab==='confessions'?'active':''} onClick={()=>setTab('confessions')}>Confession ({items.filter(x=>x.status==='pending').length} chờ duyệt)</button><button className={tab==='comments'?'active':''} onClick={()=>setTab('comments')}>Bình luận ({comments.length})</button><button className={tab==='reports'?'active':''} onClick={()=>setTab('reports')}>Báo cáo ({reports.length})</button><button onClick={refresh}><RefreshCw size={14}/> Làm mới</button></div>
  {tab==='confessions' && <div className="admin-list">{items.map(x=><article className="admin-item" key={x.id}><div className="admin-item-meta"><span>{x.category}</span><span className={'status '+x.status}>{x.status}</span><time>{new Date(x.created_at).toLocaleString('vi-VN')}</time></div><p>{x.content}</p><div className="admin-item-actions">{x.status!=='approved' && <button onClick={()=>updateStatus('confessions',x.id,'approved')}><Check size={14}/> Duyệt</button>}{x.status!=='rejected' && <button onClick={()=>updateStatus('confessions',x.id,'rejected')}><X size={14}/> Từ chối</button>}{x.status==='approved' && <button onClick={()=>updateStatus('confessions',x.id,'hidden')}>Ẩn bài</button>}</div></article>)}</div>}
  {tab==='comments' && <div className="admin-list">{comments.map(x=><article className="admin-item" key={x.id}><div className="admin-item-meta"><span><MessageSquare size={13}/> Bình luận chờ duyệt</span><time>{new Date(x.created_at).toLocaleString('vi-VN')}</time></div><p>{x.content}</p><small>Trên bài: {x.confessions?.content}</small><div className="admin-item-actions"><button onClick={()=>updateStatus('comments',x.id,'approved')}><Check size={14}/> Duyệt</button><button onClick={()=>updateStatus('comments',x.id,'rejected')}><X size={14}/> Từ chối</button></div></article>)}</div>}
  {tab==='reports' && <div className="admin-list">{reports.map(x=><article className="admin-item" key={x.id}><div className="admin-item-meta"><span><Flag size={13}/> {x.reason}</span><time>{new Date(x.created_at).toLocaleString('vi-VN')}</time></div><p>{x.confessions?.content || 'Bài viết không còn tồn tại.'}</p><div className="admin-item-actions"><button onClick={()=>updateStatus('confessions',x.confession_id,'hidden')}>Ẩn bài viết</button><button onClick={()=>closeReport(x.id,'reviewed')}><Check size={14}/> Đã xem xét</button><button onClick={()=>closeReport(x.id,'dismissed')}>Bỏ qua</button></div></article>)}</div>}
  <a className="admin-home" href="/">← Xem website</a></div></div>;
}
