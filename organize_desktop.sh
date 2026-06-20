#!/bin/bash

# デスクトップのスクリーンショットと画面収録を日付フォルダに整理するスクリプト

DESKTOP="$HOME/Desktop"
TARGET_DIR="$DESKTOP/メディア整理"

mkdir -p "$TARGET_DIR"

moved=0
skipped=0

for file in "$DESKTOP"/*.png "$DESKTOP"/*.mov "$DESKTOP"/*.mp4; do
    [ -f "$file" ] || continue

    filename=$(basename "$file")

    # スクリーンショット: "スクリーンショット YYYY-MM-DD ..." または "Screenshot YYYY-MM-DD ..."
    # 画面収録: "画面収録 YYYY-MM-DD ..." または "Screen Recording YYYY-MM-DD ..."
    date_str=""

    if [[ "$filename" =~ ^(スクリーンショット|Screenshot)[[:space:]]([0-9]{4}-[0-9]{2}-[0-9]{2}) ]]; then
        date_str="${BASH_REMATCH[2]}"
        category="スクリーンショット"
    elif [[ "$filename" =~ ^(画面収録|Screen[[:space:]]Recording)[[:space:]]([0-9]{4}-[0-9]{2}-[0-9]{2}) ]]; then
        date_str="${BASH_REMATCH[2]}"
        category="画面収録"
    else
        ((skipped++))
        continue
    fi

    dest="$TARGET_DIR/$category/$date_str"
    mkdir -p "$dest"

    if mv "$file" "$dest/"; then
        echo "移動: $filename → $category/$date_str/"
        ((moved++))
    else
        echo "エラー: $filename の移動に失敗しました" >&2
    fi
done

echo ""
echo "完了: ${moved} ファイル移動, ${skipped} ファイルスキップ"
echo "整理先: $TARGET_DIR"
