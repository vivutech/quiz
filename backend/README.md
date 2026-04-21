# sQUIZ SFB — Backend

## Biến môi trường

- Backend đọc biến môi trường từ file **`.env` ở thư mục gốc repo** (`../.env` khi chạy từ `backend/`).
- `DATABASE_URL` phải trỏ đúng PostgreSQL (xem `../env.example`).

## Lệnh (thường gọi từ root: `npm run dev` / `npm run setup`)

```bash
npm install
npx prisma generate
npm run prisma:setup   # generate + db push + apply legacy patch + seed
npm run start:dev
```

Swagger: `http://localhost:3000/api/docs`
