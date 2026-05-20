from __future__ import annotations

import json
import re
from collections import deque
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Optional
from urllib.error import URLError
from urllib.parse import parse_qs, quote_plus, unquote, urlparse
from urllib.request import Request, urlopen

from google import genai
from google.genai import types
from pydantic import ValidationError

from .config import DEFAULT_MODEL_NAME, ROLE_DEFINITIONS
from .prompts import (
    STOP_TOKEN,
    build_agent_system_prompt,
    build_followup_pm_prompt,
    build_followup_role_prompt,
    build_pm_system_prompt,
)
from .schemas import ChatMessage, DiscussionResult, PMDecision, RoleProfile


ERROR_MARKERS = (
    "traceback",
    "exception",
    "error:",
    "invalid argument",
    "permission denied",
    "rate limit",
    "429",
    "503",
    "api key",
)
RESEARCH_SEARCH_LIMIT = 3


def normalize_text(text: str) -> str:
    text = re.sub(r"\s+", " ", text or "").strip().lower()
    return re.sub(r"[^\w\u3040-\u30ff\u4e00-\u9fff]+", "", text)


def contains_error_marker(text: str) -> bool:
    lowered = (text or "").lower()
    return any(marker in lowered for marker in ERROR_MARKERS)


def similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, a, b).ratio()


def clean_json_text(raw: str) -> str:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def strip_html(text: str) -> str:
    text = re.sub(r"<[^>]+>", "", text or "")
    return re.sub(r"\s+", " ", text).strip()


def normalize_ddg_url(url: str) -> str:
    parsed = urlparse(url)
    query = parse_qs(parsed.query)
    if "uddg" in query and query["uddg"]:
        return unquote(query["uddg"][0])
    return url


def truncate(text: str, limit: int = 220) -> str:
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


ROLE_SELF_PREFIXES: tuple[str, ...] = (
    "pm/司会",
    "pm",
    "司会",
    "ビジョナリー",
    "visionary",
    "クリティカル思考",
    "クリティカル",
    "critical thinker",
    "critical_thinker",
    "ユーザー代弁者",
    "user advocate",
    "user_advocate",
    "実装プランナー",
    "implementation planner",
    "implementation_planner",
    "リサーチャー",
    "researcher",
)


def strip_role_self_identification(role_id: str, content: str) -> str:
    """加工を一切せず、AIが返した生のテキストをそのまま返す"""
    return (content or "").strip()


def role_profiles() -> dict[str, RoleProfile]:
    descriptions = {
        "pm": "議論の進行管理、論点整理、終了判断を行う。",
        "visionary": "大胆なアイデアと新規性を出す。",
        "critical_thinker": "リスクと論理破綻を見抜く。",
        "user_advocate": "利用者視点と倫理を守る。",
        "implementation_planner": "実装可能性とコストを評価する。",
        "researcher": "事実確認とデータ不足を指摘する。",
    }
    profiles: dict[str, RoleProfile] = {}
    for item in ROLE_DEFINITIONS:
        profiles[item["id"]] = RoleProfile(
            id=item["id"],
            label=item["label"],
            short_label=item["short_label"],
            icon=item["icon"],
            icon_path=item.get("icon_path", ""),
            color=item["color"],
            description=descriptions.get(item["id"], ""),
        )
    return profiles


ROLE_PROFILES = role_profiles()


@dataclass(slots=True)
class DiscussionSession:
    api_key: str
    topic: str
    selected_role_ids: list[str]
    response_length: str = "普通"  # 💡 追加
    model_name: str = DEFAULT_MODEL_NAME
    max_turns: int = 30
    recent_message_window: int = 4
    temperature: float = 0.7
    max_output_tokens: int = 1200 # 💡 拡張
    research_search_limit: int = RESEARCH_SEARCH_LIMIT
    messages: list[ChatMessage] = field(default_factory=list)
    turn_count: int = 0
    finished: bool = False
    finish_reason: str = ""
    final_summary: str = ""
    _speaker_cycle_index: int = 0
    _pending_next_speaker_id: Optional[str] = field(default=None, init=False, repr=False)
    _pending_next_instruction: str = field(default="", init=False, repr=False)
    _recent_norms: deque[str] = field(init=False, repr=False)
    research_search_count: int = 0

    def __post_init__(self) -> None:
        if "pm" not in self.selected_role_ids:
            self.selected_role_ids = ["pm", *self.selected_role_ids]
        self.selected_role_ids = [role_id for role_id in self.selected_role_ids if role_id in ROLE_PROFILES]
        self._recent_norms = deque(maxlen=self.recent_message_window)

    @property
    def active_participants(self) -> list[RoleProfile]:
        return [ROLE_PROFILES[role_id] for role_id in self.selected_role_ids]

    @property
    def non_pm_participants(self) -> list[RoleProfile]:
        return [role for role in self.active_participants if role.id != "pm"]

    def _count_non_pm_turns_since_last_pm(self) -> int:
        count = 0
        for message in reversed(self.messages):
            if message.role_id == "pm":
                break
            if message.source == "agent" and message.role_id != "pm":
                count += 1
        return count

    def _client(self) -> genai.Client:
        return genai.Client(api_key=self.api_key)

    def _append_message(self, message: ChatMessage) -> None:
        self.messages.append(message)
        normalized = normalize_text(message.content)
        if normalized:
            self._recent_norms.append(normalized)

    def _mark_finished(self, reason: str, summary: str = "") -> DiscussionResult:
        self.finished = True
        self.finish_reason = reason
        self.final_summary = summary
        return DiscussionResult(
            finished=True,
            finish_reason=reason,
            messages=self.messages,
            turn_count=self.turn_count,
            final_summary=summary,
        )

    def _build_context(self, tail_count: int = 8) -> str:
        recent = self.messages[-tail_count:]
        lines = [f"テーマ: {self.topic}", "会話履歴:"]
        for msg in recent:
            lines.append(f"- {msg.speaker_label}: {msg.content}")
        return "\n".join(lines)

    def _pick_next_speaker_id(self, fallback_ids: list[str], pm_decision: Optional[PMDecision]) -> Optional[str]:
        if pm_decision and pm_decision.next_speaker_id in fallback_ids:
            return pm_decision.next_speaker_id
        if not fallback_ids:
            return None
        if self._speaker_cycle_index >= len(fallback_ids):
            self._speaker_cycle_index = 0
        speaker_id = fallback_ids[self._speaker_cycle_index]
        self._speaker_cycle_index = (self._speaker_cycle_index + 1) % len(fallback_ids)
        return speaker_id

    def _validate_turn_output(self, content: str, prior_norms: list[str]) -> Optional[str]:
        normalized = normalize_text(content)
        if not normalized:
            return "empty_output"
        if contains_error_marker(content):
            return "error_like_output"
        if prior_norms:
            last_norm = prior_norms[-1]
            if normalized == last_norm:
                return "duplicate_output"
            if similarity(normalized, last_norm) >= 0.97:
                return "near_duplicate_output"
        return None

    def _build_research_query(self, instruction: str = "") -> str:
        parts = [self.topic]
        if instruction:
            parts.append(instruction)
        for message in reversed(self.messages[-6:]):
            if message.role_id != "researcher" and message.content:
                parts.append(message.content)
                break
        query = re.sub(r"[^\w\u3040-\u30ff\u4e00-\u9fff\s]+", " ", " ".join(parts))
        query = re.sub(r"\s+", " ", query).strip()
        tokens = query.split()
        return " ".join(tokens[:12])

    def _web_search(self, query: str) -> list[dict[str, str]]:
        if not query:
            return []
        url = f"https://html.duckduckgo.com/html/?q={quote_plus(query)}"
        req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        try:
            with urlopen(req, timeout=10) as response:
                html_text = response.read().decode("utf-8", errors="ignore")
        except (URLError, TimeoutError, ValueError):
            return []

        results: list[dict[str, str]] = []
        link_pattern = re.compile(r'<a[^>]+class="result-link"[^>]+href="([^"]+)"[^>]*>(.*?)</a>', re.S)
        snippet_pattern = re.compile(r'<a[^>]+class="result-snippet"[^>]*>(.*?)</a>|<div[^>]+class="result-snippet"[^>]*>(.*?)</div>', re.S)
        for match in link_pattern.finditer(html_text):
            raw_url = normalize_ddg_url(match.group(1))
            title = strip_html(match.group(2))
            snippet_start = match.end()
            snippet_match = snippet_pattern.search(html_text, snippet_start)
            snippet = ""
            if snippet_match and snippet_match.start() - snippet_start < 900:
                snippet = strip_html(snippet_match.group(1) or snippet_match.group(2) or "")
            results.append({"title": title, "url": raw_url, "snippet": snippet})
            if len(results) >= 3:
                break
        return results

    def _format_search_notes(self, query: str, results: list[dict[str, str]]) -> str:
        lines = [f"検索語: {query}"]
        if not results:
            lines.append("検索結果: 取得できませんでした。")
            return "\n".join(lines)
        lines.append("検索結果:")
        for index, result in enumerate(results, start=1):
            title = truncate(result.get("title", ""), 80)
            snippet = truncate(result.get("snippet", ""), 140)
            url = result.get("url", "")
            lines.append(f"{index}. {title}")
            if snippet:
                lines.append(f"   - {snippet}")
            if url:
                lines.append(f"   - {url}")
        return "\n".join(lines)

    def _generate_agent_turn(self, role: RoleProfile, instruction: str = "") -> ChatMessage:
        client = self._client()

        # 💡 ボリューム設定に応じた命令文と上限トークン数を決定
        length_instr = ""
        token_limit = self.max_output_tokens
        if self.response_length == "短め":
            length_instr = "\n【制約】要点を300文字程度で簡潔に。専門用語を避け、中学生でもわかる易しい言葉を使ってください。"
            token_limit = 600
        elif self.response_length == "長め":
            length_instr = "\n【制約】2000文字程度を目安に詳しく。多角的な分析と具体的な根拠を豊富に交えてください。"
            token_limit = 4000
        else:
            length_instr = "\n【制約】800文字程度を目安に。論理的で丁寧な解説を心がけてください。"
            token_limit = 1200

        system_prompt = build_agent_system_prompt(
            role=role,
            topic=self.topic,
            participants=[p.label for p in self.active_participants],
        ) + length_instr 

        base_prompt = self._build_context()
        search_query = ""
        search_notes = ""
        search_results: list[dict[str, str]] = []
        if role.id == "researcher" and self.research_search_count < self.research_search_limit:
            search_query = self._build_research_query(instruction)
            self.research_search_count += 1
            search_results = self._web_search(search_query)
            search_notes = self._format_search_notes(search_query, search_results)
        elif role.id == "researcher" and self.research_search_count >= self.research_search_limit:
            search_notes = f"外部検索上限に達しました。これ以上は検索せず、既知情報だけで答える。上限: {self.research_search_limit} 回。"

        user_prompt = base_prompt
        if instruction:
            user_prompt += f"\n\nPMからの指示: {instruction}"
        if search_notes:
            user_prompt += f"\n\nリサーチメモ:\n{search_notes}"

        content = ""
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                response = client.models.generate_content(
                    model=self.model_name,
                    contents=user_prompt,
                    config=types.GenerateContentConfig(
                        system_instruction=system_prompt,
                        temperature=self.temperature,
                        max_output_tokens=token_limit, 
                    ),
                )
                content = strip_role_self_identification(role.id, (response.text or "").strip())
                if content:
                    break
            except Exception as exc:
                last_error = exc
                content = ""
            if attempt < 2:
                user_prompt = base_prompt + "\n\n前回の出力は空でした。必ず具体的に答えてください。"

        if not content:
            fallback_lines = {
                "visionary": "大胆案: 小さな実験で価値を見せる。低コストの試作を1つ走らせる。",
                "critical_thinker": "懸念: 前提が不足。失敗条件を3つ洗い出す。",
                "user_advocate": "懸念: 利用者の負担が不明。利用シーンで再確認する。",
                "implementation_planner": "懸念: 見積りが甘い。最小構成で段階導入する。",
                "researcher": "事実不足です。追加の調査で根拠を補強します。",
                "pm": "議論を続けます。次の論点を整理し、一段深く掘り下げます。",
            }
            content = fallback_lines.get(role.id, "追加の検討が必要です。代替案を検討します。")
            if last_error is not None:
                content += f"\n(補足: {type(last_error).__name__})"

        metadata = {}
        if search_query:
            metadata["search_query"] = search_query
            metadata["search_count"] = self.research_search_count
            metadata["search_results"] = search_results
            
        return ChatMessage(
            role_id=role.id,
            speaker_label=role.label,
            icon=role.icon,
            color=role.color,
            content=content,
            turn_index=self.turn_count + 1,
            source="agent",
            metadata=metadata,
        )

    def _generate_pm_decision(self) -> tuple[ChatMessage, PMDecision]:
        client = self._client()
        system_prompt = build_pm_system_prompt(
            topic=self.topic,
            participants=[p.label for p in self.active_participants],
        )
        user_prompt = self._build_context()
        response = client.models.generate_content(
            model=self.model_name,
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.3,
                max_output_tokens=512,
                response_mime_type="application/json",
                response_schema=PMDecision,
            ),
        )

        parsed: Optional[PMDecision] = None
        if getattr(response, "parsed", None) is not None:
            parsed = response.parsed
        else:
            raw = clean_json_text(response.text or "")
            try:
                parsed = PMDecision.model_validate_json(raw)
            except ValidationError:
                parsed = PMDecision.model_validate(json.loads(raw))

        if parsed is None:
            raise ValueError("PM decision could not be parsed.")

        content = (
            f"{parsed.summary}\n"
            f"次の役割: {parsed.next_speaker_id or '終了'}\n"
            f"判断: {parsed.reason}"
        )
        if parsed.should_end and parsed.trigger_token:
            content += f"\n{parsed.trigger_token}\n{parsed.final_synthesis}"

        pm_message = ChatMessage(
            role_id="pm",
            speaker_label="PM/司会",
            icon=ROLE_PROFILES["pm"].icon,
            color=ROLE_PROFILES["pm"].color,
            content=content.strip(),
            turn_index=self.turn_count + 1,
            source="agent",
            metadata={"decision": parsed.model_dump()},
        )
        return pm_message, parsed

    def _infer_followup_role_id(self, question: str) -> Optional[str]:
        text = normalize_text(question)
        if any(token in text for token in ("critical", "クリティカル", "論理", "リスク", "欠陥")):
            return "critical_thinker"
        if any(token in text for token in ("vision", "ビジョン", "アイデア", "発想")):
            return "visionary"
        if any(token in text for token in ("user", "ユーザー", "顧客", "利用者", "体験", "倫理")):
            return "user_advocate"
        if any(token in text for token in ("実装", "コスト", "技術", "工数", "保守", "開発")):
            return "implementation_planner"
        if any(token in text for token in ("research", "調査", "検索", "データ", "事実", "根拠")):
            return "researcher"
        return None

    def _generate_followup_text(self, role: RoleProfile, question: str, prompt: str) -> str:
        client = self._client()
        response = client.models.generate_content(
            model=self.model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=build_followup_role_prompt(
                    role=role,
                    topic=self.topic,
                    final_summary=self.final_summary,
                    question=question,
                ),
                temperature=0.5,
                max_output_tokens=self.max_output_tokens,
            ),
        )
        return strip_role_self_identification(role.id, (response.text or "").strip())

    def _generate_followup_pm_reply(self, question: str) -> str:
        client = self._client()
        response = client.models.generate_content(
            model=self.model_name,
            contents=question,
            config=types.GenerateContentConfig(
                system_instruction=build_followup_pm_prompt(
                    topic=self.topic,
                    final_summary=self.final_summary,
                    question=question,
                ),
                temperature=0.4,
                max_output_tokens=self.max_output_tokens,
            ),
        )
        return strip_role_self_identification("pm", (response.text or "").strip())

    def step(self) -> DiscussionResult:
        if self.finished:
            return DiscussionResult(
                finished=True,
                finish_reason=self.finish_reason,
                messages=self.messages,
                turn_count=self.turn_count,
                final_summary=self.final_summary,
            )

        if self.turn_count >= self.max_turns:
            return self._mark_finished("max_turns_reached")

        try:
            if not self.messages:
                pm_message, decision = self._generate_pm_decision()
                validation = self._validate_turn_output(pm_message.content, list(self._recent_norms))
                self.turn_count += 1
                self._append_message(pm_message)

                if validation:
                    return self._mark_finished(validation)
                if decision.should_end or (decision.trigger_token and decision.trigger_token in pm_message.content):
                    return self._mark_finished("pm_requested_shutdown", decision.final_synthesis)
                next_speaker_id = self._pick_next_speaker_id(
                    [role.id for role in self.non_pm_participants],
                    decision,
                )
                self._pending_next_speaker_id = next_speaker_id
                self._pending_next_instruction = decision.next_instruction.strip()
                if next_speaker_id is None:
                    return self._mark_finished("no_next_speaker", decision.final_synthesis)
                return DiscussionResult(
                    finished=False,
                    finish_reason="",
                    messages=self.messages,
                    turn_count=self.turn_count,
                    final_summary=self.final_summary,
                )

            next_speaker_id = self._pending_next_speaker_id
            if next_speaker_id is None:
                next_speaker_id = self._pick_next_speaker_id(
                    [role.id for role in self.non_pm_participants],
                    None,
                )
            if next_speaker_id is None:
                return self._mark_finished("no_next_speaker")

            role = ROLE_PROFILES[next_speaker_id]
            if role.id == "pm":
                pm_message, decision = self._generate_pm_decision()
                validation = self._validate_turn_output(pm_message.content, list(self._recent_norms))
                self.turn_count += 1
                self._append_message(pm_message)

                if validation:
                    return self._mark_finished(validation)
                if decision.should_end or (decision.trigger_token and decision.trigger_token in pm_message.content):
                    return self._mark_finished("pm_requested_shutdown", decision.final_synthesis)
                next_speaker_id = self._pick_next_speaker_id(
                    [role.id for role in self.non_pm_participants],
                    decision,
                )
                self._pending_next_speaker_id = next_speaker_id
                self._pending_next_instruction = decision.next_instruction.strip()
                if next_speaker_id is None:
                    return self._mark_finished("no_next_speaker", decision.final_synthesis)
                return DiscussionResult(
                    finished=False,
                    finish_reason="",
                    messages=self.messages,
                    turn_count=self.turn_count,
                    final_summary=self.final_summary,
                )

            agent_message = self._generate_agent_turn(role, self._pending_next_instruction)
            self._pending_next_instruction = ""
            validation = self._validate_turn_output(agent_message.content, list(self._recent_norms))
            self.turn_count += 1
            self._append_message(agent_message)
            if validation:
                return self._mark_finished(validation)
            if STOP_TOKEN in agent_message.content:
                return self._mark_finished("agent_emitted_stop_token")

            if self.turn_count >= self.max_turns:
                return self._mark_finished("max_turns_reached")


            if self._count_non_pm_turns_since_last_pm() >= max(1, len(self.non_pm_participants)):
                pm_message, decision = self._generate_pm_decision()
                validation = self._validate_turn_output(pm_message.content, list(self._recent_norms))
                self.turn_count += 1
                self._append_message(pm_message)

                if validation:
                    return self._mark_finished(validation)
                if decision.should_end or (decision.trigger_token and decision.trigger_token in pm_message.content):
                    return self._mark_finished("pm_requested_shutdown", decision.final_synthesis)

                next_speaker_id = self._pick_next_speaker_id(
                    [role.id for role in self.non_pm_participants],
                    decision,
                )
                self._pending_next_speaker_id = next_speaker_id
                self._pending_next_instruction = decision.next_instruction.strip()
                if next_speaker_id is None:
                    return self._mark_finished("no_next_speaker", decision.final_synthesis)
            else:
                self._pending_next_speaker_id = self._pick_next_speaker_id(
                    [role.id for role in self.non_pm_participants],
                    None,
                )
            return DiscussionResult(
                finished=False,
                finish_reason="",
                messages=self.messages,
                turn_count=self.turn_count,
                final_summary=self.final_summary,
            )
        except Exception as exc:
            return self._mark_finished(f"api_or_parse_error:{type(exc).__name__}")

    def follow_up(self, question: str) -> list[ChatMessage]:
        added: list[ChatMessage] = []
        human_message = ChatMessage(
            role_id="human",
            speaker_label="User",
            icon="U",
            color="#38BDF8",
            content=question.strip(),
            turn_index=len(self.messages) + 1,
            source="human",
        )
        self._append_message(human_message)
        added.append(human_message)

        pm_reply = strip_role_self_identification("pm", self._generate_followup_pm_reply(question))
        pm_message = ChatMessage(
            role_id="pm",
            speaker_label="PM/司会",
            icon=ROLE_PROFILES["pm"].icon,
            color=ROLE_PROFILES["pm"].color,
            content=pm_reply,
            turn_index=len(self.messages) + 1,
            source="agent",
            metadata={"followup": True},
        )
        self._append_message(pm_message)
        added.append(pm_message)

        role_id = self._infer_followup_role_id(question)
        if role_id and role_id in self.selected_role_ids and role_id != "pm":
            role = ROLE_PROFILES[role_id]
            role_reply = strip_role_self_identification(role.id, self._generate_followup_text(
                role=role,
                question=question,
                prompt=question,
            ))
            role_message = ChatMessage(
                role_id=role.id,
                speaker_label=role.label,
                icon=role.icon,
                color=role.color,
                content=role_reply,
                turn_index=len(self.messages) + 1,
                source="agent",
                metadata={"followup": True},
            )
            self._append_message(role_message)
            added.append(role_message)
        return added

    def run_to_completion(self) -> DiscussionResult:
        while not self.finished and self.turn_count < self.max_turns:
            result = self.step()
            if result.finished:
                return result
        if not self.finished:
            return self._mark_finished("max_turns_reached")
        return DiscussionResult(
            finished=self.finished,
            finish_reason=self.finish_reason,
            messages=self.messages,
            turn_count=self.turn_count,
            final_summary=self.final_summary,
        )

    def inject_human_message(self, content: str) -> ChatMessage:
        message = ChatMessage(
            role_id="human",
            speaker_label="Human",
            icon="H",
            color="#64748B",
            content=content.strip(),
            turn_index=len(self.messages) + 1,
            source="human",
        )
        self._append_message(message)
        return message

    def queue_human_intervention(self, content: str) -> ChatMessage:
        message = self.inject_human_message(content)
        self._pending_next_speaker_id = "pm"
        self._pending_next_instruction = (
            f"人間からの介入: {message.content}\n"
            "この指示を最優先で反映し、まずPMとして受け止めたうえで、必要なら次の役割を指名してください。"
        )
        return message









