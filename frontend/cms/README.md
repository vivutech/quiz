# sQUIZ SFB — CMS (quản trị)

Next.js 14 (App Router) + Ant Design 5.

## Chạy

```bash
copy env.local.example .env.local
npm install
npm run dev
```

Mở [http://localhost:3001](http://localhost:3001) — đăng nhập tài khoản backend (vd: `admin@squiz.local` / `Admin@123`).

`NEXT_PUBLIC_API_URL` trỏ tới API NestJS (mặc định `http://localhost:3000/api`).

## Trang

- `/login` — đăng nhập
- `/dashboard` — tổng quan + trạng thái `/health`
- `/dashboard/categories` — CRUD danh mục
- `/dashboard/topics` — CRUD chủ đề
- `/dashboard/tags` — CRUD tag
- `/dashboard/questions` — CRUD câu hỏi (JSON phương án / đáp án)
