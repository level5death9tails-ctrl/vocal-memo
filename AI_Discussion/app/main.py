from __future__ import annotations

import base64
import html
import sys
import time
import traceback
from pathlib import Path

import streamlit as st

if __package__ is None or __package__ == "":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import ROLE_DEFINITIONS
from app.orchestrator import DiscussionSession, ROLE_PROFILES

# ====== 初期設定 ======
st.set_page_config(page_title="Multi-Agent Debate", page_icon=":speech_balloon:", layout="wide")

ROLE_ORDER = [role for role in ROLE_DEFINITIONS]
DEFAULT_SELECTED_ROLE_IDS = [role["id"] for role in ROLE_DEFINITIONS]

def inject_css() -> None:
    css_code = """
        <style>
        .stApp { background-color: #313338; color: #dbdee1; }
        [data-testid="stSidebar"] { background-color: #2b2d31; }
        
        .block-container {
            padding-top: 4rem !important; 
            padding-bottom: 0rem !important;
            max-width: 100% !important;
        }
        footer {display: none !important;}
        header { background: transparent !important; }

        .sticky-header {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            background-color: #313338;
            z-index: 9999;
            padding: 15px 20px 15px 4rem;
            border-bottom: 1px solid #3f4147;
            font-weight: bold;
        }
        @media (min-width: 768px) {
            .sticky-header { padding-left: 22rem; }
        }

        .stTextInput input, .stTextArea textarea {
            background-color: #1e1f22 !important;
            color: #dbdee1 !important;
            border: none !important;
            border-radius: 8px !important;
        }
        .stButton>button, div[data-testid="stFormSubmitButton"]>button {
            background-color: #1e1f22 !important;
            color: #dbdee1 !important;
            border: 1px solid #3f4147 !important;
            border-radius: 4px !important;
        }

        [data-testid="stChatMessage"] { border-radius: 8px; }
        [data-testid="stChatMessage"]:hover { background-color: #2e3035; }
        </style>
    """
    st.markdown(css_code, unsafe_allow_html=True)

def init_state() -> None:
    defaults = {
        "discussion": None,
        "api_key": "",
        "topic": "",
        "selected_roles": DEFAULT_SELECTED_ROLE_IDS.copy(),
        "last_result": None,
        "response_length": "普通",
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value

def create_session(api_key: str, topic: str, selected_role_ids: list[str], response_length: str) -> DiscussionSession:
    # ✅ 修正後：末尾に response_length=response_length を追加しました
    return DiscussionSession(api_key=api_key.strip(), topic=topic.strip(), selected_role_ids=selected_role_ids, response_length=response_length)

def role_checkbox_label(role: dict) -> str:
    return f"{role['icon']} {role['label']}"

# ====== 描画・クリーニングロジック ======

def clean_display_content(content: str, label: str) -> str:
    import re
    if not content: return ""
    pattern = rf"^{re.escape(label)}[:：\-\=\s]+"
    if re.match(pattern, content):
        return re.sub(pattern, "", content).strip()
    return content

def draw_discussion_view(
    discussion: DiscussionSession,
    status_slot,
    thread_slot,
    summary_slot,
    progress_slot,
) -> None:
    with thread_slot:
        for message in discussion.messages:
            role = ROLE_PROFILES.get(message.role_id)
            label = message.speaker_label or message.role_id
            avatar = getattr(role, "icon_path", None) if role else None
            display_text = clean_display_content(message.content, label)
            
            with st.chat_message(name=message.role_id, avatar=avatar):
                st.markdown(f"**{label}** *(Turn {message.turn_index})*")
                st.write(display_text)

    if discussion.finished and discussion.final_summary:
        with summary_slot.container():
            st.markdown("<div style='margin-top: 100px;'></div>", unsafe_allow_html=True)
            st.markdown("---")
            st.markdown("### 📝 最終要約")
            st.write(discussion.final_summary)
            st.markdown("<div style='margin-bottom: 50px;'></div>", unsafe_allow_html=True)

# ====== アクション実行ロジック ======

def run_with_live_updates(
    discussion: DiscussionSession,
    status_slot,
    thread_slot,
    summary_slot,
    progress_slot,
    _unused=None, 
) -> None:
    last_result = st.session_state.get("last_result")
    while not discussion.finished and discussion.turn_count < discussion.max_turns:
        status_slot.info(f"回答を生成中... (Turn {discussion.turn_count + 1})")
        last_result = discussion.step()
        
        # 差分追加
        new_message = discussion.messages[-1]
        role = ROLE_PROFILES.get(new_message.role_id)
        label = new_message.speaker_label or new_message.role_id
        avatar = getattr(role, "icon_path", None) if role else None
        display_text = clean_display_content(new_message.content, label)
        
        with thread_slot:
            with st.chat_message(name=new_message.role_id, avatar=avatar):
                st.markdown(f"**{label}** *(Turn {new_message.turn_index})*")
                st.write(display_text)
        
        status_reason = discussion.finish_reason or "進行中"
        status_slot.success(f"ターン数: {discussion.turn_count} | 状態: {status_reason}")
        time.sleep(0.1)
        if last_result and last_result.finished: break
    st.session_state.last_result = last_result

def run_human_intervention(discussion, content, status_slot, thread_slot, summary_slot, progress_slot) -> None:
    text = content.strip()
    if not text: return
    try:
        status_slot.info("人間介入を反映中...")
        discussion.inject_human_message(text)
        discussion.step()
    except Exception as exc:
        st.error(f"人間介入に失敗: {exc}")

def run_followup_question(discussion, question, status_slot, thread_slot, summary_slot, progress_slot) -> None:
    if not question.strip(): return
    try:
        status_slot.info("回答を生成中...")
        discussion.follow_up(question.strip())
    except Exception as exc:
        st.error(f"質問応答に失敗: {exc}")

# ====== アプリ起動処理 ======
inject_css()
init_state()

# ====== サイドバー（設定メニュー） ======
with st.sidebar:
    st.title("🤖 討論設定")
    
    with st.container(border=True):
        with st.form("setup_form", border=False):
            api_key = st.text_input("Google APIキー", type="password", value=st.session_state.api_key)
            topic = st.text_area("議論テーマ", value=st.session_state.topic, height=100)
            
            response_length = st.radio(
                "回答のボリューム",
                ["短め", "普通", "長め"],
                index=["短め", "普通", "長め"].index(st.session_state.response_length),
                horizontal=True
            )

            st.caption("役割選択 (PMは必須)")
            for role in ROLE_ORDER:
                if role["id"] == "pm":
                    st.checkbox(role_checkbox_label(role), value=True, disabled=True, key="role_pm")
                else:
                    st.checkbox(role_checkbox_label(role), value=role["id"] in st.session_state.selected_roles, key=f"role_{role['id']}")
            
            submitted = st.form_submit_button("セッション開始", use_container_width=True)

        discussion = st.session_state.get("discussion")
        if submitted and api_key.strip() and topic.strip():
            st.session_state.api_key, st.session_state.topic = api_key.strip(), topic.strip()
            st.session_state.response_length = response_length
            st.session_state.selected_roles = [r["id"] for r in ROLE_ORDER if st.session_state.get(f"role_{r['id']}", True)]
            
            discussion = create_session(api_key, topic, st.session_state.selected_roles, response_length)
            st.session_state.discussion = discussion
            with st.spinner("最初の発言を生成中..."):
                st.session_state.last_result = discussion.step()

        step_clicked, run_clicked = False, False
        if discussion is not None:
            st.markdown("<div style='margin-top: -15px;'></div>", unsafe_allow_html=True)
            col_btn1, col_btn2 = st.columns(2)
            with col_btn1: step_clicked = st.button("一手進める", use_container_width=True, disabled=discussion.finished)
            with col_btn2: run_clicked = st.button("完了まで実行", use_container_width=True, disabled=discussion.finished)

    # 💡 status_slot をここ（枠の下）へ移動しました
    status_slot = st.empty()
    progress_slot = st.empty()

    if discussion:
        status_slot.success(f"ターン数: {discussion.turn_count} | 状態: {discussion.finish_reason or '進行中'}")

# ====== メイン画面（チャットスレッド） ======
if discussion is None:
    st.markdown("<h3 style='text-align: center; color: #80848e; margin-top: 200px;'>👈 セッションを開始してください</h3>", unsafe_allow_html=True)
else:
    st.markdown(f"<div class='sticky-header'># {html.escape(st.session_state.topic)}</div>", unsafe_allow_html=True)
    
    thread_slot = st.container()
    summary_slot = st.empty()
    human_text = st.chat_input("介入指示を入力...")

    live_updated = False

    if step_clicked and not discussion.finished:
        status_slot.info("回答を生成中...")
        st.session_state.last_result = discussion.step()
    elif run_clicked and not discussion.finished:
        draw_discussion_view(discussion, status_slot, thread_slot, summary_slot, progress_slot)
        run_with_live_updates(discussion, status_slot, thread_slot, summary_slot, progress_slot)
        live_updated = True 
    elif human_text:
        if not discussion.finished:
            run_human_intervention(discussion, human_text, status_slot, thread_slot, summary_slot, progress_slot)
        else:
            run_followup_question(discussion, human_text, status_slot, thread_slot, summary_slot, progress_slot)

    if discussion and not live_updated:
        draw_discussion_view(discussion, status_slot, thread_slot, summary_slot, progress_slot)