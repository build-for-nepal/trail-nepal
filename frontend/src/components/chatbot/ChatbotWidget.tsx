"use client";

import { useEffect, useRef, useState } from "react";
import { X, ArrowLeft, Check } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./TriviaAnimations.module.css";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type TriviaQuestion = {
  question_id: number;
  question_number: number;
  total_questions: number;
  category: string;
  question: string;
  options: Record<string, string>;
};

type TriviaCategories = {
  trek: string[];
  topic: string[];
};

type AnswerFeedback = {
  is_correct: boolean;
  selected_answer: string;
  correct_answer: string;
  correct_answer_text: string;
  explanation: string;
  current_score: number;
  question_number: number;
};

type QuizSummary = {
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  percentage: number;
};

// A wrong answer kept for the review list on the results screen.
type MissedItem = {
  id: number;
  category: string;
  question: string;
  options: Record<string, string>;
  selected: string;
  correct: string;
  explanation: string;
};

type LeaveAction = "back" | "close";

// Which launcher bubble is showing: "Hi!" first, then "How can I help you?", then nothing.
type GreetingStage = "hi" | "help" | "hidden";

// Server address. Set NEXT_PUBLIC_PEAKU_API_URL in .env.local to change it.
const API_URL = process.env.NEXT_PUBLIC_PEAKU_API_URL ?? "http://localhost:8000";

// Images stored in public/peaku/
const MASCOT_SRC = "/peaku/peaku.png";
const LAUNCHER_SRC = "/peaku/question.png";
const HEADER_SRC = "/peaku/header.png";
const TRIVIA_SRC = "/peaku/trivia.png";

// Soft outline and shadow so the image looks like a sticker.
const STICKER_FILTER =
  "drop-shadow(0 0 1px #ffffff) drop-shadow(0 0 1px #ffffff) drop-shadow(0 3px 4px rgba(0,0,0,0.25))";

// Correct answers: time to see the green tick before the next question.
// Wrong answers have no timer. The learner presses Next Question.
const CORRECT_ADVANCE_MS = 2000;

// Launcher bubble timing, in milliseconds from when the page loads.
const HI_SHOW_UNTIL_MS = 2500;
const HELP_SHOW_FROM_MS = 5000;
const HELP_SHOW_UNTIL_MS = 8000;

// The whole greeting sequence repeats after this many milliseconds.
const GREETING_REPEAT_MS = 30000;

// Motion for the whole widget. Every animation is short, and users who
// have reduced motion turned on in their system settings see almost none.
const MOTION_CSS = `
@keyframes pkPanelIn {
  from { opacity: 0; transform: translateY(14px) scale(0.96); }
  to   { opacity: 1; transform: none; }
}
@keyframes pkFadeUp {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: none; }
}
@keyframes pkPop {
  0%   { transform: scale(0.85); opacity: 0; }
  60%  { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); }
}
@keyframes pkExpand {
  from { opacity: 0; transform: translateY(-6px); }
  to   { opacity: 1; transform: none; }
}
@keyframes pkDot {
  0%, 80%, 100% { transform: translateY(0); opacity: 0.35; }
  40%           { transform: translateY(-4px); opacity: 1; }
}
@keyframes pkFloat {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-4px); }
}
@keyframes pkBob {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50%      { transform: translateY(-3px) rotate(-4deg); }
}
@keyframes pkShake {
  0%, 100% { transform: translateX(0); }
  25%      { transform: translateX(-3px); }
  75%      { transform: translateX(3px); }
}

.pk-panel-in { animation: pkPanelIn 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both; transform-origin: bottom right; }
.pk-fade-up  { animation: pkFadeUp 0.3s ease-out both; }
.pk-pop      { animation: pkPop 0.35s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.pk-expand   { animation: pkExpand 0.25s ease-out both; }
.pk-float    { animation: pkFloat 3.2s ease-in-out infinite; }
.pk-bob      { animation: pkBob 2.6s ease-in-out infinite; }
.pk-shake    { animation: pkShake 0.3s ease-in-out; }
.pk-dot      { display: inline-block; width: 6px; height: 6px; border-radius: 9999px; background: #8eb125; animation: pkDot 1.2s ease-in-out infinite; }
.pk-launcher:hover .pk-launcher-img { animation: pkShake 0.4s ease-in-out; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

// Loads an image and makes its near-white background transparent.
// Returns the cleaned image as a data URL, or the original path until it is ready.
function useTransparentImage(src: string) {
  const [url, setUrl] = useState(src);

  useEffect(() => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;

      const context = canvas.getContext("2d");

      if (!context) return;

      context.drawImage(image, 0, 0);

      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;

      // Make very light pixels fully transparent (the white background).
      for (let i = 0; i < pixels.length; i += 4) {
        const red = pixels[i];
        const green = pixels[i + 1];
        const blue = pixels[i + 2];

        if (red > 240 && green > 240 && blue > 240) {
          pixels[i + 3] = 0;
        }
      }

      context.putImageData(imageData, 0, 0);
      setUrl(canvas.toDataURL("image/png"));
    };

    image.src = src;
  }, [src]);

  return url;
}

const QUICK_ACTIONS = [
  {
    icon: "🏔️",
    title: "Explore Treks",
    subtitle: "Discover trekking routes",
    prompt: "Help me explore trekking routes in Nepal.",
  },
  {
    icon: "🩺",
    title: "Safety & Emergencies",
    subtitle: "Stay safe on the trail",
    prompt: "Tell me about trekking safety and emergencies.",
  },
  {
    icon: "🎒",
    title: "Packing Essentials",
    subtitle: "Prepare your gear",
    prompt: "Help me prepare a trekking packing checklist.",
  },
];

// Three dots that bounce while Peaku is replying.
function TypingDots() {
  return (
    <div className="pk-fade-up mr-auto flex items-center gap-1 rounded-xl rounded-tl-none bg-white p-3 shadow-sm">
      <span className="pk-dot" style={{ animationDelay: "0ms" }} />
      <span className="pk-dot" style={{ animationDelay: "150ms" }} />
      <span className="pk-dot" style={{ animationDelay: "300ms" }} />
    </div>
  );
}

// One card: icon tile, then title and subtitle grouped tightly together.
// The index staggers the entrance so cards appear one after another.
function HomeCard({
  icon,
  title,
  subtitle,
  onClick,
  index = 0,
}: {
  icon: string;
  title: string;
  subtitle: string;
  onClick: () => void;
  index?: number;
}) {
  return (
    <button
      onClick={onClick}
      style={{ animationDelay: `${index * 70}ms` }}
      className="pk-fade-up flex min-h-24 flex-col items-start gap-2 rounded-lg border border-gray-200 bg-white p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-primary hover:bg-green-50 hover:shadow-sm active:scale-[0.97]"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 text-lg">
        {icon}
      </span>

      <span className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold leading-tight text-gray-800">
          {title}
        </span>

        <span className="text-[11px] leading-tight text-gray-500">
          {subtitle}
        </span>
      </span>
    </button>
  );
}

export default function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>(
    []
  );
  const [isLoading, setIsLoading] = useState(false);

  // Launcher bubble: "Hi!" first, then "How can I help you?", then hidden.
  // The sequence repeats every GREETING_REPEAT_MS.
  const [greetingStage, setGreetingStage] = useState<GreetingStage>("hi");

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];

    const runGreetingSequence = () => {
      // Clear any leftover timers from the previous run.
      timers.forEach((timer) => clearTimeout(timer));

      setGreetingStage("hi");

      timers = [
        setTimeout(() => setGreetingStage("hidden"), HI_SHOW_UNTIL_MS),
        setTimeout(() => setGreetingStage("help"), HELP_SHOW_FROM_MS),
        setTimeout(() => setGreetingStage("hidden"), HELP_SHOW_UNTIL_MS),
      ];
    };

    runGreetingSequence();
    const repeat = setInterval(runGreetingSequence, GREETING_REPEAT_MS);

    return () => {
      clearInterval(repeat);
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  // Launcher image with its white background removed.
  const launcherSrc = useTransparentImage(LAUNCHER_SRC);

  // ---------------- TRIVIA STATE ----------------

  const [triviaPhase, setTriviaPhase] = useState<
    "closed" | "setup" | "quiz" | "result"
  >("closed");

  const [categories, setCategories] = useState<TriviaCategories>({
    trek: [],
    topic: [],
  });

  const [sessionId, setSessionId] = useState("");
  const [currentQuestion, setCurrentQuestion] =
    useState<TriviaQuestion | null>(null);
  const [selectedOption, setSelectedOption] = useState("");
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [summary, setSummary] = useState<QuizSummary | null>(null);
  const [triviaLoading, setTriviaLoading] = useState(false);
  const [triviaError, setTriviaError] = useState("");
  const [answerHistory, setAnswerHistory] = useState<boolean[]>([]);

  // Wrong answers collected for the review list, and whether it is showing.
  const [missed, setMissed] = useState<MissedItem[]>([]);
  const [showReview, setShowReview] = useState(false);

  // Asks for confirmation before leaving a quiz that is in progress.
  const [pendingLeave, setPendingLeave] = useState<LeaveAction | null>(null);

  // Scroll container for the body (chat messages or trivia screens).
  const bodyRef = useRef<HTMLDivElement>(null);

  // The selected wrong option with its explanation, scrolled into view.
  const expandedRef = useRef<HTMLSpanElement>(null);

  const correctCount = answerHistory.filter(Boolean).length;

  const quizInProgress = triviaPhase === "quiz" && !summary;

  // Reset scroll to top when the trivia screen, question, or review changes.
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [triviaPhase, summary, currentQuestion?.question_id, showReview]);

  // Keep the newest chat message in view.
  useEffect(() => {
    if (triviaPhase === "closed" && bodyRef.current) {
      bodyRef.current.scrollTo({
        top: bodyRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, isLoading, triviaPhase]);

  // After a wrong answer, bring the selected option with its explanation into view.
  useEffect(() => {
    if (
      triviaPhase === "quiz" &&
      feedback &&
      !feedback.is_correct &&
      expandedRef.current
    ) {
      expandedRef.current.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [feedback, triviaPhase]);

  // Move on automatically after a CORRECT answer only.
  // Wrong answers stay on screen until the learner presses Next Question.
  // Paused while the leave prompt is open.
  useEffect(() => {
    if (
      triviaPhase !== "quiz" ||
      !feedback ||
      !feedback.is_correct ||
      !isOpen ||
      pendingLeave
    ) {
      return;
    }

    const timer = setTimeout(() => {
      void goToNextQuestion();
    }, CORRECT_ADVANCE_MS);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback, triviaPhase, isOpen, pendingLeave]);

  // ---------------- CHAT FUNCTIONALITY ----------------

  // Sends any message text. Used by the input box and by the home cards.
  const sendMessage = async (text: string) => {
    const trimmedMessage = text.trim();

    if (!trimmedMessage || isLoading) return;

    setMessages((previousMessages) => [
      ...previousMessages,
      { role: "user", content: trimmedMessage },
    ]);

    setMessage("");
    setIsLoading(true);

    try {
      const response = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: trimmedMessage,
          conversation_history: conversationHistory,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Something went wrong.");
      }

      setMessages((previousMessages) => [
        ...previousMessages,
        { role: "assistant", content: data.answer },
      ]);

      setConversationHistory(data.conversation_history);
    } catch (error) {
      console.error("Chat error:", error);

      setMessages((previousMessages) => [
        ...previousMessages,
        {
          role: "assistant",
          content:
            "Sorry! I'm having trouble responding right now. Please try again.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Input box send button and Enter key.
  const handleSend = () => {
    void sendMessage(message);
  };

  // ---------------- TRIVIA FUNCTIONALITY ----------------

  // Clears all quiz state so the next quiz starts fresh.
  const resetQuizState = () => {
    setSessionId("");
    setCurrentQuestion(null);
    setSelectedOption("");
    setFeedback(null);
    setSummary(null);
    setAnswerHistory([]);
    setTriviaError("");
    setMissed([]);
    setShowReview(false);
  };

  // Load the list of treks from FastAPI.
  const openTrivia = async () => {
    setTriviaPhase("setup");
    setTriviaError("");
    setTriviaLoading(true);

    try {
      const response = await fetch(`${API_URL}/trivia/categories`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load treks.");
      }

      setCategories(data);
    } catch (error) {
      console.error("Trivia categories error:", error);
      setTriviaError("Could not load treks. Please try again.");
    } finally {
      setTriviaLoading(false);
    }
  };

  // Start a quiz for the trek the user tapped. Starts immediately.
  const startTrivia = async (trekName: string) => {
    if (triviaLoading) return;

    setTriviaLoading(true);
    resetQuizState();

    try {
      const response = await fetch(`${API_URL}/trivia/start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category: trekName,
          category_type: "trek",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not start the quiz.");
      }

      setSessionId(data.session_id);
      setCurrentQuestion(data.question);
      setTriviaPhase("quiz");
    } catch (error) {
      console.error("Start quiz error:", error);

      setTriviaError(
        error instanceof Error ? error.message : "Could not start the quiz."
      );
    } finally {
      setTriviaLoading(false);
    }
  };

  // Move to the next question or load the final summary.
  const goToNextQuestion = async () => {
    if (!sessionId || triviaLoading) return;

    setTriviaLoading(true);
    setTriviaError("");

    try {
      const response = await fetch(`${API_URL}/trivia/next`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session_id: sessionId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not load the next question.");
      }

      if (data.completed) {
        const summaryResponse = await fetch(
          `${API_URL}/trivia/summary/${sessionId}`
        );

        const summaryData = await summaryResponse.json();

        if (!summaryResponse.ok) {
          throw new Error(
            summaryData.detail || "Could not load quiz results."
          );
        }

        setSummary(summaryData);
        setFeedback(null);
        setTriviaPhase("result");
      } else {
        setCurrentQuestion(data.question);
        setSelectedOption("");
        setFeedback(null);
      }
    } catch (error) {
      console.error("Next question error:", error);

      setTriviaError(
        error instanceof Error
          ? error.message
          : "Could not continue the quiz."
      );
    } finally {
      setTriviaLoading(false);
    }
  };

  // Submit the selected answer.
  // Correct: the chosen option turns green, then the quiz moves on after 2 seconds.
  // Wrong: only the chosen option turns red and expands with the correct
  // letter and the explanation. The correct option is not highlighted.
  const submitTriviaAnswer = async (option: string) => {
    if (!sessionId || feedback || triviaLoading) return;

    setSelectedOption(option);
    setTriviaLoading(true);
    setTriviaError("");

    try {
      const response = await fetch(`${API_URL}/trivia/answer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session_id: sessionId,
          selected_option: option,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not submit your answer.");
      }

      setFeedback(data);
      setAnswerHistory((previous) => [...previous, data.is_correct]);

      // Keep wrong answers for the review list on the results screen.
      if (!data.is_correct && currentQuestion) {
        setMissed((previous) => [
          ...previous,
          {
            id: currentQuestion.question_id,
            category: currentQuestion.category,
            question: currentQuestion.question,
            options: currentQuestion.options,
            selected: data.selected_answer,
            correct: data.correct_answer,
            explanation: data.explanation,
          },
        ]);
      }
    } catch (error) {
      console.error("Submit answer error:", error);

      setTriviaError(
        error instanceof Error
          ? error.message
          : "Could not submit your answer."
      );

      setSelectedOption("");
    } finally {
      setTriviaLoading(false);
    }
  };

  // Return to the trek selection screen after a finished quiz.
  const returnToTriviaSetup = () => {
    resetQuizState();
    setTriviaPhase("setup");
  };

  // Leave the trivia screens and go back to chat.
  const performLeave = (action: LeaveAction) => {
    setPendingLeave(null);
    resetQuizState();

    if (action === "back") {
      setTriviaPhase("closed");
    } else {
      setTriviaPhase("closed");
      setIsOpen(false);
    }
  };

  // Ask first if a quiz is in progress, otherwise leave straight away.
  const requestLeave = (action: LeaveAction) => {
    if (quizInProgress) {
      setPendingLeave(action);
    } else {
      performLeave(action);
    }
  };

  // Header icon: from trivia, go back to chat. On chat, go to the home screen
  // (welcome message and quick actions) by clearing the conversation.
  const goHome = () => {
    if (triviaPhase !== "closed") {
      requestLeave("back");
      return;
    }

    setMessages([]);
    setConversationHistory([]);
    setMessage("");
  };

  // ---------------- FOOTER CONTENT ----------------
  // The footer is fixed at the bottom, so its button is always visible.

  let footerContent: React.ReactNode = null;

  if (pendingLeave) {
    footerContent = (
      <div className="pk-fade-up flex flex-col gap-2.5">
        <p className="text-center text-xs font-semibold text-gray-800">
          Leave this quiz? Your progress will be lost.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setPendingLeave(null)}
            className="rounded-lg border border-gray-200 bg-white p-2.5 text-xs font-semibold text-gray-700 transition-all duration-200 hover:bg-gray-50 active:scale-[0.97]"
          >
            Stay
          </button>

          <button
            onClick={() => performLeave(pendingLeave)}
            className="rounded-lg bg-red-500 p-2.5 text-xs font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-[0.97]"
          >
            Leave
          </button>
        </div>
      </div>
    );
  } else if (triviaPhase === "closed") {
    footerContent = (
      <div className="flex gap-2">
        <input
          type="text"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              handleSend();
            }
          }}
          placeholder="Ask Peaku anything..."
          className="min-w-0 flex-1 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs outline-none transition-all duration-200 focus:border-brand-primary focus:bg-white focus:shadow-sm"
        />

        <button
          onClick={handleSend}
          disabled={!message.trim() || isLoading}
          className="rounded-lg bg-brand-primary px-3.5 text-xs font-medium text-white transition-all duration-200 hover:opacity-90 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "..." : "Send"}
        </button>
      </div>
    );
  } else if (
    triviaPhase === "quiz" &&
    feedback &&
    !feedback.is_correct &&
    currentQuestion
  ) {
    // After a wrong answer: Next Question in the fixed footer, no timer.
    footerContent = (
      <button
        onClick={goToNextQuestion}
        disabled={triviaLoading}
        className="pk-fade-up w-full rounded-lg bg-brand-primary p-2.5 text-xs font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
      >
        {triviaLoading
          ? "Loading..."
          : currentQuestion.question_number === currentQuestion.total_questions
            ? "See Results"
            : "Next Question"}
      </button>
    );
  } else if (triviaPhase === "result") {
    footerContent = summary ? (
      <button
        onClick={returnToTriviaSetup}
        className="pk-fade-up w-full rounded-lg bg-brand-primary p-2.5 text-xs font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
      >
        Play Again
      </button>
    ) : triviaError ? (
      <button
        onClick={() => setTriviaPhase("setup")}
        className="pk-fade-up w-full rounded-lg bg-brand-primary p-2.5 text-xs font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
      >
        Back to Treks
      </button>
    ) : null;
  }

  // ---------------- CHAT INTERFACE ----------------

  return (
    <>
      <style>{MOTION_CSS}</style>

      {isOpen && (
        <div className="pk-panel-in fixed bottom-28 right-6 z-50 flex h-[486px] max-h-[calc(100dvh-8rem)] w-[324px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl">
          {/* Green header bar */}

          <div className="flex shrink-0 items-center justify-between bg-brand-primary px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-1.5">
              {triviaPhase !== "closed" && (
                <button
                  onClick={() => requestLeave("back")}
                  className="rounded-full p-1 text-white transition-all duration-200 hover:bg-white/15 active:scale-90"
                  aria-label="Back to chat"
                >
                  <ArrowLeft size={16} />
                </button>
              )}

              {/* Clickable header icon and name: returns to the home screen */}

              <button
                onClick={goHome}
                aria-label="Go to home"
                className="flex items-center gap-1.5 rounded-full pr-1.5 transition-all duration-200 hover:bg-white/15 active:scale-95"
              >
                <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-white">
                  <img
                    src={HEADER_SRC}
                    alt="Peaku"
                    className="h-6 w-6 object-contain"
                  />
                </span>

                <span className="font-heading text-sm font-semibold text-white">
                  Peaku
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              {/* Trivia shortcut, always visible on the chat screen */}

              {triviaPhase === "closed" && (
                <button
                  onClick={openTrivia}
                  className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white transition-all duration-200 hover:bg-white/25 active:scale-95"
                  aria-label="Open trekking trivia"
                >
                  <span>🧠</span>
                  <span>Trivia</span>
                </button>
              )}

              <button
                onClick={() => requestLeave("close")}
                aria-label="Close chat"
                className="rounded-full p-1 text-white transition-all duration-200 hover:bg-white/15 active:scale-90"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Scrollable body */}

          <div className="relative flex min-h-0 flex-1 flex-col">
            <div
              ref={bodyRef}
              className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto scroll-smooth bg-[#f7f5f1] p-3.5"
            >
              {triviaPhase === "closed" ? (
                <div key="chat" className="pk-fade-up flex flex-col gap-2.5">
                  {/* Welcome: mascot on the left, Namaste and intro text on the right */}

                  {messages.length === 0 && (
                    <div className="mb-1 flex items-center gap-2.5">
                      <img
                        src={MASCOT_SRC}
                        alt="Peaku mascot"
                        className="pk-float h-20 w-auto shrink-0 object-contain"
                      />

                      <div className="min-w-0">
                        <h2 className="pk-fade-up font-heading text-xl font-bold text-gray-900">
                          Namaste
                        </h2>

                        <p
                          className="pk-fade-up mt-0.5 text-xs leading-relaxed text-gray-600"
                          style={{ animationDelay: "80ms" }}
                        >
                          I'm Peaku, your trekking companion. Ask me about treks
                          in Nepal, trail safety, or what to pack.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Home cards in a 2x2 grid (only before the first message) */}

                  {messages.length === 0 && (
                    <>
                      <p className="pk-fade-up text-[11px] font-semibold text-gray-500">
                        Get started
                      </p>

                      <div className="grid grid-cols-2 gap-2.5">
                        {QUICK_ACTIONS.map((action, index) => (
                          <HomeCard
                            key={action.title}
                            icon={action.icon}
                            title={action.title}
                            subtitle={action.subtitle}
                            index={index}
                            onClick={() => sendMessage(action.prompt)}
                          />
                        ))}

                        <HomeCard
                          icon="🧠"
                          title="Trekking Trivia"
                          subtitle="Test your knowledge"
                          index={QUICK_ACTIONS.length}
                          onClick={openTrivia}
                        />
                      </div>
                    </>
                  )}

                  {/* Conversation messages */}

                  {messages.map((msg, index) =>
                    msg.role === "user" ? (
                      <div
                        key={index}
                        className="pk-fade-up ml-auto max-w-[85%] whitespace-pre-wrap rounded-xl rounded-tr-none bg-brand-primary p-2.5 text-xs text-white shadow-sm"
                      >
                        {msg.content}
                      </div>
                    ) : (
                      <div
                        key={index}
                        className="pk-fade-up mr-auto w-full max-w-[95%] rounded-xl rounded-tl-none bg-white p-2.5 text-xs text-gray-700 shadow-sm"
                      >
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            h1: ({ children }) => (
                              <h1 className="mb-1.5 font-heading text-sm font-bold text-gray-900">
                                {children}
                              </h1>
                            ),
                            h2: ({ children }) => (
                              <h2 className="mb-1.5 mt-2.5 border-b border-gray-100 pb-1 font-heading text-xs font-semibold text-gray-900">
                                {children}
                              </h2>
                            ),
                            h3: ({ children }) => (
                              <h3 className="mb-1 mt-2.5 text-xs font-semibold text-brand-green">
                                {children}
                              </h3>
                            ),
                            p: ({ children }) => (
                              <p className="mb-1.5 leading-5 last:mb-0">
                                {children}
                              </p>
                            ),
                            ul: ({ children }) => (
                              <ul className="mb-1.5 list-disc space-y-0.5 pl-4">
                                {children}
                              </ul>
                            ),
                            ol: ({ children }) => (
                              <ol className="mb-1.5 list-decimal space-y-0.5 pl-4">
                                {children}
                              </ol>
                            ),
                            li: ({ children }) => (
                              <li className="pl-0.5 leading-5">{children}</li>
                            ),
                            strong: ({ children }) => (
                              <strong className="font-semibold text-gray-900">
                                {children}
                              </strong>
                            ),
                            hr: () => <hr className="my-2.5 border-gray-200" />,
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    )
                  )}

                  {isLoading && <TypingDots />}
                </div>
              ) : (
                <div key={triviaPhase} className="pk-fade-up flex flex-col gap-2.5">
                  {/* ---------------- TREK SELECTION (grid, tap to start) ---------------- */}

                  {triviaPhase === "setup" && (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-col items-center text-center">
                        <img
                          src={TRIVIA_SRC}
                          alt="Trekking trivia"
                          className="pk-float mb-1.5 h-20 w-auto object-contain"
                        />

                        <h3 className="pk-fade-up font-heading text-lg font-bold text-gray-900">
                          Let's play trivia!
                        </h3>

                        <p
                          className="pk-fade-up mt-0.5 text-xs text-gray-600"
                          style={{ animationDelay: "80ms" }}
                        >
                          Tap a trek to start. Each quiz has 10 questions:
                          6 about the trek and 4 general trekking questions.
                        </p>
                      </div>

                      {triviaLoading && (
                        <div className="flex justify-center">
                          <TypingDots />
                        </div>
                      )}

                      {triviaError && (
                        <p className="pk-fade-up rounded-lg bg-red-50 p-2.5 text-xs text-red-600">
                          {triviaError}
                        </p>
                      )}

                      {!triviaLoading && categories.trek.length > 0 && (
                        <div className="grid grid-cols-2 gap-2.5">
                          {categories.trek.map((trek, index) => (
                            <button
                              key={trek}
                              onClick={() => startTrivia(trek)}
                              disabled={triviaLoading}
                              style={{ animationDelay: `${index * 50}ms` }}
                              className="pk-fade-up flex min-h-16 items-center justify-center rounded-lg border border-gray-200 bg-white p-2.5 text-center text-xs font-semibold text-gray-800 transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-primary hover:bg-green-50 hover:shadow-sm active:scale-[0.97] disabled:opacity-50"
                            >
                              {trek}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ---------------- ACTIVE QUIZ ---------------- */}

                  {triviaPhase === "quiz" && currentQuestion && (
                    <div
                      key={currentQuestion.question_id}
                      className={`pk-fade-up flex flex-col gap-2.5 ${styles.scene}`}
                    >
                      {/* Category and live score */}

                      <div className="flex items-center justify-between gap-2">
                        <span className="pk-fade-up truncate rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-semibold text-green-800">
                          {currentQuestion.category}
                        </span>

                        <span
                          key={correctCount}
                          className="pk-pop shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-brand-green shadow-sm"
                        >
                          {answerHistory.length > 0
                            ? `Score ${correctCount}/${answerHistory.length}`
                            : "Score 0"}
                        </span>
                      </div>

                      <p className="text-[11px] font-medium text-gray-500">
                        Question {currentQuestion.question_number} of{" "}
                        {currentQuestion.total_questions}
                      </p>

                      {/* Segmented progress bar: each segment fades to its colour */}

                      <div className="flex h-1.5 gap-1 overflow-hidden">
                        {Array.from(
                          { length: currentQuestion.total_questions },
                          (_, index) => {
                            let segmentColor = "bg-gray-300";

                            if (index < answerHistory.length) {
                              segmentColor = answerHistory[index]
                                ? "bg-green-500"
                                : "bg-red-500";
                            } else if (index === answerHistory.length) {
                              segmentColor = "bg-brand-primary/40";
                            }

                            return (
                              <div
                                key={index}
                                className={`flex-1 rounded-full transition-colors duration-500 ${segmentColor}`}
                              />
                            );
                          }
                        )}
                      </div>

                      {/* Question */}

                      <h3
                        className="pk-fade-up font-heading text-sm font-semibold leading-relaxed text-gray-900"
                        style={{ animationDelay: "60ms" }}
                      >
                        {currentQuestion.question}
                      </h3>

                      {/* Answer options.
                          Correct pick: the chosen option turns green.
                          Wrong pick: only the chosen option turns red and expands
                          with "Correct answer is option X" and the explanation.
                          The correct option is not highlighted.
                          Other options are dimmed and disabled after answering. */}

                      <div className="flex flex-col gap-1.5">
                        {Object.entries(currentQuestion.options).map(
                          ([option, optionText], index) => {
                            const isSelected = selectedOption === option;
                            const isCorrectPick =
                              !!feedback && isSelected && feedback.is_correct;
                            const isWrongPick =
                              !!feedback && isSelected && !feedback.is_correct;

                            let optionStyle =
                              "border-gray-200 bg-white hover:border-brand-primary";
                            let circleStyle = "bg-gray-100 text-gray-700";

                            if (isCorrectPick) {
                              optionStyle = "border-green-500 bg-green-50";
                              circleStyle = "bg-green-500 text-white";
                            } else if (isWrongPick) {
                              optionStyle = "border-red-400 bg-red-50";
                              circleStyle = "bg-red-500 text-white";
                            } else if (feedback) {
                              optionStyle =
                                "border-gray-200 bg-white opacity-60";
                            }

                            return (
                              <button
                                key={option}
                                onClick={() => submitTriviaAnswer(option)}
                                disabled={!!feedback || triviaLoading}
                                style={{ animationDelay: `${index * 40 + 120}ms` }}
                                className={`pk-fade-up flex w-full items-start gap-2.5 rounded-lg border p-2 text-left text-xs transition-all duration-300 ease-out enabled:hover:-translate-y-px enabled:active:scale-[0.98] ${optionStyle} ${isWrongPick ? "pk-shake" : ""} disabled:cursor-default`}
                              >
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors duration-300 ${circleStyle}`}
                                >
                                  {option}
                                </span>

                                <span className="flex min-w-0 flex-1 flex-col">
                                  <span className="flex items-start justify-between gap-2">
                                    <span className="text-gray-800">
                                      {optionText}
                                    </span>

                                    {isCorrectPick && (
                                      <Check
                                        size={16}
                                        className="pk-pop mt-0.5 shrink-0 text-green-600"
                                      />
                                    )}

                                    {isWrongPick && (
                                      <X
                                        size={16}
                                        className="pk-pop mt-0.5 shrink-0 text-red-600"
                                      />
                                    )}
                                  </span>

                                  {/* The selected wrong option expands with the correct letter and explanation */}

                                  {isWrongPick && feedback && (
                                    <span
                                      ref={expandedRef}
                                      role="status"
                                      aria-live="polite"
                                      className={`pk-expand mt-2 block border-t border-red-200 pt-2 ${styles.feedback}`}
                                    >
                                      <span className="block text-[11px] font-bold text-green-700">
                                        Correct answer is option{" "}
                                        {feedback.correct_answer}
                                      </span>

                                      <span className="mt-1 block text-xs leading-relaxed text-gray-700">
                                        {feedback.explanation}
                                      </span>
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          }
                        )}
                      </div>

                      {/* Error message */}

                      {triviaError && (
                        <p className="pk-fade-up rounded-lg bg-red-50 p-2.5 text-xs text-red-600">
                          {triviaError}
                        </p>
                      )}
                    </div>
                  )}

                  {/* ---------------- FINAL RESULTS ---------------- */}

                  {triviaPhase === "result" &&
                    (summary ? (
                      showReview ? (
                        /* Review list: each wrong answer with the correct option and fact */

                        <div className="flex w-full flex-col gap-2.5">
                          <div className="flex items-center justify-between">
                            <h3 className="font-heading text-sm font-bold text-gray-900">
                              Review missed questions
                            </h3>

                            <button
                              onClick={() => setShowReview(false)}
                              className="text-[11px] font-semibold text-brand-primary transition-all duration-200 hover:underline active:scale-95"
                            >
                              Back to results
                            </button>
                          </div>

                          {missed.length === 0 && (
                            <p className="text-xs text-gray-600">
                              You got every question right.
                            </p>
                          )}

                          {missed.map((item, index) => (
                            <div
                              key={`${item.id}-${index}`}
                              style={{ animationDelay: `${index * 60}ms` }}
                              className="pk-fade-up rounded-xl border border-gray-200 bg-white p-3"
                            >
                              <p className="text-[11px] font-medium text-gray-500">
                                {item.category}
                              </p>

                              <p className="mt-0.5 text-xs font-semibold text-gray-900">
                                {item.question}
                              </p>

                              <div className="mt-2 flex flex-col gap-1">
                                {Object.entries(item.options).map(
                                  ([key, text]) => {
                                    const isCorrectKey = key === item.correct;
                                    const isPickKey = key === item.selected;

                                    let style =
                                      "border-gray-200 text-gray-600";

                                    if (isCorrectKey) {
                                      style =
                                        "border-green-500 bg-green-50 text-green-800";
                                    } else if (isPickKey) {
                                      style =
                                        "border-red-400 bg-red-50 text-red-700";
                                    }

                                    return (
                                      <div
                                        key={key}
                                        className={`rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors duration-300 ${style}`}
                                      >
                                        {key}) {text}
                                      </div>
                                    );
                                  }
                                )}
                              </div>

                              <p className="mt-2 text-[11px] leading-relaxed text-gray-600">
                                {item.explanation}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="relative flex w-full flex-col items-center gap-2.5 overflow-hidden py-1.5 text-center">
                          {/* Falling confetti, contained inside this box */}

                          <div className="pointer-events-none absolute inset-0 overflow-hidden">
                            {Array.from({ length: 24 }, (_, index) => (
                              <span
                                key={index}
                                className={styles.confetti}
                                style={{
                                  left: `${(index * 37) % 100}%`,
                                  animationDelay: `${(index % 10) * 0.18}s`,
                                  backgroundColor: [
                                    "#8eb125",
                                    "#376bb6",
                                    "#f59e0b",
                                    "#ef4444",
                                    "#a78bfa",
                                  ][index % 5],
                                }}
                              />
                            ))}
                          </div>

                          <span className="pk-pop pk-float relative z-10 text-3xl">
                            🏆
                          </span>

                          <h3 className="pk-fade-up relative z-10 font-heading text-lg font-bold text-gray-900">
                            Quiz Completed!
                          </h3>

                          <div
                            className="pk-pop relative z-10 w-full rounded-xl bg-white p-3 shadow-sm"
                            style={{ animationDelay: "120ms" }}
                          >
                            <p className="text-xs font-medium text-gray-500">
                              Your final score
                            </p>

                            <p className="my-0.5 font-heading text-2xl font-bold text-brand-primary">
                              {summary.percentage}%
                            </p>

                            <p className="text-xs font-semibold text-gray-800">
                              {summary.correct_answers} out of{" "}
                              {summary.total_questions} correct
                            </p>

                            <div className="mt-2.5 grid grid-cols-2 gap-2">
                              <div className="rounded-lg bg-green-50 p-2.5">
                                <p className="text-base font-bold text-green-700">
                                  {summary.correct_answers}
                                </p>

                                <p className="text-[11px] text-green-700">
                                  Correct
                                </p>
                              </div>

                              <div className="rounded-lg bg-red-50 p-2.5">
                                <p className="text-base font-bold text-red-600">
                                  {summary.incorrect_answers}
                                </p>

                                <p className="text-[11px] text-red-600">
                                  Incorrect
                                </p>
                              </div>
                            </div>

                            {missed.length > 0 && (
                              <button
                                onClick={() => setShowReview(true)}
                                className="mt-2.5 w-full rounded-lg border border-brand-primary p-2.5 text-xs font-semibold text-brand-primary transition-all duration-200 hover:bg-green-50 active:scale-[0.98]"
                              >
                                Review missed questions ({missed.length})
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-6 text-center">
                        <TypingDots />

                        <p className="text-xs font-medium text-gray-700">
                          Loading your quiz results...
                        </p>

                        {triviaError && (
                          <p className="pk-fade-up rounded-lg bg-red-50 p-2.5 text-xs text-red-600">
                            {triviaError}
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Fixed footer: chat input, leave prompt, Next button, setup/results actions */}

          {footerContent && (
            <div className="shrink-0 border-t border-gray-100 bg-white p-2.5">
              {footerContent}
            </div>
          )}
        </div>
      )}

      {/* Floating launcher: an animated bubble on the left of the mascot.
          It shows "Hi!" first, then "How can I help you?". The sequence repeats. */}

      <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2">
        {!isOpen && greetingStage !== "hidden" && (
          <div
            key={greetingStage}
            className="pk-pop relative rounded-2xl rounded-br-sm bg-white px-3 py-2 text-xs font-semibold text-brand-green shadow-md"
          >
            {greetingStage === "hi" ? "Hi!" : "How can I help you?"}
          </div>
        )}

        <button
          onClick={() => setIsOpen(!isOpen)}
          aria-label={isOpen ? "Close Peaku chat" : "Open Peaku chat"}
          className="pk-launcher transition-transform duration-300 hover:scale-105 active:scale-95"
        >
          <span key={isOpen ? "open" : "closed"} className="pk-pop flex">
            <img
              src={launcherSrc}
              alt=""
              className="pk-launcher-img pk-float h-20 w-auto object-contain"
              style={{ filter: STICKER_FILTER }}
            />
          </span>
        </button>
      </div>
    </>
  );
}
