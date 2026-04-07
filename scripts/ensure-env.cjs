const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const envPath = path.join(root, '.env');
const examplePath = path.join(root, 'env.example');

if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
  fs.copyFileSync(examplePath, envPath);
  // eslint-disable-next-line no-console
  console.warn('[squiz-sfb] Đã tạo .env từ env.example — chỉnh mật khẩu / secret trước production.');
}
