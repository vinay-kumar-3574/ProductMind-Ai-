"""
ProductMind AI — Shared LLM Service
Provides high-level, unified AI generation capabilities for all downstream
ProductMind AI agents (Feedback Intelligence, Prioritization, PRD, and PM Copilot).
"""

import logging
from typing import Any, AsyncIterator, Dict, List, Optional, Type, TypeVar, Union
from pydantic import BaseModel
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import (
    BaseMessage,
    HumanMessage,
    SystemMessage,
    AIMessage,
)

from app.ai.config import AISettings, ai_settings
from app.ai.exceptions import (
    AIServiceException,
    AIConfigurationException,
    AIProviderException,
    AIRateLimitException,
    AITimeoutException,
)
from app.ai.providers.base import BaseLLMProvider
from app.ai.providers import get_provider
from app.ai.schemas import ChatMessageInput

logger = logging.getLogger("productmind.ai.llm_service")
T = TypeVar("T", bound=BaseModel)


class LLMService:
    """
    Central, reusable AI service for ProductMind AI.
    Exposes unified text generation, message-based chat, and schema-enforced structured output.
    """

    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        settings: Optional[AISettings] = None,
    ):
        self.settings: AISettings = settings or ai_settings
        self.provider: BaseLLMProvider = provider or get_provider(self.settings)
        self._explicit_provider_injected: bool = provider is not None
        self._fallback_providers: Dict[str, BaseLLMProvider] = {}

    def _get_fallback_provider(self) -> Optional[BaseLLMProvider]:
        """
        Returns the alternate free-tier provider (Google <-> Groq only) when the primary
        provider hits a 429 rate limit and the alternate key is configured.
        """
        if self._explicit_provider_injected:
            return None
        current = self.provider_name
        alternate = "groq" if current == "google" else ("google" if current == "groq" else None)
        if not alternate or not self.settings.is_provider_configured(alternate):
            return None
        if alternate not in self._fallback_providers:
            alt_settings = self.settings.for_provider(alternate)
            self._fallback_providers[alternate] = get_provider(alt_settings)
        return self._fallback_providers[alternate]

    @staticmethod
    def _should_fallback(exc: Exception) -> bool:
        if isinstance(exc, (AIRateLimitException, AITimeoutException)):
            return True
        if isinstance(exc, AIProviderException):
            msg = str(exc).lower()
            return any(
                tok in msg
                for tok in ("503", "unavailable", "high demand", "overloaded", "temporarily")
            )
        return False

    @property
    def is_configured(self) -> bool:
        """Indicates if active provider has valid credentials."""
        return self.settings.is_configured

    @property
    def provider_name(self) -> str:
        """Name of active LLM provider."""
        return self.provider.provider_name

    @property
    def model_name(self) -> str:
        """Configured model identifier."""
        return self.provider.model_name

    def get_chat_model(self, **kwargs: Any) -> BaseChatModel:
        """
        Direct access to underlying LangChain BaseChatModel for custom chains or agent executors.
        """
        return self.provider.get_chat_model(**kwargs)

    async def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        **kwargs: Any,
    ) -> str:
        """
        Generates standard text from a user prompt and optional system instruction.
        """
        if not prompt or not prompt.strip():
            raise AIServiceException("Prompt cannot be empty.", provider=self.provider_name)

        messages: List[BaseMessage] = []
        if system_instruction and system_instruction.strip():
            messages.append(SystemMessage(content=system_instruction.strip()))
        messages.append(HumanMessage(content=prompt.strip()))

        try:
            return await self.provider.ainvoke_text(messages, **kwargs)
        except Exception as exc:
            if not self._should_fallback(exc):
                raise
            fallback = self._get_fallback_provider()
            if fallback is None:
                raise
            logger.warning(
                "Primary provider '%s' unavailable (%s) on generate_text; falling back to '%s' (%s).",
                self.provider_name,
                type(exc).__name__,
                fallback.provider_name,
                fallback.model_name,
            )
            return await fallback.ainvoke_text(messages, **kwargs)

    @staticmethod
    def _normalize_messages(
        messages: List[Union[BaseMessage, ChatMessageInput, Dict[str, str]]],
        provider_name: str,
    ) -> List[BaseMessage]:
        normalized_messages: List[BaseMessage] = []
        for msg in messages:
            if isinstance(msg, BaseMessage):
                normalized_messages.append(msg)
            elif isinstance(msg, ChatMessageInput):
                if msg.role == "system":
                    normalized_messages.append(SystemMessage(content=msg.content))
                elif msg.role == "assistant":
                    normalized_messages.append(AIMessage(content=msg.content))
                else:
                    normalized_messages.append(HumanMessage(content=msg.content))
            elif isinstance(msg, dict):
                role = msg.get("role", "user")
                content = msg.get("content", "")
                if role == "system":
                    normalized_messages.append(SystemMessage(content=content))
                elif role in ("assistant", "ai"):
                    normalized_messages.append(AIMessage(content=content))
                else:
                    normalized_messages.append(HumanMessage(content=content))
            else:
                raise AIServiceException(
                    f"Unsupported message type: {type(msg).__name__}",
                    provider=provider_name,
                )
        return normalized_messages

    async def generate_chat(
        self,
        messages: List[Union[BaseMessage, ChatMessageInput, Dict[str, str]]],
        **kwargs: Any,
    ) -> str:
        """
        Generates a text completion from a sequence of chat messages.
        Accepts LangChain BaseMessage instances, ChatMessageInput schemas, or raw dicts.
        """
        if not messages:
            raise AIServiceException("Message list cannot be empty.", provider=self.provider_name)

        normalized_messages = self._normalize_messages(messages, self.provider_name)

        try:
            return await self.provider.ainvoke_text(normalized_messages, **kwargs)
        except Exception as exc:
            if not self._should_fallback(exc):
                raise
            fallback = self._get_fallback_provider()
            if fallback is None:
                raise
            logger.warning(
                "Primary provider '%s' unavailable (%s) on generate_chat; falling back to '%s' (%s).",
                self.provider_name,
                type(exc).__name__,
                fallback.provider_name,
                fallback.model_name,
            )
            return await fallback.ainvoke_text(normalized_messages, **kwargs)

    async def stream_chat(
        self,
        messages: List[Union[BaseMessage, ChatMessageInput, Dict[str, str]]],
        **kwargs: Any,
    ) -> AsyncIterator[str]:
        """
        Streams chat text deltas from the active provider, falling back to the alternate
        free-tier provider on 429/503/timeout before any token is emitted.
        """
        if not messages:
            raise AIServiceException("Message list cannot be empty.", provider=self.provider_name)

        normalized_messages = self._normalize_messages(messages, self.provider_name)
        emitted_any = False
        try:
            async for delta in self.provider.astream_text(normalized_messages, **kwargs):
                if delta:
                    emitted_any = True
                    yield delta
        except Exception as exc:
            if emitted_any or not self._should_fallback(exc):
                raise
            fallback = self._get_fallback_provider()
            if fallback is None:
                raise
            logger.warning(
                "Primary provider '%s' unavailable (%s) on stream_chat; falling back to '%s' (%s).",
                self.provider_name,
                type(exc).__name__,
                fallback.provider_name,
                fallback.model_name,
            )
            async for delta in fallback.astream_text(normalized_messages, **kwargs):
                if delta:
                    yield delta

    async def generate_structured(
        self,
        schema: Optional[Type[T]] = None,
        prompt: Optional[str] = None,
        system_instruction: Optional[str] = None,
        messages: Optional[List[BaseMessage]] = None,
        response_schema: Optional[Type[T]] = None,
        **kwargs: Any,
    ) -> T:
        """
        Generates structured JSON output validated against a Pydantic model schema.
        Supports both:
        - prompt string with target schema and optional system_instruction
        - pre-formatted messages list with target schema / response_schema
        """
        target_schema = schema or response_schema
        if target_schema is None:
            raise AIServiceException("Target schema is required for structured generation.", provider=self.provider_name)

        if messages is not None:
            call_messages = list(messages)
        else:
            if not prompt or not prompt.strip():
                raise AIServiceException("Prompt cannot be empty.", provider=self.provider_name)

            call_messages = []
            if system_instruction and system_instruction.strip():
                call_messages.append(SystemMessage(content=system_instruction.strip()))
            call_messages.append(HumanMessage(content=prompt.strip()))

        try:
            return await self.provider.ainvoke_structured(target_schema, call_messages, **kwargs)
        except Exception as exc:
            if not self._should_fallback(exc):
                raise
            fallback = self._get_fallback_provider()
            if fallback is None:
                raise
            logger.warning(
                "Primary provider '%s' unavailable (%s) on generate_structured (%s); falling back to '%s' (%s).",
                self.provider_name,
                type(exc).__name__,
                target_schema.__name__,
                fallback.provider_name,
                fallback.model_name,
            )
            return await fallback.ainvoke_structured(target_schema, call_messages, **kwargs)


# Singleton LLM service cache (global + per-agent)
_global_llm_service: Optional[LLMService] = None
_agent_llm_services: Dict[str, LLMService] = {}


def get_llm_service(agent_name: Optional[str] = None) -> LLMService:
    """
    FastAPI dependency / factory returning the active LLMService singleton instance,
    optionally scoped to a specific agent's free-tier provider & model overrides.
    """
    global _global_llm_service
    if not agent_name:
        if _global_llm_service is None:
            _global_llm_service = LLMService()
        return _global_llm_service

    key = agent_name.strip().lower()
    if key not in _agent_llm_services:
        agent_settings = ai_settings.for_agent(key)
        _agent_llm_services[key] = LLMService(settings=agent_settings)
    return _agent_llm_services[key]


def get_agent_llm_service(agent_name: str):
    """
    Returns a zero-arg FastAPI Depends-compatible callable for an agent-scoped LLMService.
    """
    def _dependency() -> LLMService:
        return get_llm_service(agent_name)
    return _dependency


def create_llm_service(
    provider: Optional[BaseLLMProvider] = None,
    settings: Optional[AISettings] = None,
) -> LLMService:
    """
    Factory function creating an LLMService instance with explicit provider or settings.
    Useful for testing or specialized model configurations.
    """
    return LLMService(provider=provider, settings=settings)


