import React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { supabase, isConfigured } from './supabase';
import { Send, Search, Heart, MessageCircle, ShieldAlert, Sparkles, Plus, X, LockKeyhole, RefreshCw, CheckCircle2, Menu } from 'lucide-react';
import Admin from './Admin.jsx';

const categories = ['Tất cả', 'Tình yêu', 'Học tập', 'Gia đình', 'Bạn bè', 'Cuộc sống', 'Khác'];
const reactions = [{ key: 'heart', icon: '💜', label: 'Đồng cảm' }, { key: 'hug', icon: '🫂', label: 'Ôm một cái' }, { key: 'spark', icon: '✨', label: 'Gửi năng lượng' }];
const demoPosts = [
  { id: 'demo-1', category: 'Tình yêu', content: 'Có những người mình chỉ mới gặp một thời gian ngắn, nhưng lại khiến một ngày bình thường trở nên đáng nhớ hơn rất nhiều.', created_at: new Date(Date.now() - 1000 * 60 * 28).toISOString(), reactions_count: 24, comments_count: 3 },
  { id: 'demo-2', category: 'Học tập', content: 'Đôi khi mình cảm thấy mọi người xung quanh đều đang tiến lên, còn mình thì cứ loay hoay mãi. Mong là mình sẽ tìm được nhịp độ của riêng mình.', created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(), reactions_count: 17, comments_count: 5 },
  { id: 'demo-3', category: 'Cuộc sống', content: 'Nếu hôm nay bạn chưa làm được điều gì lớn lao thì cũng không sao. Nghỉ một chút rồi tiếp tục nhé.', created_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(), reactions_count: 41, comments_count: 8 },
];

function timeAgo(value) {
  const mins = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (mins < 60) return `${mins} phút trước`;
  if (mins < 1440) return `${Math.floor(mins / 60)} giờ trước`;
  return `${Math.floor(mins / 1440)} ngày trước`;
}

export default function App() {
  if (window.location.pathname === '/admin') return <Admin />;
  const [posts, setPosts] = useState([]);
  const [category, setCategory] = useState('Tất cả');
  const [query, setQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [content, setContent] = useState('');
  const [postCategory, setPostCategory] = useState('Cuộc sống');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const [onlineCount, setOnlineCount] = useState(128);
  const [reporting, setReporting] = useState(null);
  const [reportReason, setReportReason] = useState('Nội dung không phù hợp');
  const [reactionMap, setReactionMap] = useState({});
  const [commentsFor, setCommentsFor] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentText, setCommentText] = useState('');

  async function loadPosts() {
    if (!isConfigured) { setPosts(demoPosts); return; }
    const { data, error } = await supabase.from('confessions').select('id, category, content, created_at, reactions_count, comments_count').eq('status', 'approved').order('created_at', { ascending: false }).limit(50);
    if (error) { setNotice('Không tải được bảng tin. Hãy kiểm tra cấu hình Supabase.'); setPosts([]); return; }
    setPosts(data || []);
  }
  useEffect(() => { loadPosts(); }, []);
  useEffect(() => {
    if (!commentsFor || !isConfigured) { setCommentsList([]); return; }
    supabase.from('comments').select('id, content, created_at').eq('confession_id', commentsFor).eq('status', 'approved').order('created_at', { ascending: true }).then(({data}) => setCommentsList(data || []));
  }, [commentsFor]);

  const visiblePosts = useMemo(() => posts.filter(p => (category === 'Tất cả' || p.category === category) && p.content.toLowerCase().includes(query.toLowerCase())), [posts, category, query]);

  async function submitConfession(e) {
    e.preventDefault();
    const text = content.trim();
    if (text.length < 10) { setNotice('Confession cần ít nhất 10 ký tự nhé.'); return; }
    if (text.length > 1200) { setNotice('Confession tối đa 1.200 ký tự.'); return; }
    if (!isConfigured) { setNotice('Bản xem trước chưa kết nối Supabase. Hãy cấu hình backend theo README để gửi bài thật.'); return; }
    setSending(true); setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('submit-confession', { body: { content: text, category: postCategory } });
      if (error) throw error;
      setContent(''); setComposerOpen(false); setNotice(data?.message || 'Đã gửi! Confession đang chờ kiểm duyệt.');
    } catch (err) { setNotice(err.message || 'Có lỗi khi gửi confession.'); }
    finally { setSending(false); }
  }

  async function reactTo(post, key) {
    if (!isConfigured || String(post.id).startsWith('demo-')) {
      setReactionMap(m => ({ ...m, [post.id]: { ...(m[post.id] || {}), [key]: !(m[post.id]?.[key]) } }));
      return;
    }
    const current = reactionMap[post.id]?.[key];
    setReactionMap(m => ({ ...m, [post.id]: { ...(m[post.id] || {}), [key]: !current } }));
    const visitorKey = localStorage.getItem('cb_visitor_key') || (() => { const v = crypto.randomUUID(); localStorage.setItem('cb_visitor_key', v); return v; })();
    const { error } = await supabase.rpc('toggle_reaction', { p_confession_id: post.id, p_kind: key, p_visitor_key: visitorKey });
    if (error) setNotice('Chưa thể ghi nhận cảm xúc.');
    else loadPosts();
  }

  async function sendReport(e) {
    e.preventDefault();
    if (!isConfigured) { setNotice('Cần kết nối Supabase để gửi báo cáo.'); setReporting(null); return; }
    const { error } = await supabase.functions.invoke('submit-report', { body: { confession_id: reporting, reason: reportReason } });
    setNotice(error ? 'Không gửi được báo cáo.' : 'Cảm ơn bạn. Báo cáo đã được gửi tới quản trị viên.'); setReporting(null);
  }

  async function sendComment(e) {
    e.preventDefault();
    if (!isConfigured || !commentsFor || commentText.trim().length < 2) return;
    const { error } = await supabase.from('comments').insert({ confession_id: commentsFor, content: commentText.trim() });
    if (error) setNotice('Bình luận chưa gửi được.'); else { setNotice('Bình luận đã được gửi và đang chờ duyệt.'); setCommentText(''); setCommentsFor(null); }
  }

  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar"><a className="brand" href="#top"><span className="brand-mark"><Sparkles size={19}/></span><span>confession<span className="brand-accent">.box</span></span></a><nav><a className="nav-active" href="#feed">Bảng tin</a><a href="#about">Giới thiệu</a></nav><div className="top-actions"><span className="online"><i/> {onlineCount} đang ghé thăm</span><button className="icon-button mobile-menu" aria-label="Menu"><Menu size={19}/></button><button className="button button-primary button-small" onClick={() => setComposerOpen(true)}><Plus size={16}/> Viết confession</button></div></header>
    <main id="top">
      <section className="hero"><div className="hero-copy"><div className="eyebrow"><span/> KHÔNG GIAN ẨN DANH CỦA BẠN</div><h1>Có những điều,<br/> <span>chỉ muốn nói ra.</span></h1><p>Một góc nhỏ để bạn gửi gắm suy nghĩ, kể câu chuyện của mình và lắng nghe những người xa lạ — không cần tiết lộ danh tính.</p><div className="hero-actions"><button className="button button-primary" onClick={() => setComposerOpen(true)}><Send size={17}/> Gửi lời tâm sự</button><a className="text-link" href="#feed">Khám phá bảng tin <span>↘</span></a></div><div className="hero-proof"><div className="avatar-stack"><b>♡</b><b>✦</b><b>☾</b><b>+</b></div><span><strong>Ẩn danh hoàn toàn</strong><br/>Bạn có thể là chính mình.</span></div></div><div className="hero-art"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="glow-core"><div className="quote-mark">“</div><div className="core-line"/><div className="core-caption">your words<br/>are safe here</div></div><div className="float-card card-top"><span className="mini-dot"/> một chút can đảm</div><div className="float-card card-bottom"><span>💜</span> Bạn không đơn độc đâu.</div><div className="sparkle s-one">✦</div><div className="sparkle s-two">✧</div></div></section>
      <section className="feed-section" id="feed"><div className="section-heading"><div><div className="eyebrow">LẮNG NGHE VÀ THẤU HIỂU</div><h2>Góc tâm sự <span>ẩn danh</span></h2><p>Những câu chuyện được chia sẻ từ cộng đồng.</p></div><div className="feed-count"><strong>{posts.length}</strong><span>lời tâm sự</span></div></div>
        <div className="toolbar"><div className="category-tabs">{categories.map(c => <button key={c} className={category === c ? 'tab active' : 'tab'} onClick={() => setCategory(c)}>{c}</button>)}</div><label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm kiếm tâm sự..."/></label></div>
        {!isConfigured && <div className="preview-banner"><Sparkles size={17}/><span><strong>Chế độ xem trước</strong> — đang hiển thị nội dung mẫu. Kết nối Supabase để bật gửi bài, bình luận và dữ liệu thật.</span></div>}
        {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Đóng"><X size={16}/></button></div>}
        <div className="post-list">{visiblePosts.map((post, index) => <article className="post-card" key={post.id}><div className="post-top"><span className="category-pill">{post.category}</span><span className="post-time">{timeAgo(post.created_at)}</span><button className="more-button" aria-label="Báo cáo" onClick={() => setReporting(post.id)}><ShieldAlert size={17}/></button></div><p className="post-content">{post.content}</p><div className="post-bottom"><div className="post-reactions">{reactions.map(r => <button key={r.key} className={reactionMap[post.id]?.[r.key] ? 'reaction selected' : 'reaction'} title={r.label} onClick={() => reactTo(post, r.key)}><span>{r.icon}</span>{r.key === 'heart' ? (post.reactions_count || 0) + (reactionMap[post.id]?.[r.key] ? 1 : 0) : ''}</button>)}</div><button className="comment-button" onClick={() => setCommentsFor(post.id)}><MessageCircle size={16}/> {post.comments_count || 0} bình luận</button></div></article>)}
        {visiblePosts.length === 0 && <div className="empty-state"><div>☾</div><h3>Chưa có lời tâm sự nào</h3><p>Hãy là người đầu tiên chia sẻ câu chuyện của mình.</p><button className="button button-secondary" onClick={() => setComposerOpen(true)}>Viết confession đầu tiên</button></div>}</div>
      </section>
      <section className="safety-strip" id="about"><div className="safety-icon"><LockKeyhole size={22}/></div><div><strong>Không gian này tôn trọng sự riêng tư.</strong><p>Bài viết được kiểm duyệt trước khi công khai. Đừng chia sẻ mật khẩu, địa chỉ hay thông tin nhận dạng cá nhân.</p></div><a href="#top">Tìm hiểu thêm ↗</a></section>
    </main><footer><a className="brand" href="#top"><span className="brand-mark"><Sparkles size={16}/></span><span>confession<span className="brand-accent">.box</span></span></a><span>Được tạo nên để lắng nghe. <b>© 2026</b></span></footer>

    {composerOpen && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setComposerOpen(false)}><form className="modal" onSubmit={submitConfession}><div className="modal-heading"><div><div className="eyebrow">GỬI ĐIỀU BẠN MUỐN NÓI</div><h2>Viết confession</h2></div><button type="button" className="icon-button" onClick={() => setComposerOpen(false)}><X size={19}/></button></div><p className="modal-subtitle">Không cần tài khoản. Không hiển thị tên người gửi.</p><label className="field-label">Chủ đề</label><select value={postCategory} onChange={e => setPostCategory(e.target.value)}>{categories.filter(c => c !== 'Tất cả').map(c => <option key={c}>{c}</option>)}</select><label className="field-label">Lời tâm sự của bạn</label><textarea autoFocus value={content} onChange={e => setContent(e.target.value)} maxLength={1200} placeholder="Hôm nay mình muốn kể rằng..."/><div className="form-foot"><span>{content.length}/1200 ký tự</span><span><LockKeyhole size={13}/> Đăng ẩn danh</span></div><div className="moderation-note"><ShieldAlert size={16}/> Bài viết sẽ được kiểm duyệt trước khi xuất hiện công khai.</div><button className="button button-primary submit-button" disabled={sending}>{sending ? <RefreshCw className="spin" size={17}/> : <Send size={17}/>} {sending ? 'Đang gửi...' : 'Gửi confession'}</button></form></div>}
    {reporting && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setReporting(null)}><form className="modal compact-modal" onSubmit={sendReport}><div className="modal-heading"><h2>Báo cáo nội dung</h2><button type="button" className="icon-button" onClick={() => setReporting(null)}><X size={19}/></button></div><p className="modal-subtitle">Chọn lý do để đội ngũ quản trị xem xét.</p><select value={reportReason} onChange={e => setReportReason(e.target.value)}>{['Nội dung không phù hợp','Bắt nạt hoặc công kích','Tiết lộ thông tin cá nhân','Spam hoặc quảng cáo','Nội dung khác'].map(x => <option key={x}>{x}</option>)}</select><button className="button button-primary submit-button">Gửi báo cáo</button></form></div>}
    {commentsFor && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setCommentsFor(null)}><form className="modal compact-modal" onSubmit={sendComment}><div className="modal-heading"><h2>Gửi bình luận</h2><button type="button" className="icon-button" onClick={() => setCommentsFor(null)}><X size={19}/></button></div><p className="modal-subtitle">Bình luận cũng sẽ được kiểm duyệt trước khi hiển thị.</p><div className="approved-comments">{commentsList.length ? commentsList.map(c => <div className="approved-comment" key={c.id}>{c.content}<small>{timeAgo(c.created_at)}</small></div>) : <div className="no-comments">Chưa có bình luận được duyệt.</div>}</div><textarea value={commentText} onChange={e => setCommentText(e.target.value)} maxLength={500} placeholder="Viết lời hồi đáp tử tế..."/><button className="button button-primary submit-button">Gửi bình luận</button></form></div>}
  </div>;
}
