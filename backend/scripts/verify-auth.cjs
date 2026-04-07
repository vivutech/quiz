/**
 * Kiểm tra DATABASE_URL, kết nối Prisma, số user, thử bcrypt với mật khẩu seed.
 * Chạy từ thư mục backend: node scripts/verify-auth.cjs
 */
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  // Giống thứ tự ưu tiên Nest: file đầu (repo root) không bị file sau ghi đè biến đã có
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

loadEnv();

async function main() {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  const dbUrl = process.env.DATABASE_URL;
  console.log('DATABASE_URL:', dbUrl ? dbUrl.replace(/:[^:@]+@/, ':***@') : '(thiếu)');
  if (!dbUrl) {
    console.error('Thiếu DATABASE_URL — tạo .env ở repo root hoặc backend/ (xem env.example)');
    process.exit(1);
  }
  try {
    await prisma.$connect();
    const n = await prisma.user.count();
    console.log('Số user trong DB:', n);
    const admin = await prisma.user.findUnique({ where: { email: 'admin@squiz.local' } });
    if (!admin) {
      console.warn('Không có admin@squiz.local — chạy: npm run prisma:setup');
      process.exit(2);
    }
    console.log('Tìm thấy admin@squiz.local, status:', admin.status);
    if (!admin.passwordHash) {
      console.error('User thiếu password_hash');
      process.exit(3);
    }
    const ok = await bcrypt.compare('Admin@123', admin.passwordHash);
    console.log('bcrypt("Admin@123") khớp password_hash:', ok ? 'CÓ' : 'KHÔNG — chạy lại seed');
    if (!ok) process.exit(3);
    console.log('OK — POST /api/auth/login body: {"email":"admin@squiz.local","password":"Admin@123"}');
  } catch (e) {
    console.error('Lỗi DB:', e.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
