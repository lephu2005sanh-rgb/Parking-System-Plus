# ParkSmart - Parking Building Management System

## Tài liệu
- [SRS - Báo cáo](https://1drv.ms/w/c/5ffe6974e09f3ca3/IQARB_j8dIlERKicw7XDQHj9AR2tZT2h37shuCf1qwtznK0?e=U7FHGn)
- [Doc AI Code](https://docs.google.com/document/d/1HMAsg3iuBezdkCwlWBz7DAs_BKnZ0ZiksKDJj9briPc/edit?usp=sharing)
- [Doc Tài Liệu BackEnd](https://docs.google.com/document/d/1WH845_wyM-CtCFZB1F7pU0RcGKqn3L9CPtMYm9ae-AM/edit?usp=sharing)

---

## Yêu cầu hệ thống

| Tool | Version |
|------|---------|
| Java JDK | 17+ |
| MySQL | 8.0 |
| Node.js | 18+ |
| npm | 9+ |

---

## Cách nhanh nhất: Docker (một lệnh, không cần cài MySQL/Java/Node)

Chỉ cần [Docker Desktop](https://www.docker.com/products/docker-desktop/) và Git:

```bash
git clone https://github.com/lephu2005sanh-rgb/Parking-System-Plus.git
cd Parking-System-Plus/Parking_Car_System
docker compose up -d
```

Lần đầu mất vài phút để tải image và build. Sau đó:

- Web: http://localhost:5173 (bản đồ 3D: http://localhost:5173/map3d). Sửa code frontend là trình duyệt tự cập nhật.
- API: http://localhost:8080/swagger-ui.html
- MySQL: `localhost:3307`, user `root`, mật khẩu `parksmart-dev` (chỉ là DB trong container)
- Đăng nhập bằng các tài khoản demo bên dưới (mật khẩu `Password123!`)

| Việc cần làm | Lệnh |
|---|---|
| Sửa code backend xong, chạy lại | `docker compose up -d --build backend` |
| Xem log | `docker compose logs -f backend` |
| Tắt | `docker compose down` |
| Xoá DB, nạp lại dữ liệu demo | `docker compose down -v` rồi `docker compose up -d` |
| Bật OCR biển số (image nặng) | `docker compose --profile ocr up -d` |

- **Dữ liệu demo** lấy từ `docker/mysql/init/01-parking_db.sql`. File này đã ẩn danh tài khoản thật và chỉ được nạp khi DB còn trống (lần đầu, hoặc sau `down -v`). Muốn cập nhật nó theo DB trên máy chính thì chạy `powershell -ExecutionPolicy Bypass -File scripts/docker-seed.ps1` rồi commit.
- **VNPay, gửi mail, OpenAI** không bắt buộc. Cần dùng thì copy `.env.example` thành `.env` và điền giá trị. File `.env` không được commit.
- **Chatbot** mặc định gọi Ollama chạy trên máy thật (`http://host.docker.internal:11434`).

---

## Setup thủ công (không dùng Docker)

### Bước 1: Tạo database MySQL

Mở MySQL Workbench hoặc terminal MySQL, chạy file schema:

```sql
source parking-backend/docs/parking_db_schema.sql
```

File này sẽ tự động:
- Tạo database `parking_db`
- Tạo tất cả bảng
- Seed dữ liệu mẫu (roles, users, building, slots, gates, pricing...)

**Tài khoản mặc định** (password: `Password123!`):

| Username | Role |
|----------|------|
| admin | ADMIN |
| manager | MANAGER |
| staff1 | STAFF |
| driver1 | DRIVER |
| driver2 | DRIVER |

> **Nếu DB đã tồn tại** và chỉ cần cập nhật cột mới, chạy thêm migration:
> ```sql
> USE parking_db;
> source parking-backend/docs/email-verification-migration.sql
> ```

### Bước 2: Chạy Backend

```bash
cd parking-backend
./mvnw spring-boot:run
```

Backend chạy tại `http://localhost:8080`

Swagger UI: `http://localhost:8080/swagger-ui.html`

**Bí mật của máy** (mật khẩu DB, JWT, VNPay, API key) **không nằm trong Git**. Tạo file riêng cho từng máy:

```bash
cd parking-backend/src/main/resources
copy application-local.example.yaml application-local.yaml   # rồi điền giá trị thật
```

`application.yaml` tự nạp `application-local.yaml` (đã có trong `.gitignore`). Khóa trong file trùng tên biến môi trường, nên trên server chỉ cần đặt biến môi trường cùng tên: `SPRING_DATASOURCE_PASSWORD`, `JWT_SECRET`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `OPENAI_API_KEY`, `MAIL_USERNAME` / `MAIL_PASSWORD` (bật gửi email OTP thật).

> Nếu không set MAIL_USERNAME, OTP sẽ in ra console log — vẫn test được.

### Bước 3: Chạy Frontend

```bash
cd parking-frontend
npm install
npm run dev
```

Frontend chạy tại `http://localhost:5173`

Frontend tự proxy `/api` → `http://localhost:8080` (cấu hình trong `vite.config.js`).

---

## Cấu trúc project

```
Parking-Building-Management-System/
├── parking-backend/          # Java Spring Boot (port 8080)
│   ├── docs/                 # SQL schema + migration
│   └── src/main/resources/
│       └── application.yaml  # Config (env var overrides)
├── parking-frontend/         # React + Vite (port 5173)
│   └── .env                  # VITE_API_URL, VITE_GOOGLE_CLIENT_ID
└── ocr-service/              # Python OCR (optional)
```

## Biến môi trường (tùy chọn)

Backend (`application.yaml` đọc từ env var, có default cho dev):

| Biến | Mặc định | Mô tả |
|------|----------|-------|
| `SPRING_DATASOURCE_URL` | `jdbc:mysql://localhost:3306/parking_db...` | JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | `root` | MySQL user |
| `SPRING_DATASOURCE_PASSWORD` | _(application-local.yaml)_ | MySQL password |
| `MAIL_USERNAME` | _(application-local.yaml)_ | Gmail để gửi OTP |
| `MAIL_PASSWORD` | _(application-local.yaml)_ | Gmail App Password |
| `JWT_SECRET` | _(application-local.yaml)_ | JWT signing key (bắt buộc) |
| `VNPAY_TMN_CODE` / `VNPAY_HASH_SECRET` | _(application-local.yaml)_ | VNPay sandbox |
| `GOOGLE_CLIENT_ID` | `1035279...` | Google OAuth |

Frontend (`.env`):

| Biến | Giá trị | Mô tả |
|------|---------|-------|
| `VITE_API_URL` | `/api/v1` | API base URL (proxy qua Vite) |
| `VITE_GOOGLE_CLIENT_ID` | `1035279...` | Google OAuth client |

---

## Lưu ý khi pull code mới

1. **Backend thay đổi entity** → kiểm tra xem có migration SQL mới trong `parking-backend/docs/` không, chạy nếu có
2. **Frontend thay đổi package** → chạy lại `npm install`
3. **JPA ddl-auto = none** → schema KHÔNG tự tạo, phải chạy SQL thủ công

---

## Làm việc trên nhiều máy

Repo GitHub là nơi đồng bộ duy nhất cho **code**. Những thứ sau **không** đi qua Git, phải tự chuyển:

| Thành phần | Cách chuyển |
|---|---|
| Database `parking_db` | Máy cũ: `powershell -ExecutionPolicy Bypass -File scripts/db-export.ps1` → chép file `.sql` trong `parking-backend/db-backups/` sang máy mới → `powershell -ExecutionPolicy Bypass -File scripts/db-import.ps1 <file.sql>` |
| Bí mật (`application-local.yaml`) | Chép qua kênh riêng (USB, trình quản lý mật khẩu), **không** gửi qua Git hay chat |
| Ảnh upload (`parking-backend/uploads/`) | Chép cả thư mục nếu cần ảnh avatar/xe đã upload |
| `node_modules`, `target`, `dist` | Tự sinh lại: `npm ci`, `./mvnw package` |

**Cài máy mới, cách nhanh:** cài Docker Desktop và Git → `git clone` → `docker compose up -d` (xem mục Docker ở đầu). Không cần chép DB hay file bí mật.

**Cài máy mới, cách thủ công:** cài JDK 17+, Node 18+, MySQL 8.0, Git → `git clone` → tạo `application-local.yaml` → nhập DB bằng `db-import.ps1` → chạy backend và frontend như trên → mở `http://localhost:5173/map3d` để kiểm tra.

**Mỗi phiên làm việc:** bắt đầu bằng `git pull`, kết thúc bằng `git add` + `git commit` + `git push`. Nếu hai máy làm cùng lúc, mỗi máy dùng một nhánh riêng (`feat/...`) rồi merge qua Pull Request, tránh sửa cùng một file.

Dữ liệu nguồn bản đồ 3D nằm ở `tools/map3d/`; các file SVG đã xuất có sẵn trong `parking-frontend/src/map3d/data/` nên không cần chạy lại tool.
