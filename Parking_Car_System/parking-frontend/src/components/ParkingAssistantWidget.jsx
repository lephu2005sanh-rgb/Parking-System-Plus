import { useMemo, useState } from "react";
import { chatApi } from "../api/chatApi";
import { unwrapApiData } from "../utils/api";

const INITIAL_MESSAGES = [
  {
    id: "welcome",
    role: "assistant",
    content: "Xin chào, tôi là ParkSmart Assistant. Bạn có thể hỏi tôi về đặt chỗ, QR, check-in/check-out, thanh toán, hoặc cách dùng hệ thống.",
  },
];

function buildHistory(messages) {
  return messages
    .filter((item) => item.role === "user" || item.role === "assistant")
    .slice(-8)
    .map((item) => ({
      role: item.role,
      content: item.content,
    }));
}

function readErrorMessage(error) {
  return (
    error?.response?.data?.message ||
    error?.message ||
    "Chatbot đang bận hoặc chưa được cấu hình. Vui lòng thử lại sau."
  );
}

export default function ParkingAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);

  const canSend = input.trim().length > 0 && !sending;
  const title = useMemo(() => (sending ? "ParkSmart đang trả lời..." : "ParkSmart Assistant"), [sending]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) {
      return;
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
    };

    const history = buildHistory(messages);

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setSending(true);

    try {
      const response = await chatApi.ask({
        message: text,
        history,
      });
      const data = unwrapApiData(response.data, {});
      const reply = typeof data?.reply === "string" && data.reply.trim()
        ? data.reply.trim()
        : "Xin lỗi, tôi chưa thể trả lời câu hỏi này lúc này.";

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: reply,
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content: readErrorMessage(error),
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  return (
    <>
      <button
        type="button"
        className="pk-chat-toggle"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="pk-chat-panel"
      >
        <span className="pk-chat-toggle-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M8 10h8M8 14h5" />
            <path d="M18 17.5c1.9-1.4 3-3.5 3-5.7C21 7 17 4 12 4S3 7 3 11.8c0 2.2 1 4.1 2.8 5.5L5 21l3.7-1.8c1 .3 2.1.5 3.3.5" />
          </svg>
        </span>
        <span>{open ? "Đóng chat" : "Hỏi ParkSmart"}</span>
      </button>

      {open && (
        <section id="pk-chat-panel" className="pk-chat-panel" aria-label="ParkSmart Assistant">
          <header className="pk-chat-header">
            <div>
              <strong>{title}</strong>
              <p>Hỗ trợ câu hỏi ngắn về hệ thống bãi xe.</p>
            </div>
            <button type="button" className="pk-chat-close" onClick={() => setOpen(false)} aria-label="Đóng chat">
              ×
            </button>
          </header>

          <div className="pk-chat-messages">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`pk-chat-message pk-chat-message-${message.role}${message.error ? " pk-chat-message-error" : ""}`}
              >
                <p>{message.content}</p>
              </div>
            ))}
            {sending && (
              <div className="pk-chat-message pk-chat-message-assistant">
                <p>Đang suy nghĩ...</p>
              </div>
            )}
          </div>

          <div className="pk-chat-input-wrap">
            <textarea
              className="pk-chat-input"
              rows="3"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ví dụ: Tôi quên mã QR thì phải làm sao?"
            />
            <button type="button" className="pk-chat-send" onClick={handleSend} disabled={!canSend}>
              Gửi
            </button>
          </div>
        </section>
      )}
    </>
  );
}
