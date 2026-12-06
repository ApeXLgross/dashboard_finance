import React, { useEffect, useRef, useState } from "react";
import { ask, type Answer } from "../lib/ml/assistant";
import { exampleQuestions, INTENT_LABELS } from "../lib/ml/intents";
import { useApp } from "../state";
import AppIcon from "../components/AppIcon";
import Icon from "../components/Icon";

interface Message {
  id: number;
  question: string;
  answer: Answer;
}

/** "Ask Ledgerly" — offline chat over the local ledger, answered by the on-device model. */
export default function Ask() {
  const { rows, plan, recurring, today, intentModel, showRows } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = (question: string) => {
    const text = question.trim();
    if (!text) return;
    const answer = ask(text, { rows, plan, recurring, today }, intentModel);
    setMessages((current) => [...current, { id: Date.now(), question: text, answer }]);
    setDraft("");
  };

  return (
    <div className="ask-layout">
      <section className="glass chat">
        <header className="chat-head">
          <AppIcon icon="sparkle" gradient={["#ff8ed1", "#a14ef0"]} size={44} />
          <div>
            <h2>Ask Ledgerly</h2>
            <p><Icon name="lock" size={12} /> Runs offline on this device · no internet, no cloud AI</p>
          </div>
        </header>

        <div className="chat-scroll">
          {!messages.length && (
            <div className="chat-intro">
              <p>Ask anything about your money. A small model trained on this device works out what you mean, then Ledgerly calculates the answer from your own transactions.</p>
              <div className="suggestions">
                {exampleQuestions().map((question) => <button key={question} className="chip-button" onClick={() => send(question)}>{question}</button>)}
              </div>
            </div>
          )}
          {messages.map((message) => (
            <div key={message.id} className="exchange">
              <div className="bubble user">{message.question}</div>
              <div className="bubble bot">
                <p>{message.answer.text}</p>
                {message.answer.bullets && <ul>{message.answer.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
                {!!message.answer.rows?.length && (
                  <button className="button ghost small" onClick={() => showRows(message.question, message.answer.rows!)}>
                    <Icon name="list" size={14} />Show {message.answer.rows.length} transactions
                  </button>
                )}
                {!message.answer.uncertain && (
                  <small className="intent-tag" title="What the on-device model understood">
                    <Icon name="brain" size={12} />{INTENT_LABELS[message.answer.intent]} · {Math.round(message.answer.confidence * 100)}% sure
                    {message.answer.entities.categories.length > 0 && ` · ${message.answer.entities.categories.join(", ")}`}
                    {message.answer.entities.merchant && ` · ${message.answer.entities.merchant.name}`}
                  </small>
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <form className="chat-input" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="e.g. How much did I spend on groceries last month?" aria-label="Your question" />
          <button className="send" type="submit" aria-label="Ask" disabled={!draft.trim()}><Icon name="send" size={18} /></button>
        </form>
      </section>

      <aside className="glass ask-side">
        <h3>How it works</h3>
        <ol>
          <li><b>Understand</b> — words like categories, months, shops and amounts are picked out of your question.</li>
          <li><b>Classify</b> — a Naive Bayes model trained on example questions decides what you are asking (spending, forecast, savings plan…).</li>
          <li><b>Calculate</b> — the answer is computed from your ledger with the same maths as the dashboard.</li>
        </ol>
        <p className="muted">The model can be downloaded as a file (and loaded on another computer) under More → More settings.</p>
        {messages.length > 0 && <button className="button ghost small" onClick={() => setMessages([])}><Icon name="trash" size={14} />Clear chat</button>}
      </aside>
    </div>
  );
}
