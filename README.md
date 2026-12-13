# Skill làm video giải thích hạt 3D (Particle Explainer)

Skill cho **Claude Code** làm video dọc 9:16 giải thích một chủ đề bất kỳ: vật thể 3D ghép từ hàng chục nghìn hạt sáng, phụ đề tiếng Việt chạy theo giọng đọc, từ khoá màu cam. Bạn chỉ cần nói chủ đề, Claude viết kịch bản, thu giọng đọc, dựng cảnh và xuất file MP4.

<p align="center"><img src="docs/demo.gif" width="270" alt="Video mẫu"></p>

Xem bản có tiếng: [docs/demo.mp4](docs/demo.mp4) (19 giây, giọng miễn phí).

![Một số cảnh có sẵn](docs/canh-mau.jpg)

**Không cần biết code, và không bắt buộc có API key.** Bạn chọn một trong ba giọng đọc:

| Giọng đọc | Chi phí | Cần gì |
|---|---|---|
| **Edge** | **Miễn phí** | Không cần tài khoản, không cần key. 2 giọng Việt: Nam Minh (nam), Hoài My (nữ). 2 giọng đa ngôn ngữ đọc được tiếng Việt: Brian (nam), Emma (nữ) |
| **Vbee** | Tính phí theo gói của bạn | `VBEE_APP_ID` và `VBEE_TOKEN` |
| **ElevenLabs** | Theo gói của bạn | `ELEVENLABS_API_KEY` |

> Edge dùng dịch vụ giọng đọc online của Microsoft qua thư viện không chính thức [edge-tts](https://github.com/rany2/edge-tts), nên có lúc bị gián đoạn. Nam Minh và Hoài My thỉnh thoảng quá tải, skill sẽ tự thử lại. Nếu vẫn kẹt, hãy bảo Claude đổi sang giọng Brian hoặc Emma: ổn định hơn, nhưng có thể hơi lơ lớ.

---

## Cài đặt

### Trước khi cài

- Có [**Claude Code**](https://claude.com/claude-code) chạy trên máy (terminal hoặc app desktop). Bản chat trên web hay điện thoại không dùng được theo cách này.
- Máy **Mac** là nơi skill đã được chạy thử. Linux và Windows (qua WSL) có thể chạy được nhưng chưa thử.
- Trên Mac, nếu chưa có [Homebrew](https://brew.sh) thì cài trước.

### Cách 1: dán 1 prompt (dễ nhất)

Mở Claude Code, dán **nguyên văn** đoạn này:

```text
Cài giúp mình skill làm video hạt 3D từ repo GitHub hocai-247/skill-particle-explainer-video.

1. Nếu chưa có thư mục ~/skill-particle-explainer-video thì chạy:
   git clone https://github.com/hocai-247/skill-particle-explainer-video.git ~/skill-particle-explainer-video
   Nếu có rồi thì chạy: git -C ~/skill-particle-explainer-video pull
2. Đọc file ~/skill-particle-explainer-video/install.sh trước, rồi chạy:
   bash ~/skill-particle-explainer-video/install.sh
   Nếu báo thiếu Node, ffmpeg hoặc uv thì cài giúp mình rồi chạy lại cho tới khi thấy "XONG".
3. Báo lại cho mình bằng tiếng Việt: skill đã gắn vào đâu, và nhắc mình mở phiên mới để dùng.
```

### Cách 2: tự gõ lệnh

```bash
brew install node ffmpeg uv
git clone https://github.com/hocai-247/skill-particle-explainer-video.git ~/skill-particle-explainer-video
bash ~/skill-particle-explainer-video/install.sh
```

`install.sh` chỉ kiểm tra công cụ rồi tạo một liên kết trong `~/.claude/skills` (và `~/.codex/skills` nếu máy có Codex). Nếu bạn đã có skill trùng tên, bản cũ được cất vào `~/.particle-explainer-video-backup/`.

---

## Cách dùng

Mở một **phiên Claude Code mới**, rồi nói tự nhiên:

- `làm video giải thích kiểu particle về blockchain, khoảng 60 giây`
- `làm video explainer hạt 3D: vì sao bầu trời màu xanh`
- `dựng video kiểu particle từ kịch bản này: ...`

Claude sẽ:

1. **Hỏi bạn chọn giọng đọc**: Vbee, ElevenLabs hay Edge miễn phí.
2. Tạo một thư mục dự án. Lần đầu cần tải thư viện và trình duyệt để render nên lâu hơn. Các video sau dùng lại thư mục này.
3. Viết kịch bản từng cảnh, mỗi cảnh một ý và một hình riêng.
4. Thu giọng đọc, chụp thử từng cảnh để kiểm tra.
5. Xuất `out/<tên-video>/<tên-video>.mp4`, 1080x1920, 30 hình/giây.

Trên Mac M1 Pro, mỗi giây video mất khoảng 4 đến 9 giây render, tức video 60 giây mất khoảng 4 đến 9 phút. Khi bạn sửa một cảnh, chỉ cảnh đó được render lại.

### Muốn chỉnh thì nói

- `đổi câu ở cảnh 3 thành ...`
- `cảnh cuối giữ lâu hơn 1 giây`
- `đổi sang giọng nữ Hoài My`
- `thêm nhạc nền, dùng file ~/Music/nen.mp3` (mặc định không có nhạc; hãy dùng nhạc bạn có quyền sử dụng)

### Điền key Vbee hoặc ElevenLabs

Dùng giọng Edge miễn phí thì bỏ qua phần này.

1. Trong thư mục dự án video, sao chép file `.env.example` thành `.env`.
2. Mở `.env` bằng trình soạn thảo và điền key của **dịch vụ bạn chọn**:

   ```
   VBEE_APP_ID=
   VBEE_TOKEN=
   ```

   hoặc

   ```
   ELEVENLABS_API_KEY=
   ```

3. Bảo Claude kiểm tra. Lệnh `npm run tts -- --status` chỉ báo có key hay chưa, không in key ra.

**Đừng dán key vào khung chat và đừng đưa file `.env` lên mạng.** File này đã nằm trong `.gitignore`.

---

## Có sẵn những gì

- **21 vật thể 3D**: đồng xu, ví, chìa khoá, hộp khoá, khiên, ngân hàng, sổ cái, cân, chuỗi khối, mắt xích, cuốc chim, máy chủ, chip, máy tính lượng tử, điện thoại, địa cầu, người ẩn danh, vân tay, kính lúp, đồng hồ cát, chồng xu.
- **10 kiểu cảnh**: vật thể, biến hình A thành B, biển hạt, mạng lưới, biểu đồ, khối xếp chồng, đường hầm, chữ lớn, con số chạy, dòng mã.
- Thêm được mô hình `.glb` của riêng bạn vào `public/models`.

Xem hình từng cảnh trong [component-catalog.md](skills/particle-explainer-video/references/component-catalog.md).

## Gặp lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| Claude không nhận ra skill | Mở phiên mới. Vẫn không được thì chạy lại `install.sh` |
| Giọng Edge báo lỗi | Cài `uv` (`brew install uv`), kiểm tra mạng, thử lại sau vài phút, hoặc đổi sang giọng Brian / Emma |
| ElevenLabs báo HTTP 401 | Key sai, hoặc key chưa được cấp quyền đọc danh sách giọng |
| Render chậm hoặc hết bộ nhớ | Đóng bớt ứng dụng, hoặc bảo Claude render với `--concurrency 2` |
| Đọc sai một từ | Bảo Claude viết từ đó theo cách phát âm ở `voice`, giữ chữ đúng ở `caption` |

Chi tiết hơn: [troubleshooting.md](skills/particle-explainer-video/references/troubleshooting.md).

## Cập nhật và gỡ cài

- **Cập nhật**: `git -C ~/skill-particle-explainer-video pull`. Dự án video đã tạo trước đó giữ nguyên bản cũ.
- **Gỡ cài**: xoá liên kết `~/.claude/skills/particle-explainer-video` (và trong `~/.codex/skills` nếu có), rồi xoá thư mục `~/skill-particle-explainer-video`.

## Bên trong repo

```
install.sh                                 gắn skill vào Claude Code
skills/particle-explainer-video/
  SKILL.md                                 hướng dẫn cho Claude
  references/                              hình từng cảnh, cách xử lý lỗi
  scripts/new-project.sh                   tạo dự án video mới
  template/                                dự án Remotion mẫu
docs/                                      video và hình minh hoạ
```

## Phần mềm bên thứ ba

- [Remotion](https://www.remotion.dev): miễn phí cho cá nhân và công ty nhỏ, công ty lớn hơn cần mua giấy phép. Xem [remotion.dev/license](https://www.remotion.dev/license).
- Font Barlow Condensed và JetBrains Mono: giấy phép SIL Open Font License, kèm trong `template/public/fonts`.
- Giọng đọc: theo điều khoản của Vbee, ElevenLabs hoặc Microsoft.
