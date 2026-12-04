import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Sparkles } from 'lucide-react';
import type { LessonSpec } from '../../types/curriculum';

interface LessonGuideProps {
  lesson: LessonSpec;
  isCompleted: boolean;
  onToggleComplete: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function LessonGuide({
  lesson,
  isCompleted,
  onToggleComplete,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: LessonGuideProps) {
  const [activeExpIdx, setActiveExpIdx] = useState<number>(0);

  return (
    <section className="guide-pane" aria-label="課程導讀與實驗指南">
      <div className="analogy-card">
        <div className="analogy-head">
          <Sparkles size={15} />
          <span>生活類比：{lesson.analogy.title}</span>
        </div>
        <p>{lesson.analogy.summary}</p>
      </div>

      <div className="guide-card">
        <div className="guide-label">一句話核心觀念</div>
        <p className="core-idea">{lesson.coreIdea}</p>
      </div>

      <div className="guide-card">
        <div className="guide-label">為什麼這樣設計？</div>
        <p className="guide-prose">{lesson.whyDesignedThisWay}</p>
      </div>

      <div className="guide-card">
        <div className="guide-label">在左側工作台試試看（點選切換焦點）</div>
        <ol className="experiment-list">
          {lesson.experiments.map((exp, idx) => (
            <li
              key={exp.title}
              className={`experiment-item ${activeExpIdx === idx ? 'is-focused' : ''}`}
              onClick={() => setActiveExpIdx(idx)}
            >
              <strong>{exp.title}</strong>
              <div className="exp-hint">操作：{exp.actionHint}</div>
              <div className="exp-observe">觀察：{exp.observe}</div>
            </li>
          ))}
        </ol>
      </div>

      {lesson.callout && (
        <div className={`callout-card is-${lesson.callout.kind}`}>
          <div className="callout-head">
            {lesson.callout.kind === 'warning' ? (
              <AlertCircle size={16} />
            ) : (
              <Lightbulb size={16} />
            )}
            <span>{lesson.callout.title}</span>
          </div>
          <p>{lesson.callout.text}</p>
        </div>
      )}

      <div className="guide-footer">
        <button
          type="button"
          className={`complete-btn ${isCompleted ? 'is-done' : ''}`}
          onClick={onToggleComplete}
        >
          <CheckCircle2 size={16} />
          <span>{isCompleted ? '已完成本單元' : '標記為已讀懂'}</span>
        </button>

        <div className="nav-pair">
          <button type="button" className="nav-btn" onClick={onPrev} disabled={!hasPrev}>
            <ChevronLeft size={16} />
            <span>上一課</span>
          </button>
          <button type="button" className="nav-btn" onClick={onNext} disabled={!hasNext}>
            <span>下一課</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
