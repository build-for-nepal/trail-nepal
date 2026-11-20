
"use client";

import { useEffect, useState } from "react";
import styles from "./TriviaAnimations.module.css";

const API_URL = "http://localhost:8000";

// ---------- DATA TYPES ----------

type TriviaCategories = {
  trek: string[];
  topic: string[];
};

type TriviaQuestion = {
  question_id: number;
  question_number: number;
  total_questions: number;
  category: string;
  question: string;
  options: Record<string, string>;
};

type TriviaAnswer = {
  is_correct: boolean;
  selected_answer: string;
  correct_answer: string;
  correct_answer_text: string;
  explanation: string;
  current_score: number;
  question_number: number;
};

type TriviaResult = {
  question_id: number;
  selected_answer: string;
  correct_answer: string;
  is_correct: boolean;
};

type TriviaSummary = {
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  percentage: number;
  results: TriviaResult[];
};

type QuizStartResponse = {
  session_id: string;
  question: TriviaQuestion;
};

type NextQuestionResponse = {
  completed: boolean;
  question: TriviaQuestion | null;
};

// ---------- COMPONENT ----------

export default function TriviaGame() {
  // Game navigation
  const [gameScreen, setGameScreen] = useState<
    "categories" | "quiz" | "results"
  >("categories");

  // Category information
  const [categories, setCategories] = useState<TriviaCategories | null>(null);
  const [categoryType, setCategoryType] = useState<"trek" | "topic" | null>(
    null
  );
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    null
  );

  // Quiz information
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] =
    useState<TriviaQuestion | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answerFeedback, setAnswerFeedback] =
    useState<TriviaAnswer | null>(null);

  // Final results
  const [summary, setSummary] = useState<TriviaSummary | null>(null);

  // Loading and error handling
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ---------- LOAD CATEGORIES ----------

  useEffect(() => {
    const loadCategories = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(`${API_URL}/trivia/categories`);

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.detail || "Unable to load categories.");
        }

        setCategories(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to the trivia server."
        );
      } finally {
        setIsLoading(false);
      }
    };

    loadCategories();
  }, []);

  // ---------- START QUIZ ----------

  const startQuiz = async () => {
    if (!selectedCategory || !categoryType) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/trivia/start`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          num_questions: 5,
          category: selectedCategory,
          category_type: categoryType,
        }),
      });

      const data: QuizStartResponse & { detail?: string } =
        await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to start the quiz.");
      }

      setSessionId(data.session_id);
      setCurrentQuestion(data.question);
      setSelectedOption(null);
      setAnswerFeedback(null);
      setSummary(null);
      setGameScreen("quiz");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start the quiz."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ---------- SUBMIT ANSWER ----------

  const submitAnswer = async () => {
    if (!sessionId || !selectedOption || !currentQuestion) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/trivia/answer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session_id: sessionId,
          selected_option: selectedOption,
        }),
      });

      const data: TriviaAnswer & { detail?: string } =
        await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to submit your answer.");
      }

      setAnswerFeedback(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to submit your answer."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ---------- LOAD NEXT QUESTION OR RESULTS ----------

  const loadNextQuestion = async () => {
    if (!sessionId) return;

    setIsLoading(true);
    setError(null);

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

      const data: NextQuestionResponse & { detail?: string } =
        await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load the next question.");
      }

      if (data.completed) {
        await loadSummary(sessionId);
      } else {
        setCurrentQuestion(data.question);
        setSelectedOption(null);
        setAnswerFeedback(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the next question."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ---------- LOAD FINAL SUMMARY ----------

  const loadSummary = async (id: string) => {
    const response = await fetch(`${API_URL}/trivia/summary/${id}`);

    const data: TriviaSummary & { detail?: string } =
      await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Unable to load quiz results.");
    }

    setSummary(data);
    setGameScreen("results");
  };

  // ---------- RETURN TO CATEGORIES ----------

  const goBackToCategories = () => {
    setGameScreen("categories");
    setCategoryType(null);
    setSelectedCategory(null);
    setSessionId(null);
    setCurrentQuestion(null);
    setSelectedOption(null);
    setAnswerFeedback(null);
    setSummary(null);
    setError(null);
  };

  // ---------- CATEGORY SCREEN ----------

  if (gameScreen === "categories") {
    return (
      <div className="flex h-full flex-col gap-4 overflow-y-auto p-2">

        <div className="text-center">
          <div className="mb-2 text-4xl">🧠</div>
          <h3 className="text-xl font-bold text-gray-900">
            Trekking Trivia
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Ready to test your trekking knowledge?
          </p>
        </div>

        {isLoading && !categories && (
          <p className="text-center text-sm text-gray-500">
            Loading categories...
          </p>
        )}

        {error && (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
            <button
              onClick={() => window.location.reload()}
              className="ml-2 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {categories && (
          <>
            <div>
              <p className="mb-2 text-sm font-semibold text-gray-800">
                1. Choose a category type
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setCategoryType("trek");
                    setSelectedCategory(null);
                    setError(null);
                  }}
                  className={`rounded-xl border p-3 text-sm font-semibold transition ${
                    categoryType === "trek"
                      ? "border-brand-primary bg-green-50 text-brand-dark-green"
                      : "border-gray-200 bg-white text-gray-700 hover:border-brand-primary"
                  }`}
                >
                  🏔️ Trek Routes
                </button>

                <button
                  onClick={() => {
                    setCategoryType("topic");
                    setSelectedCategory(null);
                    setError(null);
                  }}
                  className={`rounded-xl border p-3 text-sm font-semibold transition ${
                    categoryType === "topic"
                      ? "border-brand-primary bg-green-50 text-brand-dark-green"
                      : "border-gray-200 bg-white text-gray-700 hover:border-brand-primary"
                  }`}
                >
                  🌍 Topics
                </button>
              </div>
            </div>

            {categoryType && (
              <div className={styles.scene}>
                <p className="mb-2 text-sm font-semibold text-gray-800">
                  2. Choose your category
                </p>

                <div className="flex flex-col gap-2">
                  {categories[categoryType].map((category) => (
                    <button
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                      className={`rounded-xl border p-3 text-left text-sm transition ${
                        selectedCategory === category
                          ? "border-brand-primary bg-green-50 font-semibold text-brand-dark-green"
                          : "border-gray-200 bg-white text-gray-700 hover:border-brand-primary"
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              onClick={startQuiz}
              disabled={!selectedCategory || isLoading}
              className="mt-auto rounded-xl bg-brand-primary p-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? "Starting..." : "Start Quiz 🚀"}
            </button>
          </>
        )}
      </div>
    );
  }

  // ---------- QUIZ SCREEN ----------

  if (gameScreen === "quiz" && currentQuestion) {
    return (
      <div className="flex h-full flex-col gap-4 overflow-y-auto p-2">

        <div className="flex items-center justify-between">
          <button
            onClick={goBackToCategories}
            className="text-sm text-gray-500 hover:text-gray-800"
          >
            ← Exit quiz
          </button>

          <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-brand-dark-green">
            {currentQuestion.category}
          </span>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-xs text-gray-500">
            <span>
              Question {currentQuestion.question_number} of{" "}
              {currentQuestion.total_questions}
            </span>

            <span>
              Score: {answerFeedback?.current_score ?? 0}
            </span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full rounded-full bg-brand-primary transition-all"
              style={{
                width: `${
                  (currentQuestion.question_number /
                    currentQuestion.total_questions) *
                  100
                }%`,
              }}
            />
          </div>
        </div>

        <div key={currentQuestion.question_id} className={styles.scene}>
          <h3 className="text-lg font-bold leading-relaxed text-gray-900">
            {currentQuestion.question}
          </h3>

          <div className="mt-4 flex flex-col gap-2">
            {Object.entries(currentQuestion.options).map(([key, value]) => {
              const isSelected = selectedOption === key;
              const isCorrect = answerFeedback?.correct_answer === key;

              let optionStyle =
                "border-gray-200 bg-white hover:border-brand-primary";

              if (answerFeedback && isCorrect) {
                optionStyle = "border-green-500 bg-green-50 text-green-800";
              } else if (answerFeedback && isSelected && !isCorrect) {
                optionStyle = "border-red-500 bg-red-50 text-red-800";
              } else if (isSelected) {
                optionStyle = "border-brand-primary bg-green-50 text-brand-dark-green";
              }

              return (
                <button
                  key={key}
                  onClick={() => setSelectedOption(key)}
                  disabled={!!answerFeedback || isLoading}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition disabled:cursor-default ${optionStyle}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold">
                    {key}
                  </span>

                  <span>{value}</span>

                  {answerFeedback && isCorrect && (
                    <span className="ml-auto">✓</span>
                  )}

                  {answerFeedback && isSelected && !isCorrect && (
                    <span className="ml-auto">✕</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {answerFeedback && (
          <div
            className={`rounded-xl p-4 ${
              answerFeedback.is_correct
                ? "border border-green-200 bg-green-50"
                : "border border-red-200 bg-red-50"
            }`}
          >
            <h4
              className={`mb-2 font-bold ${styles.feedback} ${
                answerFeedback.is_correct
                  ? "text-green-700"
                  : "text-red-700"
              }`}
            >
              {answerFeedback.is_correct
                ? "🎉 Correct! Great job!"
                : "😅 Not quite! Keep learning!"}
            </h4>

            {!answerFeedback.is_correct && (
              <p className="mb-2 text-sm text-gray-700">
                Correct answer:{" "}
                <strong>{answerFeedback.correct_answer_text}</strong>
              </p>
            )}

            <p className="text-sm leading-relaxed text-gray-700">
              {answerFeedback.explanation}
            </p>
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {!answerFeedback ? (
          <button
            onClick={submitAnswer}
            disabled={!selectedOption || isLoading}
            className="mt-auto rounded-xl bg-brand-primary p-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? "Checking..." : "Submit Answer"}
          </button>
        ) : (
          <button
            onClick={loadNextQuestion}
            disabled={isLoading}
            className="mt-auto rounded-xl bg-brand-primary p-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {isLoading
              ? "Loading..."
              : currentQuestion.question_number ===
                  currentQuestion.total_questions
                ? "See My Results 🏆"
                : "Next Question →"}
          </button>
        )}
      </div>
    );
  }

  // ---------- RESULTS SCREEN ----------

  if (gameScreen === "results" && summary) {
    return (
      <div className="relative flex h-full flex-col gap-4 overflow-y-auto p-2">

        <div className="text-center">
          <div className="mb-2 text-5xl">🏆</div>

          <h3 className="text-xl font-bold text-gray-900">
            Quiz Completed!
          </h3>

          <p className="mt-1 text-sm text-gray-500">
            Here's how you performed.
          </p>
        </div>

        <div className="rounded-2xl bg-green-50 p-5 text-center">
          <p className="text-sm font-medium text-gray-600">
            Your Score
          </p>

          <p className="my-2 text-4xl font-bold text-brand-dark-green">
            {summary.percentage}%
          </p>

          <p className="text-sm text-gray-600">
            {summary.correct_answers} out of {summary.total_questions} correct
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-center">
            <p className="text-2xl font-bold text-green-700">
              {summary.correct_answers}
            </p>
            <p className="text-xs text-gray-600">Correct answers</p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-center">
            <p className="text-2xl font-bold text-red-700">
              {summary.incorrect_answers}
            </p>
            <p className="text-xs text-gray-600">Incorrect answers</p>
          </div>
        </div>

        <div>
          <h4 className="mb-3 font-semibold text-gray-800">
            Your Answers
          </h4>

          <div className="flex flex-col gap-2">
            {summary.results.map((result, index) => (
              <div
                key={result.question_id}
                className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    Question {index + 1}
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    Your answer: {result.selected_answer}
                  </p>

                  {!result.is_correct && (
                    <p className="mt-1 text-xs text-green-700">
                      Correct answer: {result.correct_answer}
                    </p>
                  )}
                </div>

                <span
                  className={
                    result.is_correct
                      ? "text-lg text-green-600"
                      : "text-lg text-red-600"
                  }
                >
                  {result.is_correct ? "✓" : "✕"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={goBackToCategories}
          className="mt-auto rounded-xl bg-brand-primary p-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          Play Again 🔄
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center p-4 text-sm text-gray-500">
      Something went wrong. Please try again.
      <button
        onClick={goBackToCategories}
        className="ml-2 font-semibold text-brand-primary underline"
      >
        Go back
      </button>
    </div>
  );
}
