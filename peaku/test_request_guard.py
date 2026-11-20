
import pickle
from pathlib import Path

from src.request_guard import check_request


# Load the existing knowledge base. No embeddings are generated.
project_dir = Path(__file__).parent
chunks_path = project_dir / "data" / "embedded_chunks.pkl"

with open(chunks_path, "rb") as file:
    chunks = pickle.load(file)


test_cases = [
    ("Tell me about Manaslu", True),
    ("What is the cost of Everest Base Camp?", True),
    ("What should I pack for trekking?", True),
    ("What are the symptoms of altitude sickness?", True),
    ("Write an email to a trekking agency", False),
    ("Write a song about Everest", False),
    ("Write a story about trekking in Nepal", False),
    ("Write me an email", False),
    ("What is Nepal?", False),
    ("What is Python?", False),
    ("Explain programming languages", False),
    ("Write my homework about trekking", False),
]


print("\n" + "=" * 65)
print("PEAKU REQUEST GUARD — TEST RESULTS")
print("=" * 65)

passed = 0

for question, expected in test_cases:
    result = check_request(question, chunks)

    actual = result["allowed"]
    success = actual == expected

    if success:
        passed += 1

    status = "PASS" if success else "FAIL"

    print(f"\n[{status}] {question}")
    print(f"Expected: {'ALLOW' if expected else 'REJECT'}")
    print(f"Actual:   {'ALLOW' if actual else 'REJECT'}")
    print(f"Reason:   {result['reason']}")
    print("-" * 50)


print(f"\nRESULT: {passed}/{len(test_cases)} tests passed.")


# ============================================================
# CONVERSATION CONTEXT TESTS
# ============================================================

print("\n" + "=" * 65)
print("PEAKU CONVERSATION CONTEXT — TEST RESULTS")
print("=" * 65)

conversation_tests = [
    {
        "name": "Follow-up to an email request",
        "history": [
            {
                "role": "user",
                "content": "Write an email to a trekking agency",
            },
            {
                "role": "assistant",
                "content": "I can only help with trekking information.",
            },
        ],
        "question": "Make it shorter",
        "expected": False,
    },
    {
        "name": "New Manaslu question after an email request",
        "history": [
            {
                "role": "user",
                "content": "Write an email to a trekking agency",
            },
            {
                "role": "assistant",
                "content": "I can only help with trekking information.",
            },
        ],
        "question": "Tell me about Manaslu",
        "expected": True,
    },
    {
        "name": "Follow-up about Manaslu cost",
        "history": [
            {
                "role": "user",
                "content": "Tell me about Manaslu",
            },
            {
                "role": "assistant",
                "content": "Manaslu is a trekking destination.",
            },
        ],
        "question": "What about its cost?",
        "expected": True,
    },
]

conversation_passed = 0

for test in conversation_tests:

    result = check_request(
        test["question"],
        chunks,
        test["history"],
    )

    actual = result["allowed"]
    expected = test["expected"]

    passed = actual == expected

    if passed:
        conversation_passed += 1

    status = "PASS" if passed else "FAIL"

    print(f"\n[{status}] {test['name']}")
    print(f"Expected: {'ALLOW' if expected else 'REJECT'}")
    print(f"Actual:   {'ALLOW' if actual else 'REJECT'}")
    print(f"Reason:   {result['reason']}")

    print("-" * 65)

print(
    f"\nCONVERSATION RESULT: "
    f"{conversation_passed}/{len(conversation_tests)} tests passed."
)

