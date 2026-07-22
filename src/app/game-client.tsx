"use client";

import { useEffect, useRef, useState } from "react";
import type { PublicChallengeView } from "@/lib/challenge-types";

interface ApiError { error?: string; code?: string }

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json() as T & ApiError;
  if (!response.ok) throw new Error(body.error || "请求失败，请稍后重试");
  return body;
}

export function GameClient() {
  const [view, setView] = useState<PublicChallengeView | null>(null);
  const [started, setStarted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  const poll = async (id: string) => {
    try {
      const next = await jsonRequest<PublicChallengeView>(`/api/challenges/${id}`);
      setView(next);
      if (next.state === "preparing") {
        pollTimer.current = setTimeout(() => void poll(id), 900);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "挑战已失效");
    }
  };

  const claim = async () => {
    setBusy(true);
    setError("");
    setStarted(false);
    try {
      const created = await jsonRequest<{ id: string }>("/api/challenges", { method: "POST" });
      setView({ id: created.id, state: "preparing", progress: { completed: 0, failed: 0, total: 3 }, passed: 0, total: 3 });
      await poll(created.id);
    } catch (cause) {
      setView(null);
      setError(cause instanceof Error ? cause.message : "无法领取题目");
    } finally {
      setBusy(false);
    }
  };

  const retry = async () => {
    if (!view) return;
    setBusy(true);
    setError("");
    try {
      const next = await jsonRequest<PublicChallengeView>(`/api/challenges/${view.id}/retry`, { method: "POST" });
      setView(next);
      if (next.state === "preparing") await poll(view.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "重试失败");
    } finally {
      setBusy(false);
    }
  };

  const answer = async (optionId: string) => {
    if (!view || busy) return;
    setBusy(true);
    try {
      const next = await jsonRequest<PublicChallengeView>(`/api/challenges/${view.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optionId }),
      });
      setView(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "提交失败");
    } finally {
      setBusy(false);
    }
  };

  const continueRound = async () => {
    if (!view || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await jsonRequest<PublicChallengeView>(`/api/challenges/${view.id}/next`, { method: "POST" });
      setView(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法进入下一关");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    setView(null);
    setStarted(false);
    setError("");
  };

  const playing = Boolean(view?.question && (started || view.state === "playing" || view.state === "revealed"));

  return (
    <main className="shell">
      <header className="brandbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); reset(); }}>
          <span className="brandmark" aria-hidden="true">◉</span>
          真假鉴定局
        </a>
        <span className="status-dot"><i /> 真人视觉测试</span>
      </header>

      {!view && !playing && (
        <section className="hero">
          <div className="eyebrow"><span>03</span> ROUNDS · ONE TRUTH</div>
          <h1>真假鉴定局</h1>
          <p className="lede">三次观察，三次判断。每组图片中，只有一张由 AI 生成。</p>
          <div className="ruleline">
            <span><b>01</b> 领取三组题目</span>
            <span><b>02</b> 找出 AI 图片</span>
            <span><b>03</b> 看看你通过几关</span>
          </div>
          <button className="primary" type="button" onClick={() => void claim()} disabled={busy}>
            {busy ? "正在领取…" : "领取题目"}<span aria-hidden="true">→</span>
          </button>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}

      {view?.state === "preparing" && (
        <section className="center-panel" aria-live="polite">
          <div className="scanner"><span /><span /><span /></div>
          <p className="kicker">CHALLENGE ASSEMBLY</p>
          <h2>正在准备 {view.progress.completed}/3 组图片</h2>
          <div className="progress"><i style={{ width: `${(view.progress.completed / 3) * 100}%` }} /></div>
          <p className="muted">正在根据真实场景生成迷惑选项，请稍候。</p>
        </section>
      )}

      {view?.state === "error" && (
        <section className="center-panel">
          <p className="kicker">GENERATION INTERRUPTED</p>
          <h2>{view.progress.failed} 组图片准备失败</h2>
          <p className="muted">已完成的图片和解析会被保留，只重试失败项。</p>
          <button className="primary" type="button" onClick={() => void retry()} disabled={busy}>重试失败项 <span aria-hidden="true">↻</span></button>
        </section>
      )}

      {view?.state === "ready" && !started && (
        <section className="center-panel ready">
          <div className="seal" aria-hidden="true">✓</div>
          <p className="kicker">ALL SET</p>
          <h2>挑战已准备完毕</h2>
          <p className="muted">三组图片已封存。相信你的观察力，不要相信第一眼。</p>
          <button className="primary" type="button" onClick={() => setStarted(true)}>开始挑战 <span aria-hidden="true">→</span></button>
        </section>
      )}

      {playing && view?.question && (
        <section className="game">
          <div className="game-head">
            <div>
              <p className="kicker">VISUAL AUTHENTICITY TEST</p>
              <h2>第 {view.question.round} 关</h2>
            </div>
            <div className="rounds" aria-label={`第 ${view.question.round} 关，共 3 关`}>
              {[1, 2, 3].map((round) => <i key={round} className={round <= view.question!.round ? "active" : ""} />)}
              <span>{String(view.question.round).padStart(2, "0")} / 03</span>
            </div>
          </div>
          <p className={`prompt ${view.reveal ? (view.reveal.correct ? "correct" : "wrong") : ""}`}>
            {view.reveal ? (view.reveal.correct ? "判断正确" : "判断错误") : "哪一张是 AI 生成的图片？"}
          </p>
          <div className="image-grid">
            {view.question.options.map((option, index) => {
              const isAi = view.reveal?.aiOptionId === option.id;
              return (
              <button
                className={`image-choice ${view.reveal ? "is-revealed" : ""} ${isAi ? "is-ai" : "is-source"}`}
                type="button"
                key={option.id}
                aria-label={`选择图片 ${index + 1}`}
                onClick={() => void answer(option.id)}
                disabled={busy || Boolean(view.reveal)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={option.url} alt={`候选图片 ${index + 1}`} />
                {view.reveal && <em className="identity-badge">{isAi ? "AI 生成" : "真实照片"}</em>}
                <span><b>{String(index + 1).padStart(2, "0")}</b> 选择这张 <i>↗</i></span>
              </button>
            );})}
          </div>
          {view.reveal ? (
            <section className="clue-dossier" aria-labelledby="clue-title">
              <div className="clue-head">
                <div><p className="kicker">IDENTIFICATION FILE</p><h3 id="clue-title">辨识档案</h3></div>
                <span>CASE {String(view.question.round).padStart(2, "0")}</span>
              </div>
              <p className="clue-summary">{view.reveal.summary}</p>
              <ol>{view.reveal.clues.map((clue) => <li key={clue}>{clue}</li>)}</ol>
              <button className="primary" type="button" onClick={() => void continueRound()} disabled={busy}>
                {view.question.round === 3 ? "查看结果" : "下一关"}<span aria-hidden="true">→</span>
              </button>
            </section>
          ) : <p className="hint">观察材质、光线、边缘和不合常理的小细节</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}

      {view?.state === "finished" && (
        <section className="center-panel result">
          <p className="kicker">TEST COMPLETE</p>
          <h2>通过关卡 {view.passed}/3</h2>
          <div className="scorebar">{[1, 2, 3].map((score) => <i key={score} className={score <= view.passed ? "passed" : ""} />)}</div>
          <button className="primary" type="button" onClick={reset}>再来一次 <span aria-hidden="true">↻</span></button>
        </section>
      )}

      <footer><span>AI IMAGE DETECTION PROTOCOL</span><span>NO. 03 — 2026</span></footer>
    </main>
  );
}
