
import ChatbotWidget from "@/components/chatbot/ChatbotWidget";

export default function Home() {
  return (
    <main className="min-h-screen bg-surface-secondary">
      <div className="flex min-h-screen items-center justify-center">
        <h1 className="font-heading text-4xl text-brand-primary">
          Peaku
        </h1>
      </div>

      <ChatbotWidget />
    </main>
  );
}
