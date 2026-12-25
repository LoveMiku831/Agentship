import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { i18n, lessonIds, lessons, units } from './content';
import type { Lesson } from './content';
import { addMissedQuestion, markComplete, parsePractice, parseProgress, practiceKey, removeMissedQuestion, storageKey } from './progress';
import './styles.css';

type Lang = 'en' | 'zh';

function currentLesson() {
  return location.hash.slice(1);
}

function initialProgress() {
  try {
    return parseProgress(localStorage.getItem(storageKey), lessonIds);
  } catch {
    return [];
  }
}

function initialPractice() {
  try {
    return parsePractice(localStorage.getItem(practiceKey), lessonIds);
  } catch {
    return [];
  }
}

function Course({ completed, practice, lang }: { completed: string[], practice: { lessonId: string; questionIndex: number }[], lang: Lang }) {
  const next = lessons.find(lesson => !completed.includes(lesson.id));
  const t = i18n[lang];
  return <>
    <section className="intro" aria-labelledby="course-title">
      <div>
        <p className="category">{t.category}</p>
        <h1 id="course-title">{t.course}</h1>
        <p className="intro-copy">{t.intro}</p>
        {next && <a className="button" href={`#${next.id}`}>{completed.length ? t.continue : t.start} <span aria-hidden="true">→</span></a>}
      </div>
      <div className="course-progress">
        <h2>{t.progress}</h2>
        <p><strong>{completed.length}</strong> / {lessons.length} {t.lessonsComplete}</p>
        <progress aria-label={t.progressLabel} max={lessons.length} value={completed.length} />
      </div>
    </section>
    <section className="practice" aria-label={t.practice}>
        <h2>{t.practice}</h2>
        {practice.length === 0 ? <p>{t.practiceEmpty}</p> : <a className="button" href="#practice">{t.practice} ({practice.length})</a>}
    </section>
    <section className="units" aria-label={t.unitsLabel}>
      {units.map(unit => <article className="unit" key={unit.id}>
        <header>
          <h2>{t.unitTitle(unit.title)}</h2>
          <p>{t.unitDesc(unit.description)}</p>
        </header>
        <ol>
          {unit.lessons.map(lesson => <li key={lesson.id}>
            <a href={`#${lesson.id}`}>
              <span>{t.lessonTitle(lesson.title)}</span>
              {completed.includes(lesson.id)
                ? <span className="complete" aria-label={t.completed}>✓</span>
                : <span className="arrow" aria-hidden="true">↗</span>}
            </a>
          </li>)}
        </ol>
      </article>)}
    </section>
  </>;
}

function PracticePage({ practice, onCorrect, lang }: { practice: { lessonId: string; questionIndex: number }[], onCorrect: (id: string, index: number) => void, lang: Lang }) {
    const item = practice[0];
    const lesson = lessons.find(l => l.id === item.lessonId);
    const question = lesson?.questions[item.questionIndex];
    const [answer, setAnswer] = useState<number | undefined>();
    const [showFeedback, setShowFeedback] = useState(false);
    const t = i18n[lang];

    if (!item || !lesson || !question) return <section className="lesson"><p>{t.practiceEmpty}</p><a className="back" href="#">{t.backToCourse}</a></section>;

    return <article className="lesson">
        <a className="back" href="#">{t.backToCourse}</a>
        <h1>{t.practice}</h1>
        <fieldset>
            <legend>{t.questionPrompt(question.prompt)}</legend>
            {question.choices.map((choice, index) => <label key={choice} className="choice">
                <input type="radio" checked={answer === index} onChange={() => { setAnswer(index); setShowFeedback(false); }} disabled={showFeedback} />
                {t.questionPrompt(choice)}
            </label>)}
        </fieldset>
        {!showFeedback && <button className="button" onClick={() => {
            setShowFeedback(true);
            if (answer === question.answer) {
                setTimeout(() => onCorrect(item.lessonId, item.questionIndex), 1000);
            }
        }} disabled={answer === undefined}>Submit</button>}
        {showFeedback && <p role="status"><strong>{answer === question.answer ? t.correctFeedback : t.tryAgainFeedback}</strong> {t.questionPrompt(question.explanation)}</p>}
    </article>;
}

function LessonPage({ lesson, onComplete, isCompleted, onMissed, lang }: { lesson: Lesson; onComplete: (id: string) => void; isCompleted: boolean, onMissed: (index: number) => void, lang: Lang }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const finished = Object.keys(answers).length === lesson.questions.length;
  const score = lesson.questions.filter((question, index) => answers[index] === question.answer).length;
  const next = lessons[lessons.indexOf(lesson) + 1];
  const unit = units.find(item => item.lessons.includes(lesson));
  const t = i18n[lang];

  return <article className="lesson">
    <a className="back" href="#">{t.backToCourse}</a>
    <div className="lesson-reading">
      <p className="category">{unit ? t.unitTitle(unit.title) : ''}</p>
      <h1>{t.lessonTitle(lesson.title)} {isCompleted && <span className="complete">✓ {t.completed}</span>}</h1>
      <p>{t.lessonReading(lesson.reading)}</p>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!finished || submitted) return;
      setSubmitted(true);
      onComplete(lesson.id);
      lesson.questions.forEach((q, i) => { if (answers[i] !== q.answer) onMissed(i); });
    }}>
      <h2>{t.questionsHeader}</h2>
      {lesson.questions.map((question, index) => <fieldset key={question.prompt}>
        <legend>{t.questionPrompt(question.prompt)}</legend>
        {question.choices.map((choice, answer) => <label className="choice" key={choice}>
          <input type="radio" name={`question-${index}`} checked={answers[index] === answer}
            onChange={() => setAnswers(previous => ({ ...previous, [index]: answer }))} disabled={submitted} />
          {t.questionPrompt(choice)}
        </label>)}
        {answers[index] !== undefined && <p className="feedback" role="status">
          <strong>{answers[index] === question.answer ? t.correctFeedback : t.tryAgainFeedback}</strong> {t.questionPrompt(question.explanation)}
        </p>}
      </fieldset>)}
      {submitted
        ? <div className="result">
          <p role="status"><strong>{t.lessonComplete}</strong> · {t.score(score, lesson.questions.length)}</p>
          {next && <a className="button" href={`#${next.id}`}>{t.nextLesson} <span aria-hidden="true">→</span></a>}
        </div>
        : <button className="button" type="submit" disabled={!finished}>{t.finishLesson}</button>}
    </form>
  </article>;
}

function App() {
  const [active, setActive] = useState(currentLesson);
  const [completed, setCompleted] = useState(initialProgress);
  const [practice, setPractice] = useState(initialPractice);
  const [storageError, setStorageError] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const t = i18n[lang];
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';
    document.title = `${t.brand} — ${t.unitTitle(units[0].title)}`;
  }, [lang, t]);
  useEffect(() => {
    const update = () => {
      setActive(currentLesson());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, completed }));
    } catch {
      setStorageError(true);
    }
  }, [completed]);
  useEffect(() => {
      try {
          localStorage.setItem(practiceKey, JSON.stringify(practice));
      } catch {
          setStorageError(true);
      }
  }, [practice]);

  const lesson = lessons.find(item => item.id === active);
  return <>
    <header className="site-header">
      <div className="layout header-row">
        <a className="brand" href="#"><span aria-hidden="true">M</span> {t.brand}</a>
        <div className="header-actions">
          <select aria-label={t.language} value={lang} onChange={e => setLang(e.target.value === 'zh' ? 'zh' : 'en')}>
            <option value="en" lang="en">English</option>
            <option value="zh" lang="zh-Hans">简体中文</option>
          </select>
          <a className="header-link" href="#">{t.courseOverview}</a>
        </div>
      </div>
    </header>
    <main className="layout">
      {storageError && <p className="notice" role="status">{t.savingError}</p>}
      {active === 'practice'
        ? <PracticePage practice={practice} onCorrect={(id, index) => setPractice(p => removeMissedQuestion(p, id, index))} lang={lang} />
        : lesson
        ? <LessonPage key={lesson.id} lesson={lesson} isCompleted={completed.includes(lesson.id)}
            onComplete={id => setCompleted(previous => markComplete(previous, id))}
            onMissed={index => setPractice(p => addMissedQuestion(p, lesson.id, index))}
            lang={lang} />
        : active
          ? <section className="lesson"><h1>{t.lessonNotFound}</h1><a className="back" href="#">{t.backToCourse}</a></section>
          : <Course completed={completed} practice={practice} lang={lang} />}
    </main>
  </>;
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
createRoot(container).render(<StrictMode><App /></StrictMode>);
