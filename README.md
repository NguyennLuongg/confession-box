# Confession Box

Website chia sẻ confession ẩn danh với giao diện dark / purple. Frontend: React + Vite. Backend: Supabase Postgres, Auth, Row Level Security và Edge Functions.

## Trạng thái

- Đã có giao diện bảng tin, lọc chủ đề, tìm kiếm, form gửi confession, báo cáo, gửi bình luận và trang quản trị `/admin`.
- Bài gửi mới ở trạng thái `pending`; chỉ bài được quản trị viên duyệt mới hiển thị công khai.
- Người gửi không cần tài khoản. Không lưu tên, email hoặc tài khoản của người gửi trong bản ghi confession.
- Edge Function giới hạn tối đa 5 confession / IP / giờ (giới hạn cơ bản; cần bổ sung CAPTCHA/WAF trước khi mở công khai lớn).
- Chưa có Supabase project nào được liên kết trong gói này. Các thao tác backend chỉ hoạt động sau khi bạn tạo project và cấu hình các bước dưới đây.

## 1. Cài đặt trên Windows

Cài Node.js LTS từ https://nodejs.org/ rồi mở PowerShell tại thư mục `confession-box`:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Mở địa chỉ hiện trong terminal (thường là http://localhost:5173). Khi chưa cấu hình Supabase, website chạy ở chế độ xem trước với dữ liệu mẫu; không thể gửi dữ liệu thật.

## 2. Tạo backend Supabase

1. Tạo project tại https://supabase.com/dashboard.
2. Mở **SQL Editor**, chạy toàn bộ nội dung `supabase/migrations/0001_initial.sql`.
3. Vào **Project Settings → API** (hoặc Connect) và lấy Project URL cùng publishable/anon key.
4. Điền vào `.env`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Chỉ dùng publishable/anon key ở frontend. **Tuyệt đối không đặt service_role key trong `.env` có tiền tố `VITE_` hoặc trong mã frontend.**

## 3. Triển khai Edge Functions

Cài Supabase CLI theo hướng dẫn chính thức: https://supabase.com/docs/guides/cli. Trong thư mục dự án:

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT.supabase.co SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
supabase functions deploy submit-confession
supabase functions deploy submit-report
```

Service role key chỉ được lưu trong Supabase Function Secrets. Không gửi key này cho người khác và không đưa vào mã frontend.

## 4. Tạo tài khoản quản trị

1. Trong Supabase Dashboard → Authentication → Users, tạo user quản trị bằng email của bạn.
2. Sao chép UUID của user vừa tạo.
3. Trong SQL Editor chạy câu lệnh sau, thay UUID bằng ID thật:

```sql
insert into public.admin_users(user_id)
values ('PASTE_AUTH_USER_UUID_HERE');
```

4. Mở `https://địa-chỉ-website-của-bạn/admin` để đăng nhập. Chỉ user có UUID trong `admin_users` mới có quyền quản trị theo RLS.

## 5. Build kiểm tra

```powershell
npm run build
npm run preview
```

Sau khi điền Supabase URL/key, khởi động lại Vite. Thử gửi confession: phản hồi thành công phải báo bài đang chờ duyệt; bài không xuất hiện trên bảng tin cho tới khi admin duyệt.

## Lưu ý trước khi public

- Bật xác minh email chỉ dành cho tài khoản admin; người gửi confession không cần đăng ký.
- Cân nhắc CAPTCHA/Turnstile, CDN/WAF và giới hạn request chặt hơn trước khi có nhiều người dùng.
- Không khuyến khích đăng địa chỉ, số điện thoại, trường/lớp, mật khẩu hoặc thông tin nhận dạng cá nhân.
- Có quy trình tiếp nhận báo cáo và xử lý nội dung bắt nạt, đe dọa, tiết lộ thông tin riêng tư.
- Chưa bật tải ảnh/file trong phiên bản đầu để giảm nguy cơ lộ thông tin cá nhân và nội dung không an toàn.
