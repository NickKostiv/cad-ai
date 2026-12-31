"use client";

import type { AssistantMode, PartProposal } from "@cad-ai/parts";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type ChatMessage, type CurrentForm, fetchAssistantMode, streamChat } from "@/lib/api";

const examples = [
  "A small steel shelf, 30 cm wide and 12 cm deep",
  "An L-bracket 40 mm wide, 60 mm tall and 50 mm deep",
];

const historyLimit = 30;

type Props = { current: CurrentForm | null; onProposal: (proposal: PartProposal) => void };

export function ChatPanel({ current, onProposal }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reply, setReply] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<AssistantMode | null>(null);
  const request = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAssistantMode(controller.signal).then(setMode, () => undefined);
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, reply]);

  async function ask(history: ChatMessage[]) {
    const controller = new AbortController();
    request.current = controller;
    setMessages(history);
    setError(null);
    setReply("");
    let answer = "";
    try {
      await streamChat(
        { messages: history.slice(-historyLimit), current },
        {
          onText: (part) => {
            answer += part;
            setReply(answer);
          },
          onProposal,
        },
        controller.signal,
      );
    } catch (failure) {
      if (!controller.signal.aborted) {
        answer = "";
        setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again.");
      }
    }
    if (request.current !== controller) return;
    request.current = null;
    setReply(null);
    const content = answer.trim();
    if (content) setMessages([...history, { role: "assistant", content }]);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const content = text.trim();
    if (!content || reply !== null) return;
    setText("");
    void ask([...messages, { role: "user", content }]);
  }

  return (
    <section className="panel" aria-labelledby="chat-title">
      <h2 id="chat-title">What do you need?</h2>
      {mode === "demo" && (
        <p className="note">
          Claude is not connected, so simple keyword matching reads your text. Add an API key to turn Claude on.
        </p>
      )}

      {messages.length === 0 ? (
        <ul className="examples">
          {examples.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => setText(example)}>
                {example}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="log" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Conversation">
          {messages.map((message, index) => (
            <p key={index} className={message.role}>
              {message.content}
            </p>
          ))}
          {reply !== null && <p className="assistant">{reply || "Reading your description…"}</p>}
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}{" "}
          <button type="button" className="link" onClick={() => void ask(messages)}>
            Try again
          </button>
        </p>
      )}

      <form className="composer" onSubmit={submit}>
        <label htmlFor="message" className="visually-hidden">
          Describe the part
        </label>
        <textarea
          id="message"
          rows={2}
          maxLength={2000}
          value={text}
          placeholder="Describe the part and its sizes"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
        />
        {reply === null ? (
          <button type="submit" disabled={!text.trim()}>
            Send
          </button>
        ) : (
          <button type="button" className="secondary" onClick={() => request.current?.abort()}>
            Stop
          </button>
        )}
      </form>
    </section>
  );
}
