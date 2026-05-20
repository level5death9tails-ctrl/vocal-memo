from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Literal, Optional
from uuid import uuid4

from pydantic import BaseModel, Field


class PMDecision(BaseModel):
    summary: str = Field(default="")
    reason: str = Field(default="")
    next_speaker_id: Optional[str] = Field(default=None)
    next_instruction: str = Field(default="")
    should_end: bool = Field(default=False)
    trigger_token: Optional[str] = Field(default=None)
    final_synthesis: str = Field(default="")


class FollowupDecision(BaseModel):
    pm_reply: str = Field(default="")
    next_speaker_id: Optional[str] = Field(default=None)
    next_instruction: str = Field(default="")
    final_note: str = Field(default="")


@dataclass(slots=True)
class RoleProfile:
    id: str
    label: str
    short_label: str
    icon: str
    icon_path: str = ""
    color: str = ""
    description: str = ""


@dataclass(slots=True)
class ChatMessage:
    id: str = field(default_factory=lambda: str(uuid4()))
    role_id: str = ""
    speaker_label: str = ""
    icon: str = ""
    color: str = ""
    content: str = ""
    turn_index: int = 0
    source: Literal["agent", "human", "system"] = "agent"
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    metadata: dict = field(default_factory=dict)


@dataclass(slots=True)
class DiscussionResult:
    finished: bool
    finish_reason: str
    messages: list[ChatMessage]
    turn_count: int
    final_summary: str = ""
