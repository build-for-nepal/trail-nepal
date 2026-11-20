
# Peaku Chatbot API Documentation

## 1. Project Overview

Peaku is a trekking companion chatbot for Trails Nepal.

The backend uses Python, FastAPI, document retrieval, and Gemini to generate answers based on the available trekking knowledge base.

## 2. Base URL

Local development:

http://127.0.0.1:8000

Interactive API documentation (Swagger UI):

http://127.0.0.1:8000/docs

## 3. Available Endpoints

### GET /

Checks whether the backend API is running.

Response:

```json
{
  "message": "Peaku Chatbot API is running!"
}
```

### POST /chat

Processes a user's question and returns a chatbot response.

**Request URL:**

http://127.0.0.1:8000/chat

**Request headers:**

Content-Type: application/json

**Request body:**

```json
{
  "question": "Tell me about Everest Base Camp",
  "conversation_history": []
}
```

#### Request fields

| Field | Type | Required | Description |
|---|---|---|---|
| question | string | Yes | Current user message. Cannot be empty or contain only spaces. |
| conversation_history | array | No | Previous user and assistant messages. Defaults to an empty array. |

Each conversation history message must follow this structure:

```json
{
  "role": "user",
  "content": "Tell me about Everest Base Camp"
}
```

Allowed roles:

- `user`
- `assistant`

Other roles, such as `system`, are rejected.

#### Response example

```json
{
  "answer": "Everest Base Camp is a popular trekking destination...",
  "mode": "explore_treks",
  "corrected_question": "Tell me about Everest Base Camp",
  "allowed": true,
  "conversation_history": [
    {
      "role": "user",
      "content": "Tell me about Everest Base Camp"
    },
    {
      "role": "assistant",
      "content": "Everest Base Camp is a popular trekking destination..."
    }
  ]
}
```

#### Response fields

| Field | Type | Description |
|---|---|---|
| answer | string | Chatbot's response |
| mode | string or null | Selected chatbot mode; null when the request is rejected by the request guard |
| corrected_question | string | Spelling-corrected question |
| allowed | boolean | Whether the request passed the request guard |
| conversation_history | array | Updated conversation messages |

## 4. Supported Chat Modes

The API currently supports:

- `explore_treks`
- `safety_emergencies`
- `packing_essentials`
- `general` (fallback handler)

Trivia is currently handled separately in the existing chatbot CLI and is not yet exposed through this API.

## 5. Conversation History

The backend does not permanently store conversations.

The frontend is responsible for maintaining conversation history.

Each message must contain:

- `role`: Either `"user"` or `"assistant"`.
- `content`: The message text.

Example:

```json
[
  {
    "role": "user",
    "content": "Tell me about Everest Base Camp"
  },
  {
    "role": "assistant",
    "content": "Everest Base Camp is a popular trek in Nepal."
  }
]
```

### How conversation history works

1. For the first message, send an empty conversation history: `[]`.
2. The backend processes the question and returns an updated `conversation_history`.
3. The frontend saves the returned conversation history.
4. For every subsequent message, send the updated history along with the new question.
5. Replace the saved history with the newly returned history.

This allows the chatbot to understand follow-up questions and maintain conversational context.

## 6. Validation and Error Responses

The API validates incoming requests using Pydantic.

| HTTP status | Meaning |
|---|---|
| 200 OK | Request processed successfully |
| 422 Unprocessable Entity | Invalid request, empty question, or unsupported conversation role |
| 500 Internal Server Error | Unexpected backend processing error |

Example validation error:

An empty or whitespace-only question is rejected.

An unsupported conversation role, such as `"system"`, is also rejected.

Example server error response:

```json
{
  "detail": "Peaku is temporarily unable to answer. Please try again later."
}
```

Technical error details are logged in the backend terminal for debugging.

## 7. CORS Configuration

The backend currently allows requests from:

http://localhost:3000

The frontend developer should use this origin during local development.

Additional frontend origins must be configured in the backend when needed, particularly when deploying the frontend.

## 8. Local Development Instructions

1. Activate the Python virtual environment:

   ```bash
   source .venv/bin/activate
   ```

2. Start the backend:

   ```bash
   uvicorn api:app --reload
   ```

3. Open Swagger UI:

   http://127.0.0.1:8000/docs

4. Test the `POST /chat` endpoint.

Keep the backend server running while using the frontend.

## 9. Frontend Integration

The frontend should send POST requests to:

http://127.0.0.1:8000/chat

Content-Type:

application/json

Example JavaScript request:

```javascript
const response = await fetch("http://127.0.0.1:8000/chat", {
  method: "POST",
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    question: userMessage,
    conversation_history: conversationHistory
  })
});

const data = await response.json();

if (!response.ok) {
  throw new Error(data.detail || "Something went wrong.");
}

// Display the chatbot response.
console.log(data.answer);

// Save the updated conversation history.
setConversationHistory(data.conversation_history);
```

The frontend should:

1. Collect the user's message.
2. Send the question and conversation history.
3. Receive the chatbot response.
4. Display the answer.
5. Update the saved conversation history.
6. Handle API errors appropriately.

## 10. Important Notes

- The backend requires a valid Gemini API key in its environment configuration.
- The knowledge base must be available at `data/embedded_chunks.pkl`.
- The backend must be running before the frontend can communicate with it.
- Conversation history is maintained by the frontend and is not permanently stored by the backend.
- The local API URL must be replaced with the deployed backend URL when moving to production.
- The Gemini API key must remain on the backend and must never be exposed to the frontend.
