import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { i18n, lessonIds, lessons, units } from './content';
import type { Lesson } from './content';
import { markComplete, parseProgress, storageKey } from './progress';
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

function Course({ completed, lang }: { completed: string[], lang: Lang }) {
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
        <progress aria-label="Course progress" max={lessons.length} value={completed.length} />
      </div>
    </section>
    <section className="units" aria-label="Course units">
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
                ? <span className="complete" aria-label="Completed">✓</span>
                : <span className="arrow" aria-hidden="true">↗</span>}
            </a>
          </li>)}
        </ol>
      </article>)}
    </section>
  </>;
}

function LessonPage({ lesson, onComplete, isCompleted, lang }: { lesson: Lesson; onComplete: (id: string) => void; isCompleted: boolean, lang: Lang }) {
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
      <h1>{t.lessonTitle(lesson.title)} {isCompleted && <span className="complete">✓ Completed</span>}</h1>
      <p>{t.lessonReading(lesson.reading)}</p>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!finished || submitted) return;
      setSubmitted(true);
      onComplete(lesson.id);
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
  const [storageError, setStorageError] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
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

  const lesson = lessons.find(item => item.id === active);
  return <>
    <header className="site-header">
      <div className="layout header-row">
        <a className="brand" href="#"><span aria-hidden="true">M</span> {i18n[lang].brand}</a>
        <div className="header-actions">
          <select value={lang} onChange={e => setLang(e.target.value as Lang)}>
            <option value="en">English</option>
            <option value="zh">简体中文</option>
          </select>
          <a className="header-link" href="#">{i18n[lang].courseOverview}</a>
        </div>
      </div>
    </header>
    <main className="layout">
      {storageError && <p className="notice" role="status">{i18n[lang].savingError}</p>}
        {lesson
        ? <LessonPage key={lesson.id} lesson={lesson} isCompleted={completed.includes(lesson.id)} onComplete={id => setCompleted(previous => markComplete(previous, id))} lang={lang} />
        : active
          ? <section className="lesson"><h1>{i18n[lang].lessonNotFound}</h1><a className="back" href="#">{i18n[lang].backToCourse}</a></section>
          : <Course completed={completed} lang={lang} />}
    </main>
  </>;
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing application root');
createRoot(container).render(<StrictMode><App /></StrictMode>);
