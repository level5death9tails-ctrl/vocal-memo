from __future__ import annotations

from pathlib import Path

DEFAULT_MODEL_NAME = "gemini-3.1-flash-lite-preview"
BASE_DIR = Path(__file__).resolve().parents[1]
ICON_DIR = BASE_DIR / "icon"

ROLE_DEFINITIONS = [
    {
        "id": "pm",
        "label": "PM/司会",
        "short_label": "PM",
        "color": "#3B82F6",
        "icon": "PM",
        "icon_path": str(ICON_DIR / "01.jpg"),
    },
    {
        "id": "visionary",
        "label": "ビジョナリー",
        "short_label": "VI",
        "color": "#F97316",
        "icon": "VI",
        "icon_path": str(ICON_DIR / "02.jpg"),
    },
    {
        "id": "critical_thinker",
        "label": "クリティカル思考",
        "short_label": "CT",
        "color": "#EF4444",
        "icon": "CT",
        "icon_path": str(ICON_DIR / "03.jpg"),
    },
    {
        "id": "user_advocate",
        "label": "ユーザー代弁者",
        "short_label": "UA",
        "color": "#10B981",
        "icon": "UA",
        "icon_path": str(ICON_DIR / "04.jpg"),
    },
    {
        "id": "implementation_planner",
        "label": "実装プランナー",
        "short_label": "IP",
        "color": "#8B5CF6",
        "icon": "IP",
        "icon_path": str(ICON_DIR / "05.jpg"),
    },
    {
        "id": "researcher",
        "label": "リサーチャー",
        "short_label": "RS",
        "color": "#06B6D4",
        "icon": "RS",
        "icon_path": str(ICON_DIR / "06.jpg"),
    },
]
