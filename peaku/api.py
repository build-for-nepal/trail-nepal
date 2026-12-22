import pickle
import logging
import random
import time

from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from src.chat_service import process_chat_message
from src.trivia.trivia_engine import (
    load_questions,
    get_available_categories,
    start_quiz,
    get_current_question,
    submit_answer,
    next_question,
    get_quiz_summary,
)

logger = logging.getLogger(__name__)

# Find the project directory.
BASE_DIR = Path(__file__).resolve().parent

# Load the chatbot knowledge base.
with open(BASE_DIR / "data" / "embedded_chunks.pkl", "rb") as file:
    chunks = pickle.load(file)

# Load trivia questions.
trivia_questions = load_questions()

# Store active quiz sessions in memory.
quiz_sessions: dict[str, dict] = {}

# Quiz sessions are removed after this many seconds without activity.
SESSION_TTL_SECONDS = 30 * 60


def prune_expired_sessions() -> None:
    """Delete quiz sessions that have been inactive for too long."""

    cutoff = time.time() - SESSION_TTL_SECONDS

    expired = [
        session_id
        for session_id, session in quiz_sessions.items()
        if session["_last_active"] < cutoff
    ]

    for session_id in expired:
        del quiz_sessions[session_id]


def get_session(session_id: str) -> dict | None:
    """Return an active session and refresh its last-activity time."""

    prune_expired_sessions()

    session = quiz_sessions.get(session_id)

    if session is not None:
        session["_last_active"] = time.time()

    return session


# How many questions come from each source in every quiz.
TREK_QUESTION_COUNT = 6
TOPIC_QUESTION_COUNT = 4

# Create the FastAPI application.
app = FastAPI(
    title="Peaku Chatbot API",
    description="API for the Trails Nepal trekking chatbot",
    version="1.0.0",
)

# Allow the Next.js frontend to communicate with this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
    "http://localhost:3000",
    "http://localhost:3001",],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- CHAT MODELS ----------------

class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(min_length=1)
    conversation_history: list[ChatMessage] = Field(default_factory=list)

    @field_validator("question")
    @classmethod
    def validate_question(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Question cannot be empty.")
        return value


# ---------------- TRIVIA MODELS ----------------

class StartQuizRequest(BaseModel):
    # The trek name tapped on the frontend card.
    category: str = Field(min_length=1)
    category_type: Literal["trek"] = "trek"


class SubmitAnswerRequest(BaseModel):
    session_id: str
    selected_option: str


class QuizSessionRequest(BaseModel):
    session_id: str


# ---------------- GENERAL ENDPOINTS ----------------

@app.get("/")
def home():
    return {
        "message": "Peaku Chatbot API is running!"
    }


# ---------------- CHAT ENDPOINT ----------------

@app.post("/chat")
def chat(request: ChatRequest):
    try:
        result = process_chat_message(
            request.question,
            chunks,
            [
                message.model_dump()
                for message in request.conversation_history
            ],
        )
        return result

    except Exception:
        logger.exception("Error while processing chat request")
        raise HTTPException(
            status_code=500,
            detail="Peaku is temporarily unable to answer. Please try again later.",
        )


# ---------------- TRIVIA ENDPOINTS ----------------

@app.get("/trivia/categories")
def trivia_categories():
    return get_available_categories(trivia_questions)


@app.post("/trivia/start")
def trivia_start(request: StartQuizRequest):
    # 6 random questions from the selected trek.
    trek_pool = [
        question
        for question in trivia_questions
        if question["category_type"] == "trek"
        and question["category"] == request.category
    ]

    # 4 random questions from all topics combined.
    topic_pool = [
        question
        for question in trivia_questions
        if question["category_type"] == "topic"
    ]

    if len(trek_pool) < TREK_QUESTION_COUNT:
        raise HTTPException(
            status_code=400,
            detail="Not enough questions for this trek.",
        )

    if len(topic_pool) < TOPIC_QUESTION_COUNT:
        raise HTTPException(
            status_code=400,
            detail="Not enough topic questions.",
        )

    selected_questions = (
        random.sample(trek_pool, TREK_QUESTION_COUNT)
        + random.sample(topic_pool, TOPIC_QUESTION_COUNT)
    )
    random.shuffle(selected_questions)

    try:
        # Pass the exact 10 questions, so the engine does not pick its own.
        session = start_quiz(
            questions=selected_questions,
            num_questions=len(selected_questions),
            category=None,
        )

        session_id = str(uuid4())
        quiz_sessions[session_id] = session
        session["_last_active"] = time.time()

        return {
            "session_id": session_id,
            "question": get_current_question(session),
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@app.post("/trivia/answer")
def trivia_answer(request: SubmitAnswerRequest):
    session = get_session(request.session_id)

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Quiz session not found.",
        )

    try:
        return submit_answer(
            session,
            request.selected_option,
        )

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@app.post("/trivia/next")
def trivia_next(request: QuizSessionRequest):
    session = get_session(request.session_id)

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Quiz session not found.",
        )

    try:
        question = next_question(session)

        if question is None:
            return {
                "completed": True,
                "question": None,
            }

        return {
            "completed": False,
            "question": question,
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@app.get("/trivia/summary/{session_id}")
def trivia_summary(session_id: str):
    session = get_session(session_id)

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Quiz session not found.",
        )

    try:
        return get_quiz_summary(session)

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    