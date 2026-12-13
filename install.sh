#!/usr/bin/env bash
# Gắn skill particle-explainer-video vào Claude Code (và Codex nếu có). Chạy lại bao nhiêu lần cũng được.
set -euo pipefail
SKILL=particle-explainer-video
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$HERE/skills/$SKILL"
[ -f "$SRC/SKILL.md" ] || { echo "LỖI: không thấy $SRC/SKILL.md, hãy clone lại repo" >&2; exit 1; }

echo "== 1/2 Kiểm tra công cụ"
missing=0
if command -v node >/dev/null && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
  echo "  Node $(node -v) OK"
else
  echo "  THIẾU Node 20 trở lên. Mac: brew install node"; missing=1
fi
for tool in ffmpeg ffprobe; do
  if command -v "$tool" >/dev/null; then echo "  $tool OK"
  else echo "  THIẾU $tool. Mac: brew install ffmpeg"; missing=1; fi
done
if command -v uv >/dev/null || python3 -c 'import edge_tts' 2>/dev/null; then echo "  giọng miễn phí Edge OK"
else echo "  LƯU Ý: muốn dùng giọng miễn phí Edge thì cài thêm uv. Mac: brew install uv"; fi
[ "$missing" = 0 ] || { echo "Cài phần còn thiếu rồi chạy lại: bash $HERE/install.sh" >&2; exit 1; }

echo "== 2/2 Gắn skill"
targets=("$HOME/.claude/skills")
[ -d "$HOME/.codex" ] && targets+=("$HOME/.codex/skills")
stamp="$(date +%Y%m%d-%H%M%S)"
for t in "${targets[@]}"; do
  mkdir -p "$t"
  link="$t/$SKILL"
  if [ -L "$link" ] && [ "$(readlink "$link")" = "$SRC" ]; then echo "  $link (đã có)"; continue; fi
  if [ -e "$link" ] || [ -L "$link" ]; then
    # Cất bản cũ ra ngoài thư mục skills, để không bị nạp thành 2 skill trùng tên.
    bk="$HOME/.$SKILL-backup/$stamp/$(basename "$(dirname "$t")")"
    mkdir -p "$bk"; mv "$link" "$bk/"; echo "  bản cũ cất ở $bk/$SKILL"
  fi
  ln -s "$SRC" "$link"; echo "  $link -> $SRC"
done
echo "XONG. Mở phiên Claude Code MỚI rồi nói: làm video giải thích kiểu particle về <chủ đề>"
